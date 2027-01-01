import test from 'node:test';
import assert from 'node:assert/strict';
import {createWall,createEmptyBox} from './doorRules';
import {initializeProjectUnits} from './liveUnitLayout';
import {collectCutMasterParts} from './cutMasterIds';
import {cutFingerprint,cutStorageBase,groupCutParts,checkCutGroups,cutLayoutStamp} from './projectCutReport';
import {arrangeCutLayout,type CutLayout} from './cutMaster';
import {makeQuote,emptyPrices,quantities,quoteFingerprint,priceCatalog,loadPrices,savePrices,sheetItem,defaultPrices,effectiveRate,priceBackup,parsePriceBackup} from './projectPricing';
import {readFileSync} from 'node:fs';
import {defaultMarketRate,MARKET_VERSION,MARKET_DATE} from './marketPricing';
import type {ProjectState} from './types';
import {copyDecor,moveDecorToWorld} from './decorObjects';
function fixture(){
 const w=createWall('A',0,0,300,0,1,300),b=createEmptyBox('base',0,240);w.boxes=[b];
 return initializeProjectUnits({walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:b.id,selectedDoorId:null,doorsLocked:false} as ProjectState);
}
class Memory{private data=new Map<string,string>();getItem(k:string){return this.data.get(k)??null;}setItem(k:string,v:string){this.data.set(k,v);}}
function packed(p:ProjectState,m:Memory,id='p'){
 const list=collectCutMasterParts(p),base=cutStorageBase(id);
 m.setItem(base+':project-parts-v4',cutFingerprint(list));
 for(const [group,parts] of groupCutParts(list)){
   const layout:CutLayout={sourceFingerprint:cutFingerprint(parts),width:3630,height:1810,kerf:4,pieces:parts.map((v,i)=>({id:i+1,sourcePartId:v.id,x:0,y:0,w:v.widthMm,h:v.heightMm,thicknessMm:v.thicknessMm,materialSig:v.materialSig,grain:v.grain==='none'?undefined:v.grain,operations:v.operations,grooves:v.grooves,profileMm:v.profileMm}))};
   m.setItem(base+':'+group,JSON.stringify(arrangeCutLayout(layout)));
 }
 return checkCutGroups(p,id,m);
}
test('uncomputed cut groups never invent sheet counts',()=>{
 const p=fixture(),groups=checkCutGroups(p,'p',new Memory());
 assert(groups.length>0);assert(groups.every(g=>g.status==='missing'&&g.sheets===null));const q=makeQuote(p,groups,emptyPrices());assert.equal(q.total,null);assert(q.incomplete);
});
test('valid manually packed groups count real unique sheets and warn until smart certificate',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m);assert(groups.every(g=>g.status==='manual'),groups.map(g=>g.status+':'+g.reason).join('; '));
 for(const g of groups){assert.equal(g.sheets,new Set(g.layout!.pieces.map(p=>p.sheet??0)).size);assert(g.netArea<=g.stockArea!);}
 assert(groups.some(g=>g.bandMetres>0));
});
test('geometry edits invalidate previous cuts and no stale sheet sum becomes payable',()=>{
 const p=fixture(),m=new Memory();packed(p,m);p.walls[0].boxes[0].width+=10;
 const next=checkCutGroups(p,'p',m);assert(next.some(g=>g.status==='stale'||g.status==='missing'));assert(next.filter(g=>g.status==='stale'||g.status==='missing').every(g=>g.sheets===null));
});
test('manual modifications cannot remove or duplicate a project source piece silently',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),g=groups[0],layout=structuredClone(g.layout!);layout.pieces.pop();m.setItem(cutStorageBase('p')+':'+g.id,JSON.stringify(layout));
 assert.equal(checkCutGroups(p,'p',m).find(x=>x.id===g.id)?.status,'stale');
});
test('overlap makes a cut layout unusable, not a zero-cost quantity',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),g=groups.find(g=>g.parts.length>1)!;const l=structuredClone(g.layout!);l.pieces[1]={...l.pieces[1],x:l.pieces[0].x,y:l.pieces[0].y,sheet:l.pieces[0].sheet};
 m.setItem(cutStorageBase('p')+':'+g.id,JSON.stringify(l));const invalid=checkCutGroups(p,'p',m).find(x=>x.id===g.id)!;assert.equal(invalid.status,'invalid');assert.equal(invalid.sheets,null);
});
test('explicit rates include cut, design, edge material, edge labor and separate percentages; zero is valid',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),lines=quantities(p,groups).lines,prices=emptyPrices();
 for(const l of lines)prices.rates[l.id]={price:100,updatedAt:1};
 prices.buildPercent=20;prices.installPercent=10;prices.rates['service:transport']={price:0,updatedAt:1};
 const q=makeQuote(p,groups,prices);assert(q.lines.some(l=>l.id==='service:cut'&&l.quantity===collectCutMasterParts(p).length));assert(q.lines.some(l=>l.id==='service:design'&&l.quantity===1));assert(q.lines.some(l=>l.id==='service:band'&&l.quantity!>0));assert(q.lines.some(l=>l.id.startsWith('band:')&&l.quantity!>0));
 assert.equal(q.missing,0);assert.equal(q.total,q.subtotal+q.build!+q.install!);assert(q.warnings.length>0);
 const before=q.total;prices.rates['service:design'].price=999;const after=makeQuote(p,groups,prices);assert.equal(after.total,before!+899);assert.equal(q.total,before);
 delete prices.rates['service:design'];assert.equal(makeQuote(p,groups,prices).total,null);
});
test('catalog contains actual used ids including material variants, rates persist separately',()=>{
 const p=fixture(),m=new Memory(),g=packed(p,m),rows=priceCatalog([p]);for(const l of quantities(p,g).lines)assert(rows.some(x=>x.id===l.id),l.id);
 const prices=emptyPrices();prices.rates[rows[0].id]={price:0,updatedAt:1};savePrices(prices,m);assert.equal(loadPrices(m).rates[rows[0].id].price,0);
});
test('furniture selection changes do not change production identity, material changes do',()=>{
 const p=fixture(),m=new Memory(),g=packed(p,m),first=quoteFingerprint(p,g);p.selectedDoorId='x';assert.equal(quoteFingerprint(p,g),first);p.countertopFinish='dark-quartz';assert.notEqual(quoteFingerprint(p,g),first);
});
test('copy is distinct and does not overwrite the original decor identity',()=>{
 const p=fixture(),w=p.walls[0],b=w.boxes[0];p.decorObjects=[{id:'one',boxId:b.id,xCm:60,zCm:30,yCm:0,kind:'mug',assetId:'mug_cup',surface:'countertop',color:'#ffffff'}];const moved=copyDecor(p,'one');assert(moved.ok,moved.message);assert.equal(p.decorObjects.length,1);assert.equal(moved.next.decorObjects!.length,2);assert.equal(moved.next.decorObjects![0].id,'one');assert.notEqual(moved.next.decorObjects![1].id,'one');
});


test('material-only edits invalidate the cut import signature',()=>{
 const p=fixture(),m=new Memory(),parts=collectCutMasterParts(p);packed(p,m);
 const changed=parts.map((part,i)=>i===0?{...part,materialSig:part.materialSig+'-new'}:part);
 assert.notEqual(cutFingerprint(parts),cutFingerprint(changed));
});
test('smart status requires a stamped valid certificate for this layout; edits require reoptimization',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),g=groups[0],l=structuredClone(g.layout!);
 const sheets=[...new Set(l.pieces.map(p=>p.sheet??0))];
 let node=0;
 const csv=['PLATE_ID,COPIES,NODE_ID,X,Y,WIDTH,HEIGHT,TYPE,CUT,PARENT'];
 for(const sheet of sheets){
   const root=++node;csv.push([sheet,1,root,0,0,l.width,l.height,-2,0,''].join(','));
   for(const item of l.pieces.filter(p=>(p.sheet??0)===sheet))csv.push([sheet,1,++node,item.x,item.y,item.w,item.h,0,1,root].join(','));
 }
 l.packingCertificate=csv.join('\n');
 const save=()=>m.setItem(cutStorageBase('p')+':'+g.id,JSON.stringify(l));
 save();assert.equal(checkCutGroups(p,'p',m).find(x=>x.id===g.id)?.status,'manual');
 l.smartLayoutStamp=cutLayoutStamp(l);save();assert.equal(checkCutGroups(p,'p',m).find(x=>x.id===g.id)?.status,'current');
 l.width+=1;save();assert.equal(checkCutGroups(p,'p',m).find(x=>x.id===g.id)?.status,'manual');
});
test('nonstandard stock has a distinct price, cannot reuse a standard board rate',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),g=groups[0],l=structuredClone(g.layout!);
 l.width+=100;l.height+=100;m.setItem(cutStorageBase('p')+':'+g.id,JSON.stringify(l));
 const gs=checkCutGroups(p,'p',m),stock=sheetItem(g.parts[0].materialSig,g.parts[0].thicknessMm,l.width,l.height);
 const prices=emptyPrices();prices.rates[g.id]={price:123,updatedAt:1};
 assert.notEqual(stock.id,g.id);const line=makeQuote(p,gs,prices).lines.find(l=>l.id===stock.id)!;assert(line);assert.equal(line.unitPrice,null);
});
test('mandatory production lines cannot be excluded using only an id',()=>{
 const p=fixture(),m=new Memory(),g=packed(p,m),q=makeQuote(p,g,emptyPrices(),['service:cut',g[0].id]);
 assert.equal(q.lines.find(l=>l.id==='service:cut')?.excluded,false);
 assert.equal(q.lines.find(l=>l.id===g[0].id)?.excluded,false);
});

test('market defaults cover all catalog items, including every fixture model',()=>{
 const fixtureItems=JSON.parse(readFileSync('public/assets/fixtureDetails/manifest.json','utf8')).assets.map((a:{id:string;nameFa:string})=>({id:'fixture:'+a.id,name:a.nameFa,category:'fixture',unit:'عدد',optional:true}));
 const items=priceCatalog([fixture()],fixtureItems),prices=loadPrices(new Memory());
 assert(items.length>=354);for(const i of items){const rate=effectiveRate(prices,i);assert(rate.price!==null&&rate.price>0,i.id);assert(rate.market?.source.url.startsWith('https://'),i.id);assert.equal(rate.market?.date,MARKET_DATE);}
 assert.equal(prices.buildPercent,25);assert.equal(prices.installPercent,10);
});
test('legacy user entries override market and are migrated without filling saved zero',()=>{
 const m=new Memory();m.setItem('kitchyar-price-list-v1',JSON.stringify({rates:{'service:design':{price:0,updatedAt:123}},buildPercent:20,installPercent:null,currency:'تومان'}));const p=loadPrices(m);
 assert.equal(effectiveRate(p,{id:'service:design'}).price,0);assert.equal(effectiveRate(p,{id:'service:design'}).origin,'manual');assert(effectiveRate(p,{id:'band:16'}).price!>0);assert.equal(p.buildPercent,20);assert.equal(p.installPercent,10);
});
test('explicit missing manual value stays missing, reset resolves baseline and backup preserves values',()=>{
 const p=defaultPrices(),m=new Memory();p.rates['band:16']={price:null,updatedAt:5};p.rates['service:design']={price:0,updatedAt:6};p.buildPercent=null;
 savePrices(p,m);const restored=loadPrices(m);assert.equal(effectiveRate(restored,{id:'band:16'}).price,null);
 const file=priceBackup(restored,priceCatalog([]));assert.equal(file.marketVersion,MARKET_VERSION);assert(file.snapshot.length>300);
 const imported=parsePriceBackup(JSON.stringify(file));assert.equal(imported.buildPercent,null);assert.equal(effectiveRate(imported,{id:'service:design'}).price,0);assert.equal(effectiveRate(imported,{id:'band:16'}).price,null);
 delete imported.rates['band:16'];assert.equal(effectiveRate(imported,{id:'band:16'}).price,7100);
 assert.throws(()=>parsePriceBackup('{"x":true}'));assert.throws(()=>parsePriceBackup(JSON.stringify({...file,prices:{...file.prices,rates:{bad:{price:-1,updatedAt:0}}}})));
});
test('baseline is specific to sheet size, thickness and source class',()=>{
 const board=sheetItem('mdf-carcass-neutral',16),small=sheetItem('mdf-carcass-neutral',16,2440,1220),thin=sheetItem('back-hdf-3mm_white',3);
 assert(defaultMarketRate(board)!.price>defaultMarketRate(small)!.price);assert(defaultMarketRate(board)!.price>defaultMarketRate(thin)!.price);
 assert(defaultMarketRate(sheetItem('mdf-carcass-neutral',32))!.price>defaultMarketRate(board)!.price);
});
test('quote snapshots market rates with source, uses manual rate and still blocks uncomputed cuts',()=>{
 const p=fixture(),m=new Memory(),groups=packed(p,m),prices=defaultPrices();
 const q=makeQuote(p,groups,prices);assert.equal(q.missing,0);assert.equal(q.marketVersion,MARKET_VERSION);assert(q.lines.some(l=>l.marketRate?.source.url&&l.rateOrigin==='market'));assert(q.total!>0);
 prices.rates['service:design']={price:300000,updatedAt:1};const q2=makeQuote(p,groups,prices);assert.equal(q2.lines.find(l=>l.id==='service:design')?.unitPrice,300000);
 assert.notEqual(q.total,q2.total);assert.equal(q.lines.find(l=>l.id==='service:design')?.unitPrice,2800000);
 assert.equal(makeQuote(p,checkCutGroups(p,'missing',new Memory()),prices).total,null);
});

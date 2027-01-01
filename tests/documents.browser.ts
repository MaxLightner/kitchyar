
import {createRequire} from 'node:module';
import {preview} from 'vite';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createWall,createEmptyBox} from '../src/cad/doorRules';
import {initializeProjectUnits} from '../src/cad/liveUnitLayout';
import type {ProjectState} from '../src/cad/types';
import {DECOR_MODELS} from '../src/cad/decorCatalog';
const require=createRequire(import.meta.url);
const {chromium}=process.env.NODE_REPL_NODE_MODULE_DIRS?require(join(process.env.NODE_REPL_NODE_MODULE_DIRS,'playwright')):require('playwright');
const w=createWall('A',0,0,300,0,1,300), b=createEmptyBox('base',0,240);w.boxes=[b];const p=initializeProjectUnits({walls:[w],cornerOwners:{},activeWallId:w.id,activeBoxId:b.id,selectedDoorId:null,doorsLocked:false} as ProjectState);
const asset=DECOR_MODELS.find(m=>m.kind==='mug'&&m.surfaces.includes('countertop'))!;if(asset)p.decorObjects=[{id:'smoke-decor',boxId:b.id,xCm:60,zCm:30,yCm:0,kind:asset.kind,assetId:asset.id,surface:'countertop',color:'#ffffff'}];
const server=await preview({preview:{host:'127.0.0.1',port:4188,strictPort:true}});let browser:any;
try{
 console.log('HTTP',await (await fetch('http://127.0.0.1:4188/kitchyar/')).status);
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH??(process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined),headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:true});
 page.setDefaultTimeout(10000);page.on('response',(r:any)=>{if(r.status()>=400)console.error('HTTP_ERROR',r.status(),r.url());});page.on('pageerror',(e:Error)=>console.error('PAGEERROR',e.message));page.on('console',(m:any)=>{if(m.type()==='error')console.error('CONSOLE',m.text().slice(0,260));});
 await page.addInitScript((record:any)=>{if(!localStorage.getItem('kichiyar_projects_v2')){localStorage.setItem('kichiyar_projects_v2',JSON.stringify([record]));localStorage.setItem('kichiyar_active_project_id_v2',record.id);}}, {id:'docs-smoke',name:'Docs smoke',customer:'Test',updatedAt:1,preferredMode:'2d',wallCount:1,boxCount:1,state:p,revision:1});
 await page.goto('http://127.0.0.1:4188/kitchyar/?autostart=1',{timeout:20000});
 const ids=['smart-design-btn','smart-decor-btn','open-unit-builder','open-cut-master','open-documents'];
 for(const i of ids)await page.getByTestId(i).waitFor();
 const ordered=await page.locator(ids.map(i=>'[data-testid="'+i+'"]').join(',')).evaluateAll((els:Element[])=>els.map((x:Element)=>x.getAttribute('data-testid')));assert.deepEqual(ordered,ids);console.log('Toolbar order OK');
 await page.getByTestId('open-documents').click();await page.getByTestId('documents').waitFor();
 assert(await page.locator('.kd-page').count()>4);console.log('A4 pages',await page.locator('.kd-page').count());
 const size=await page.locator('.kd-page').first().evaluate((el:Element)=>[getComputedStyle(el).width,getComputedStyle(el).height]);console.log('A4 CSS size',size);
 await page.getByTestId('recalculate-quote').click();assert(await page.evaluate(()=>!!localStorage.getItem('kitchyar-quote-v1:docs-smoke')));console.log('Quote persisted');
 await page.locator('.kd-toolbar button').filter({hasText:'قیمت'}).click();
 await page.getByTestId('price-list').waitFor();await page.locator('[data-price-id="fixture:pendant_classic_lantern"]').waitFor();const initialRates=await page.locator('[data-price-id]').evaluateAll((els:Element[])=>els.map(e=>(e as HTMLInputElement).value));assert(initialRates.length>=354);assert(initialRates.every((v:string)=>Number(v)>0));console.log('Market rates populated',initialRates.length);await page.getByTestId('build-percent').fill('20');await page.getByTestId('install-percent').fill('10');
 const designRate=page.locator('[data-price-id="service:design"]');await designRate.fill('500000');const backupTask=page.waitForEvent('download');await page.getByTestId('backup-prices').click();const savedBackup=await readFile(await (await backupTask).path());const parsedBackup=JSON.parse(savedBackup.toString());assert(parsedBackup.snapshot.length>=354);assert.equal(parsedBackup.prices.rates['service:design'].price,500000);await page.locator('[data-reset-price="service:design"]').click();assert.equal(await designRate.inputValue(),'2800000');page.once('dialog',(d:any)=>d.accept());await page.getByTestId('price-backup-file').setInputFiles({name:'prices.json',mimeType:'application/json',buffer:savedBackup});await page.waitForFunction(()=> (document.querySelector('[data-price-id="service:design"]') as HTMLInputElement)?.value==='500000');console.log('Backup, reset and restore OK');await page.getByTestId('save-prices').click();await page.getByTestId('price-list').getByRole('button',{name:'بازگشت',exact:true}).click();
 assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('kitchyar-price-list-v1')!).buildPercent===20));console.log('Price list saved');
 await page.getByTestId('recalculate-quote').click();
 const quote=await page.evaluate(()=>JSON.parse(localStorage.getItem('kitchyar-quote-v1:docs-smoke')!));assert(quote.incomplete);assert.equal(quote.lines.find((l:any)=>l.id==='service:design').unitPrice,500000);assert(quote.lines.some((l:any)=>l.rateOrigin==='market'&&l.marketRate?.source.url));console.log('Recalc reads live rates');
 const result=await Promise.all([page.waitForEvent('download',{timeout:50000}),page.getByTestId('export-glb').click()]);
 const data=await readFile(await result[0].path());assert.equal(data.readUInt32LE(0),0x46546c67);const json=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)).toString());assert(json.meshes?.length>0);assert(json.images?.length>0);assert(json.images.every((i:any)=>i.bufferView!==undefined));if(asset)assert(json.nodes.some((n:any)=>n.name?.includes('smoke-decor')||n.extras?.decorId==='smoke-decor'),'Decor not exported');console.log('GLB valid',data.length,'bytes;',json.meshes.length,'meshes;',json.images.length,'embedded images');

 await page.getByTestId('documents').getByRole('button',{name:'متن',exact:true}).click();
 await page.locator('.kd-page').first().click({position:{x:160,y:170}});await page.locator('.kd-mark textarea').fill('یادداشت آزمون');
 await page.locator('.kd-toolbar button').filter({hasText:'هایلایت'}).click();
 await page.locator('.kd-page').first().click({position:{x:550,y:450}});await page.locator('.kd-highlight').waitFor();assert.equal(await page.locator('.kd-highlight').count(),1);
 const count=await page.locator('.kd-page').count();
 await page.locator('.kd-nav-row input').nth(1).uncheck();assert.equal(await page.locator('.kd-no-print').count(),1);
 const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
 const pdfText=pdf.toString('latin1'),numPages=(pdfText.match(/\/Type\s*\/Page\b/g)||[]).length;
 assert.equal(numPages,count-1);console.log('PDF print',numPages,'A4 pages',pdfText.match(/\/MediaBox\s*\[[^\]]+\]/)?.[0]);
 await page.screenshot({path:join(process.env.TEMP??'.','kitchyar-documents-smoke.png')});
 await page.locator('.kd-toolbar button').filter({hasText:'کات مستر'}).click();
 await page.waitForFunction(()=>!!localStorage.getItem('kitchyar-cut-v1:docs-smoke:project-parts-v4'));
 console.log('Cut Master imports current source parts');
}finally{await browser?.close();await new Promise<void>(resolve=>server.httpServer.close(()=>resolve()));}


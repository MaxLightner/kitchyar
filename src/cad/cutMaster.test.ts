import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settle,legal,outside,validLayout,snap,cutPdf,type CutPiece,type CutLayout} from './cutMaster';
const piece=(id:number,x:number,y:number,w=100,h=100):CutPiece=>({id,x,y,w,h});
test('overlap repair moves only active piece and permits sheet overflow',()=>{
 const old=[piece(1,0,0),piece(2,108,0)];
 const q=settle(piece(3,108,0),old,8,'right');
 assert.equal(q.x,216);assert.equal(q.y,0);assert.equal(old[1].x,108);
 assert.ok(legal(q,old,8));
 const l={width:200,height:100,kerf:8,pieces:[...old,q]};
 assert.ok(outside(q,l));assert.equal(validLayout(l),false);
});
test('nearest free point resolves intersecting rectangles with margin',()=>{
 const old=[piece(1,0,0),piece(2,108,0),piece(3,0,108)];
 const q=settle(piece(4,50,50),old,8);
 assert.ok(legal(q,old,8));assert.equal(q.x,108);assert.equal(q.y,108);
});
test('snap keeps exact blade clearance and allows edge contact',()=>{
 const l:CutLayout={width:400,height:300,kerf:8,pieces:[piece(1,0,0)]};
 const q=snap(piece(2,112,1),l,5);assert.equal(q.x,108);assert.equal(q.y,0);
 assert.ok(validLayout({...l,pieces:[...l.pieces,q]}));
});
test('rotation and arbitrary positions never require moving existing parts',()=>{
 const old=[piece(1,0,0,120,50),piece(2,128,0,120,50)];
 const q=settle(piece(3,120,0,80,150),old,8);assert.ok(legal(q,old,8));
 assert.deepEqual(old,[piece(1,0,0,120,50),piece(2,128,0,120,50)]);
});
test('PDF exports valid vector layout and rejects invalid output',async()=>{
 const l={width:3630,height:1810,kerf:8,pieces:[piece(1,0,0,600,720)]};
 const pdf=await cutPdf(l).text();assert.ok(pdf.startsWith('%PDF-1.4'));assert.ok(pdf.includes('600 x 720'));
 assert.throws(()=>cutPdf({...l,pieces:[piece(1,-1,0)]}));
});

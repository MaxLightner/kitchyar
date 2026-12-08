import assert from 'node:assert/strict';
import test from 'node:test';
import { fitMeasuredAB, validProjectAB } from './arCalibration';

const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
const transform=(p:{x:number;z:number},fit:{scale:number;yaw:number;x:number;z:number})=>({
  x:fit.x+fit.scale*(p.x*Math.cos(fit.yaw)+p.z*Math.sin(fit.yaw)),
  z:fit.z+fit.scale*(-p.x*Math.sin(fit.yaw)+p.z*Math.cos(fit.yaw))
});
test('measured physical AB controls tracking scale; 60cm cabinet is 30% of measured 200cm',()=>{
  const a={x:0,z:0},b={x:.6,z:0};
  const realA={x:4,z:1},realB={x:4,z:2.6};
  const fit=fitMeasuredAB(a,b,realA,realB,200)!;
  close(fit.scale,.8);
  const A=transform(a,fit),B=transform(fit.b,fit),C=transform({x:.6,z:0},fit);
  close(A.x,realA.x);close(A.z,realA.z);close(B.x,realB.x);close(B.z,realB.z);
  close(Math.hypot(C.x-A.x,C.z-A.z)/Math.hypot(B.x-A.x,B.z-A.z),.3);
  assert.deepEqual(b,{x:.6,z:0});
});
test('saved plan reference, arbitrary datum and direction are recovered in a new XR session',()=>{
  const saved={a:{x:1.2,z:-.5},b:{x:1.2,z:1.5},realDistanceCm:200};
  assert.equal(validProjectAB(saved),true);
  for(const [ta,tb] of [[{x:5,z:3},{x:3,z:3}],[{x:-4,z:2},{x:-4,z:-.4}]]){
    const fit=fitMeasuredAB(saved.a,saved.b,ta,tb,200)!;
    const A=transform(saved.a,fit),B=transform(saved.b,fit);
    close(A.x,ta.x);close(A.z,ta.z);close(B.x,tb.x);close(B.z,tb.z);
    assert.deepEqual(saved.b,{x:1.2,z:1.5});
    const c1=transform({x:0,z:0},fit),c2=transform({x:.6,z:0},fit);
    close(Math.hypot(c2.x-c1.x,c2.z-c1.z)/fit.scale,.6);
  }
});
test('invalid reference and degenerate tracking cannot change project scale',()=>{
  assert.equal(validProjectAB({a:{x:0,z:0},b:{x:0,z:0}}),false);
  assert.equal(fitMeasuredAB({x:0,z:0},{x:1,z:0},{x:0,z:0},{x:0,z:0},200),null);
});

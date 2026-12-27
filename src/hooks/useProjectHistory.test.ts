import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {ProjectState} from '../cad/types';
import {createEditorHistory,stageEditorChange,confirmEditorDraft,cancelEditorDraft,travelEditorDraft,finishWallDraft} from './useProjectHistory';

const blank=():ProjectState=>({walls:[],cornerOwners:{},activeWallId:null,activeBoxId:null,selectedDoorId:null,doorsLocked:false});
test('selection and transient dragging do not write the permanent history',()=>{
  let s=createEditorHistory(blank());
  s=stageEditorChange(s,{...s.project,selectedDoorId:'door-1'});
  assert.equal(s.draft.length,0);
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:1},false);
  assert.equal(s.draft.length,0);
  assert.equal(s.committedProject.smartLayoutVariant,undefined);
  s=stageEditorChange(s,s.project);
  assert.equal(s.draft.length,2);
  assert.equal(s.history.length,1);
});
test('undo and redo before confirmation only affect the current edit batch',()=>{
  let s=createEditorHistory(blank());
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:1});
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:2});
  const undo=travelEditorDraft(s,-1);
  assert.equal(undo.project.smartLayoutVariant,1);
  assert.equal(undo.committedProject.smartLayoutVariant,undefined);
  const redo=travelEditorDraft(undo,1);
  assert.equal(redo.project.smartLayoutVariant,2);
  const confirmed=confirmEditorDraft(redo);
  assert.equal(confirmed.history.length,2);
  assert.equal(confirmed.draft.length,0);
  assert.equal(confirmed.committedProject.smartLayoutVariant,2);
});
test('cancel after multiple edits restores the last confirmed design',()=>{
  let s=createEditorHistory(blank());
  s=confirmEditorDraft(stageEditorChange(s,{...s.project,smartLayoutVariant:1}));
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:2});
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:3});
  s=cancelEditorDraft(travelEditorDraft(s,-1));
  assert.equal(s.project.smartLayoutVariant,1);
  assert.equal(s.history.length,2);
  assert.equal(s.draft.length,0);
});
test('undo to beginning then confirm creates no history entry; new edit replaces temporary redo',()=>{
  let s=createEditorHistory(blank());
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:1});
  const undone=travelEditorDraft(s,-1);
  assert.equal(confirmEditorDraft(undone).history.length,1);
  s=stageEditorChange(undone,{...undone.project,smartLayoutVariant:3});
  assert.equal(travelEditorDraft(s,1),s);
  assert.equal(confirmEditorDraft(s).committedProject.smartLayoutVariant,3);
});
test('wall back retains all earlier segments and commits them',()=>{
  let s=createEditorHistory(blank());
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:1});
  s=stageEditorChange(s,{...s.project,smartLayoutVariant:2});
  s=finishWallDraft(s,false);
  assert.equal(s.committedProject.smartLayoutVariant,1);
  assert.equal(s.draft.length,0);
});
test('a confirmed smart design survives color cancellation; rulers participate in history',()=>{
  let s=createEditorHistory(blank());
  s=confirmEditorDraft(stageEditorChange(s,{...s.project,smartLayoutVariant:3}));
  s=stageEditorChange(s,{...s.project,cabinetFinish:'warm-white'});
  s=cancelEditorDraft(s);
  assert.equal(s.project.smartLayoutVariant,3);
  s=confirmEditorDraft(stageEditorChange(s,{...s.project,measureRulers:[{id:'r',axis:'vertical',points:[{x:0,y:0,z:0},{x:0,y:30,z:0}]}]}));
  assert.equal(s.committedProject.measureRulers?.length,1);
  assert.equal(s.history.length,3);
});

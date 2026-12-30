import { useCallback, useRef, useState } from 'react';
import type { ProjectState } from '../cad/types';
import { initializeProjectUnits, synchronizeLiveUnitLayouts } from '../cad/liveUnitLayout';
import {invalidUnitCompositionChange} from '../cad/unitCompositionDesign';
import {invalidIslandChange} from '../cad/islandLayout';

type Update = ProjectState | ((previous: ProjectState) => ProjectState);
export type EditorState = { project: ProjectState; committedProject: ProjectState; history: string[]; historyIdx: number; draft: string[]; draftIdx: number };
const snapshot = (p: ProjectState) => JSON.stringify(p);
const parse = (s: string): ProjectState => JSON.parse(s);
function designKey(p: ProjectState) {
  const value = {...p} as Record<string, unknown>;
  for (const key of Object.keys(value)) if (key.startsWith('selected') || ['activeWallId','activeBoxId','multiSelection'].includes(key)) delete value[key];
  return JSON.stringify(value);
}
export function createEditorHistory(p: ProjectState): EditorState {
  const project = initializeProjectUnits(p);
  return {project, committedProject:parse(snapshot(project)), history:[snapshot(project)],historyIdx:0,draft:[],draftIdx:0};
}
export function stageEditorChange(prev:EditorState,project:ProjectState,pushHistory=true):EditorState {
    let {draft,draftIdx}=prev;
    if(pushHistory){
      const base=draft.length?parse(draft[draftIdx]):prev.committedProject;
      if(designKey(base)!==designKey(project)){
        draft=[...(draft.length?draft.slice(0,draftIdx+1):[snapshot(prev.committedProject)]),snapshot(project)];
        draftIdx=draft.length-1;
      }
    }
    return {...prev,project,draft,draftIdx};
}
export function confirmEditorDraft(prev:EditorState):EditorState {
  if(!prev.draft.length)return prev;
  const project=parse(prev.draft[prev.draftIdx]);
  // Selection is transient and must not disappear when accepting a design.
  const selected=prev.project as unknown as Record<string,unknown>, target=project as unknown as Record<string,unknown>;
  for(const key of Object.keys(selected))if(key.startsWith('selected')||['activeWallId','activeBoxId','multiSelection'].includes(key))target[key]=selected[key];
  const changed=designKey(project)!==designKey(prev.committedProject);
  const history=changed?[...prev.history.slice(0,prev.historyIdx+1),snapshot(project)].slice(-50):prev.history;
  return {...prev,project,committedProject:changed?parse(snapshot(project)):prev.committedProject,history,historyIdx:changed?history.length-1:prev.historyIdx,draft:[],draftIdx:0};
}
export function cancelEditorDraft(prev:EditorState):EditorState {
  if(!prev.draft.length)return prev;
  return {...prev,project:parse(snapshot(prev.committedProject)),draft:[],draftIdx:0};
}
export function finishWallDraft(prev:EditorState,accept:boolean):EditorState {
  // One recorded wall per measurement; retain the earlier segments of the chain.
  return confirmEditorDraft(accept?prev:travelEditorDraft(prev,-1));
}
export function travelEditorDraft(prev:EditorState,direction:-1|1):EditorState {
  const idx=prev.draftIdx+direction;
  if(idx<0||idx>=prev.draft.length)return prev;
  return {...prev,project:parse(prev.draft[idx]),draftIdx:idx};
}
export function useProjectHistory(initialProject: ProjectState) {
  const [state, render] = useState<EditorState>(()=>createEditorHistory(initialProject));
  const current=useRef(state);
  const publish=useCallback((next:EditorState)=>{current.current=next;render(next);},[]);
  const commitState=useCallback((update:Update,pushHistory=true,layoutBase?:ProjectState)=>{
    const prev=current.current;
    const project=typeof update==='function'?update(prev.project):update;
    synchronizeLiveUnitLayouts(prev.project,project,layoutBase??prev.project);
    if(project!==prev.project&&project.walls.some(w=>w.island)){
      const failure=invalidIslandChange(prev.project,project);
      if(failure){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('kitchyar-island-invalid',{detail:failure}));return false;}
    }
    if(project!==prev.project){
      const failure=invalidUnitCompositionChange(prev.project,project);
      if(failure){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('kitchyar-unit-composition-invalid',{detail:failure}));return false;}
    }
    publish(stageEditorChange(prev,project,pushHistory));
    return true;
  },[publish]);
  const setProject=useCallback((update:Update)=>commitState(update,false),[commitState]);
  const resetHistory=useCallback((project:ProjectState)=>publish(createEditorHistory(project)),[publish]);
  const confirmDraft=useCallback(()=>publish(confirmEditorDraft(current.current)),[publish]);
  const cancelDraft=useCallback(()=>publish(cancelEditorDraft(current.current)),[publish]);
  const completeWallDraft=useCallback((accept:boolean)=>publish(finishWallDraft(current.current,accept)),[publish]);
  const travelHistory=useCallback((direction:-1|1,normalize:(p:ProjectState)=>ProjectState)=>{
    const prev=current.current;
    if(prev.draft.length){
      const next=travelEditorDraft(prev,direction);
      if(next===prev)return false;
      publish(next);return true;
    }
    const idx=prev.historyIdx+direction;
    if(idx<0||idx>=prev.history.length)return false;
    const project=initializeProjectUnits(normalize(parse(prev.history[idx])));
    publish({...prev,project,committedProject:parse(snapshot(project)),historyIdx:idx});return true;
  },[publish]);
  // Tracking calibration is independent of the design transaction.
  const commitCalibration=useCallback((reference:ProjectState['arCalibration'])=>{
    const prev=current.current;
    const apply=(p:ProjectState)=>({...p,arCalibration:reference});
    const map=(s:string)=>snapshot(apply(parse(s)));
    publish({...prev,project:apply(prev.project),committedProject:apply(prev.committedProject),history:prev.history.map(map),draft:prev.draft.map(map)});
  },[publish]);
  const getProject=useCallback(()=>current.current.project,[]);
  const getCommittedProject=useCallback(()=>current.current.committedProject,[]);
  const hasPendingDraft=useCallback(()=>current.current.draft.length>0,[]);
  const hasDraft=state.draft.length>0;
  return {...state,hasDraft,hasPendingDraft,canUndo:hasDraft?state.draftIdx>0:state.historyIdx>0,canRedo:hasDraft?state.draftIdx<state.draft.length-1:state.historyIdx<state.history.length-1,setProject,commitState,resetHistory,travelHistory,getProject,getCommittedProject,confirmDraft,cancelDraft,completeWallDraft,commitCalibration};
}

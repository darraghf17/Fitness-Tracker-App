'use strict';
const STORAGE_KEY='mothers_movement_v1';
const APP_ID='mothers-movement';
function blankState() {return {app:APP_ID,version:2,settings:defaultSettings(),sessions:[],drafts:{},lastReminder:''};}
function validateState(s) {
  const fail=()=>{throw new Error('This is not a valid Mother’s Movement backup. Your data has not changed.');};
  if(!s||s.app!==APP_ID||![1,2].includes(s.version)||!s.settings||!Array.isArray(s.sessions)||s.sessions.length>20000)fail();
  const t=s.settings;
  if(typeof t.name!=='string'||t.name.length>60||!validDate(t.startDate)||typeof t.reminders!=='boolean'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(t.reminderTime))fail();
  const ids=new Set(),sessions=[];
  for(const x of s.sessions) {
    if(!x||!validDate(x.date)||!['strength','walk'].includes(x.kind)||x.id!==`${x.date}-${x.kind}`||ids.has(x.id))fail();
    ids.add(x.id);
    const legacy=s.version===1||x.legacy===true;
    if(!legacy&&x.kind!=='strength')fail();
    if(legacy&&(!Number.isFinite(x.minutes)||x.minutes<1||x.minutes>60))fail();
    const record={id:x.id,date:x.date,kind:x.kind,legacy};
    if(x.kind==='strength') {
      const routine=(legacy?LEGACY_STRENGTH:STRENGTH)[x.variant];
      if(!routine||!x.exercises||typeof x.exercises!=='object'||Array.isArray(x.exercises))fail();
      if(!routine.exercises.every(id=>['done','easier','skip',''].includes(x.exercises[id]??'')))fail();
      if(!legacy&&typeof x.walkDone!=='boolean')fail();
      record.variant=x.variant;record.exercises=Object.fromEntries(routine.exercises.map(id=>[id,x.exercises[id]||'']));
      if(!legacy)record.walkDone=x.walkDone;
      if(!routine.exercises.some(id=>['done','easier'].includes(record.exercises[id]))&&!record.walkDone)fail();
    }
    if(legacy)record.minutes=x.minutes;
    sessions.push(record);
  }
  if(s.lastReminder!==''&&!validDate(s.lastReminder))fail();
  return {app:APP_ID,version:2,settings:{name:t.name,startDate:t.startDate,reminderTime:t.reminderTime,reminders:t.reminders},sessions:sessions.sort((a,b)=>a.date.localeCompare(b.date)),drafts:{},lastReminder:s.lastReminder};
}
function cleanDrafts(raw) {
  const drafts={};
  if(!raw||typeof raw!=='object')return drafts;
  for(const d of Object.values(raw)) {
    if(!d||!validDate(d.date)||d.id!==`${d.date}-strength`||!STRENGTH[d.variant]||typeof d.walkDone!=='boolean'||!d.exercises||typeof d.exercises!=='object')continue;
    drafts[d.id]={id:d.id,date:d.date,kind:'strength',legacy:false,variant:d.variant,walkDone:d.walkDone,exercises:Object.fromEntries(STRENGTH[d.variant].exercises.map(id=>[id,['done','easier','skip'].includes(d.exercises[id])?d.exercises[id]:'']))};
  }
  return drafts;
}
let storageProblem='',unreadableStorage=false;
function loadState() {
  try {const raw=localStorage.getItem(STORAGE_KEY);if(!raw)return blankState();const parsed=JSON.parse(raw),clean=validateState(parsed);if(parsed.version===2)clean.drafts=cleanDrafts(parsed.drafts);return clean;}
  catch {unreadableStorage=true;storageProblem='Saved data could not be read. Restore a valid backup before saving new entries.';return blankState();}
}
let state=loadState();
function persistState(next,replaceUnreadable=false) {
  if(unreadableStorage&&!replaceUnreadable)return false;
  try {const clean=validateState(next);clean.drafts=cleanDrafts(next.drafts);localStorage.setItem(STORAGE_KEY,JSON.stringify(clean));state=clean;unreadableStorage=false;storageProblem='';if(typeof PartnerSync!=='undefined')PartnerSync.changed();return true;}
  catch {storageProblem='This change could not be saved. Check browser storage or export a backup; keep this page open.';return false;}
}
function updateSettings(patch) {return persistState({...state,settings:{...state.settings,...patch}});}
function saveSession(record) {
  const next={...state,sessions:[...state.sessions.filter(s=>s.id!==record.id),record].sort((a,b)=>a.date.localeCompare(b.date)),drafts:{...state.drafts}};
  delete next.drafts[record.id];validateState(next);return persistState(next);
}
function backupData() {return {...validateState(state),drafts:{}};}
function restoreBackup(blob) {const clean=validateState(blob);clean.settings.reminders=false;return persistState(clean,true);}

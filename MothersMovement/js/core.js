'use strict';
function toDateStr(d) {return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function addDays(date,n) {const d=new Date(date+'T12:00:00');d.setDate(d.getDate()+n);return toDateStr(d);}
function dayOf(date) {return new Date(date+'T12:00:00').getDay();}
function monday(date) {return addDays(date,-((dayOf(date)+6)%7));}
function dateLabel(date) {return new Date(date+'T12:00:00').toLocaleDateString('en-IE',{weekday:'short',day:'numeric',month:'short'});}
function validDate(v) {return typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(new Date(v+'T12:00:00').getTime())&&toDateStr(new Date(v+'T12:00:00'))===v;}
function escapeHTML(v) {return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function defaultSettings() {return {name:'Mum',startDate:toDateStr(new Date()),reminderTime:'10:00',reminders:false};}
function planFor(date,settings) {
  if(date<settings.startDate)return {kind:'rest',name:'Before your start date'};
  const variant=({1:'lower',2:'upper',4:'lower',5:'upper'})[dayOf(date)];
  return variant?{kind:'strength',name:STRENGTH[variant].name,variant}:{kind:'rest',name:'Rest day'};
}
function routineFor(s) {return (s.legacy?LEGACY_STRENGTH:STRENGTH)[s.variant];}
function completedExercises(s) {return s.kind==='strength'?routineFor(s).exercises.filter(id=>['done','easier'].includes(s.exercises[id])).length:0;}
function walkMinutes(s) {return s.legacy?(s.kind==='walk'?s.minutes:0):(s.walkDone?WALK.minutes:0);}
function fullSession(s) {return s.kind==='strength'&&completedExercises(s)===routineFor(s).exercises.length&&(s.legacy||s.walkDone);}
function weekSummary(sessions,date) {
  const start=monday(date),end=addDays(start,6),rows=sessions.filter(s=>s.date>=start&&s.date<=end);
  return {days:new Set(rows.map(s=>s.date)).size,strength:rows.filter(s=>completedExercises(s)>0).length,complete:rows.filter(fullSession).length,walking:rows.reduce((n,s)=>n+walkMinutes(s),0)};
}
function partnerSummary(state) {
  const days={};
  for(const s of state.sessions) {
    if(s.legacy)continue;
    const n=completedExercises(s),parts=[];
    if(n)parts.push(`${n} of ${routineFor(s).exercises.length} exercises`);
    if(s.walkDone)parts.push(`${WALK.minutes} min walk`);
    days[s.date]={main:n>0,title:n?routineFor(s).name:'Walk',detail:parts.join(' · ')};
  }
  return {name:state.settings.name,goal:4,days};
}
function notificationDue(state,now) {
  const date=toDateStr(now),p=planFor(date,state.settings),time=String(now.getHours()).padStart(2,'0')+':'+String(now.getMinutes()).padStart(2,'0');
  return state.settings.reminders&&p.kind==='strength'&&time>=state.settings.reminderTime&&state.lastReminder!==date&&!state.sessions.some(s=>s.date===date&&completedExercises(s)>0);
}
function calendarICS(settings,today) {
  const start=today>settings.startDate?today:settings.startDate,stamp=today.replaceAll('-','')+'T000000Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Mothers Movement//Programme//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
  for(let i=0;i<7;i++) {
    const date=addDays(start,i),p=planFor(date,settings);if(p.kind==='rest')continue;
    lines.push('BEGIN:VEVENT',`UID:mothers-movement-${dayOf(date)}@local.programme`,`DTSTAMP:${stamp}`,`DTSTART:${date.replaceAll('-','')}T${settings.reminderTime.replace(':','')}00`,'DURATION:PT20M','RRULE:FREQ=WEEKLY;COUNT=8',`SUMMARY:${p.name} + 10 min walk at 4 km/h`,'DESCRIPTION:Four exercises and a level treadmill walk at 4 km/h.','BEGIN:VALARM','TRIGGER:-PT10M','ACTION:DISPLAY','DESCRIPTION:Strength session and 10 minute walk','END:VALARM','END:VEVENT');
  }
  lines.push('END:VCALENDAR');return lines.join('\r\n')+'\r\n';
}

'use strict';
const $=id=>document.getElementById(id);
const today=()=>toDateStr(new Date());
let activeScreen='home',toastTimeout;
function toast(message) {$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>$('toast').hidden=true,4500);}
function showStorageStatus() {$('storage-warning').hidden=!storageProblem;$('storage-warning').textContent=storageProblem;}
function saved(ok,message) {showStorageStatus();toast(ok?message:storageProblem);return ok;}
function navigateTo(screen,variant) {
  if(!['home','strength','progress','plan','settings'].includes(screen))return;
  activeScreen=screen;
  document.querySelectorAll('.screen').forEach(el=>el.classList.toggle('active',el.id==='screen-'+screen));
  document.querySelectorAll('.nav-tab').forEach(el=>{const on=el.dataset.screen===(screen==='settings'?'home':screen);el.classList.toggle('active',on);if(on)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current');});
  ({home:renderHome,strength:()=>renderStrength(variant),progress:renderProgress,plan:renderPlan,settings:renderSettings})[screen]();
  window.scrollTo(0,0);$('screen-'+screen).focus({preventScroll:true});
}
function sessionTitle(s) {return s.kind==='walk'?'Previous walk':routineFor(s).name;}
function sessionDetail(s) {
  if(s.legacy)return `${s.minutes} minutes · previous programme`;
  const n=completedExercises(s);
  return `${n}/${routineFor(s).exercises.length} exercises · ${s.walkDone?'10 min walk completed':'walk not completed'}`;
}
function renderHome() {
  const date=today(),p=planFor(date,state.settings),summary=weekSummary(state.sessions,date),done=state.sessions.find(s=>s.date===date&&!s.legacy);
  $('greeting').textContent=`Hello, ${state.settings.name||'Mum'}`;
  $('hero-date').textContent=new Date().toLocaleDateString('en-IE',{weekday:'long',day:'numeric',month:'long'});
  $('hero-title').textContent=done?(fullSession(done)?'Session complete':'Session saved'):p.name;
  $('hero-copy').textContent=done?sessionDetail(done):p.kind==='rest'?'Next session: '+nextSession(date).name+'.':'4 exercises + 10-minute walk at 4 km/h.';
  $('today-button').textContent=done?'View progress':p.kind==='rest'?'View weekly plan':'Open session';
  $('today-button').onclick=()=>navigateTo(done?'progress':p.kind==='rest'?'plan':'strength');
  const start=monday(date);
  $('week-dots').innerHTML=Array.from({length:7},(_,i)=>{const d=addDays(start,i),logged=state.sessions.some(s=>s.date===d&&completedExercises(s)>0);return `<div class="day-dot ${d===date?'today':''} ${logged?'done':''}"><span>${['M','T','W','T','F','S','S'][i]}</span><b aria-label="${dateLabel(d)}${logged?', strength logged':''}">${logged?'✓':new Date(d+'T12:00:00').getDate()}</b></div>`;}).join('');
  $('week-copy').textContent=`${summary.strength}/4 strength sessions · ${summary.walking} minutes walked`;
  const recent=[...state.sessions].reverse().slice(0,2);
  $('last-sessions').innerHTML=recent.length?recent.map(s=>`<div class="card"><span class="muted">${sessionTitle(s)}</span><strong>${dateLabel(s.date)}</strong><span class="muted small">${sessionDetail(s)}</span></div>`).join(''):'<div class="card empty-history">No sessions recorded.</div>';
}
function nextSession(date) {let d=date<state.settings.startDate?state.settings.startDate:addDays(date,1);while(planFor(d,state.settings).kind==='rest')d=addDays(d,1);return planFor(d,state.settings);}
function sessionDraft(variant) {
  const date=today(),id=`${date}-strength`,existing=state.sessions.find(s=>s.id===id&&!s.legacy),draft=state.drafts[id];
  const initial={id,date,kind:'strength',legacy:false,variant:planFor(date,state.settings).variant||nextSession(date).variant,exercises:{},walkDone:false};
  const d={...initial,...existing,...draft};
  return variant&&variant!==d.variant?{...initial,variant}:d;
}
function options(values,selected) {return values.map(([v,label])=>`<option value="${v}" ${v===selected?'selected':''}>${label}</option>`).join('');}
function renderStrength(variant) {
  const d=sessionDraft(variant),routine=STRENGTH[d.variant],alreadySaved=state.sessions.some(s=>s.id===d.id);
  $('strength-content').innerHTML=`<form id="strength-form" data-date="${d.date}"><div class="card compact-card"><label for="strength-variant">Session</label><select name="variant" id="strength-variant">${options(Object.entries(STRENGTH).map(([v,r])=>[v,r.name]),d.variant)}</select><p class="muted small session-meta">${dateLabel(d.date)} · approximately 15–20 minutes total</p>${alreadySaved?'<p class="muted small">Saving updates today’s entry.</p>':''}</div><article class="card exercise walk-item ${d.walkDone?'done':''}"><label class="exercise-check" for="walk-done"><input id="walk-done" name="walkDone" type="checkbox" ${d.walkDone?'checked':''}><span><strong>Treadmill walk</strong><small>10 minutes · 4 km/h · level incline</small></span></label><details><summary>Instructions</summary><p>Wear trainers and attach the safety clip. Start the belt slowly, then use 4 km/h for the walk. Slow the belt to stop before stepping off.</p></details></article>${routine.exercises.map((id,i)=>{
    const ex=EXERCISES[id],done=['done','easier'].includes(d.exercises[id]);
    return `<article class="card exercise ${done?'done':''}"><label class="exercise-check" for="ex-${id}"><input type="checkbox" name="ex-${id}" id="ex-${id}" ${done?'checked':''}><span><strong>${ex.name}</strong><small>${ex.target}</small></span></label><details><summary>Instructions</summary><p class="muted">${ex.kit}</p><p>${ex.cue}</p><p class="muted">Alternative: ${ex.alternative}</p></details></article>`;
  }).join('')}<div class="completion-bar"><span id="strength-completion" aria-live="polite"></span><button class="btn btn-primary btn-full" type="submit">Save session</button></div><p class="muted small session-note">Use light resistance and controlled movements. Rest as needed. Stop for pain or dizziness; reduce the treadmill speed if needed for safe control.</p></form>`;
  const form=$('strength-form');
  form.addEventListener('change',e=>{
    if(e.target.name==='variant') {const next=sessionDraft(e.target.value);if(!persistState({...state,drafts:{...state.drafts,[next.id]:next}}))showStorageStatus();renderStrength(next.variant);return;}
    const record=formRecord(form);persistState({...state,drafts:{...state.drafts,[record.id]:record}});showStorageStatus();updateChecklist(form);
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();const record=formRecord(form);
    if(!record.walkDone&&completedExercises(record)===0){toast('Tick an exercise or the walk before saving.');return;}
    try{if(saved(saveSession(record),'Session saved.'))navigateTo('progress');}catch{toast('Check your session selections before saving.');}
  });
  updateChecklist(form);
}
function formRecord(form) {
  const f=new FormData(form),date=form.dataset.date,variant=f.get('variant');
  return {id:`${date}-strength`,date,kind:'strength',legacy:false,variant,walkDone:f.has('walkDone'),exercises:Object.fromEntries(STRENGTH[variant].exercises.map(id=>[id,f.has('ex-'+id)?'done':'']))};
}
function updateChecklist(form) {
  const r=formRecord(form),n=completedExercises(r)+(r.walkDone?1:0);
  $('strength-completion').textContent=`${n}/5 completed`;
  form.querySelectorAll('.exercise').forEach(card=>card.classList.toggle('done',card.querySelector('input').checked));
}
function renderProgress() {
  const summary=weekSummary(state.sessions,today()),recent=[...state.sessions].reverse();
  $('progress-content').innerHTML=`<div class="stat-row"><div class="stat-box"><div class="val">${summary.strength}/4</div><div class="lbl">strength sessions<br>this week</div></div><div class="stat-box"><div class="val">${summary.complete}</div><div class="lbl">full sessions<br>this week</div></div><div class="stat-box"><div class="val">${summary.walking}</div><div class="lbl">walking minutes<br>this week</div></div></div><div class="card"><h2>Session history</h2>${recent.length?recent.slice(0,40).map(s=>`<div class="history-entry"><strong>${dateLabel(s.date)} · ${sessionTitle(s)}</strong><p class="muted">${sessionDetail(s)}</p><details><summary>Details</summary>${s.kind==='strength'?routineFor(s).exercises.map(id=>`<p>${EXERCISES[id].name}: ${['done','easier'].includes(s.exercises[id])?'completed':'not recorded'}</p>`).join(''):''}<button class="text-btn" data-delete="${s.id}">Delete entry</button></details></div>`).join(''):'<p class="muted">No sessions recorded.</p>'}</div><button class="btn btn-secondary btn-full" id="export-report">Download progress summary</button>`;
}
function renderPlan() {
  const s=state.settings,date=today(),start=monday(date<s.startDate?s.startDate:date);
  $('plan-content').innerHTML=`<div class="card"><h2>Weekly schedule</h2><p class="muted small">Start date: ${dateLabel(s.startDate)}</p>${Array.from({length:7},(_,i)=>{const d=addDays(start,i),p=planFor(d,s),done=state.sessions.some(x=>x.date===d&&completedExercises(x)>0);return `<div class="plan-day ${d===date?'is-today':''}"><div class="day-label">${['MON','TUE','WED','THU','FRI','SAT','SUN'][i]}<small>${new Date(d+'T12:00:00').getDate()}</small></div><div><strong>${p.name}</strong>${p.kind==='strength'?'<small>+ 10 min walk · 4 km/h</small>':''}</div><span aria-label="${done?'Logged':''}">${done?'✓':''}</span></div>`;}).join('')}</div>${Object.entries(STRENGTH).map(([variant,r])=>`<div class="card"><h2>${r.name}</h2><p class="muted small">${variant==='lower'?'Monday & Thursday':'Tuesday & Friday'}</p><div class="routine-line"><strong>Treadmill walk</strong><span>10 min · 4 km/h</span></div>${r.exercises.map(id=>`<div class="routine-line"><strong>${EXERCISES[id].name}</strong><span>${EXERCISES[id].target}</span></div>`).join('')}<button class="btn btn-secondary btn-full" data-routine="${variant}">Open ${r.name.toLowerCase()} session</button></div>`).join('')}`;
  $('source-links').innerHTML=SOURCES.map(([title,url])=>`<a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a>`).join('');
}
function renderSettings() {
  $('profile-name').value=state.settings.name;$('start-date').value=state.settings.startDate;$('reminder-time').value=state.settings.reminderTime;renderNotificationStatus();
  $('offline-status').textContent=swRegistration?'Offline support ready.':'Offline support needs HTTPS or localhost.';
}
function downloadFile(name,content,type) {const url=URL.createObjectURL(new Blob([content],{type})),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function progressReport() {return ['Mother’s Movement — progress summary',`For: ${state.settings.name}`,`Exported: ${today()}`,'',...state.sessions.map(s=>`${s.date} | ${sessionTitle(s)} | ${sessionDetail(s)}`)].join('\n');}
document.addEventListener('DOMContentLoaded',()=>{
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button');if(!btn)return;
    if(btn.dataset.screen)navigateTo(btn.dataset.screen);
    if(btn.dataset.routine)navigateTo('strength',btn.dataset.routine);
    if(btn.dataset.delete) {if(!confirm('Delete this session?'))return;const id=btn.dataset.delete,drafts={...state.drafts};delete drafts[id];if(saved(persistState({...state,sessions:state.sessions.filter(s=>s.id!==id),drafts}),'Entry deleted.'))renderProgress();}
    if(btn.id==='export-report')downloadFile(`movement-progress-${today()}.txt`,progressReport(),'text/plain');
  });
  $('settings-form').addEventListener('submit',e=>{e.preventDefault();const startDate=$('start-date').value;if(!validDate(startDate)){toast('Choose a valid start date.');return;}saved(updateSettings({name:$('profile-name').value.trim()||'Mum',startDate}),'Preferences saved.');});
  $('save-time').addEventListener('click',()=>{const v=$('reminder-time').value;if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)){toast('Choose a valid reminder time.');return;}saved(updateSettings({reminderTime:v}),'Reminder time saved. Replace old calendar events if needed.');});
  $('export-backup').addEventListener('click',()=>downloadFile(`movement-backup-${today()}.json`,JSON.stringify(backupData(),null,2),'application/json'));
  $('import-backup').addEventListener('change',async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>5_000_000)throw new Error('Choose a backup smaller than 5 MB.');const blob=JSON.parse(await file.text());validateState(blob);if(!confirm('Replace this app’s history and preferences with this backup?'))return;if(saved(restoreBackup(blob),'Backup restored.'))renderSettings();}catch(err){toast(err instanceof SyntaxError?'That file is not valid JSON.':err.message);}finally{e.target.value='';}});
  $('calendar-export').addEventListener('click',()=>{downloadFile('movement-reminders.ics',calendarICS(state.settings,today()),'text/calendar');toast('Import into your calendar. Replace any previous reminder series.');});
  initReminders();renderHome();showStorageStatus();
  PartnerSync.init({getSummary:()=>partnerSummary(state),openSettings:()=>{navigateTo('settings');$('partner-account').scrollIntoView();}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(activeScreen==='home')renderHome();checkReminder();}});
});

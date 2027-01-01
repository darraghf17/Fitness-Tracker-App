'use strict';
let swRegistration=null;
let reminderBusy=false;
function notificationSupport() {return window.isSecureContext && 'Notification' in window && 'serviceWorker' in navigator;}
function renderNotificationStatus() {
  const el=document.getElementById('notification-status');if(!el)return;
  el.textContent=!notificationSupport()?'Browser notifications are unavailable here. Use calendar reminders, or open the hosted app over HTTPS.':Notification.permission==='denied'?'Notifications are blocked. You can change this in browser settings, or use calendar reminders.':state.settings.reminders&&Notification.permission==='granted'?'Browser reminders are on while the app is open and active.':'Browser reminders are off. Calendar reminders work independently.';
  document.getElementById('enable-notifications').disabled=!notificationSupport()||Notification.permission==='denied';
  document.getElementById('test-notification').disabled=!notificationSupport()||Notification.permission!=='granted';
}
async function registerWorker() {
  if(!('serviceWorker' in navigator)||!window.isSecureContext)return null;
  try {const reg=await navigator.serviceWorker.register('./sw.js');swRegistration=await navigator.serviceWorker.ready;return reg;}
  catch {return null;}
}
async function showNotification(title,body,tag) {
  if(!notificationSupport()||Notification.permission!=='granted')return false;
  try {
    if(!swRegistration)await registerWorker();
    if(!swRegistration)return false;
    await swRegistration.showNotification(title,{body,icon:new URL('icons/icon-192.png',location.href).href,tag,data:{url:new URL('./',location.href).href}});
    return true;
  } catch{return false;}
}
async function checkReminder() {
  if(reminderBusy||document.hidden||!notificationSupport()||Notification.permission!=='granted'||!notificationDue(state,new Date()))return;
  reminderBusy=true;
  try {const p=planFor(today(),state.settings);if(await showNotification('Training reminder',`${p.name} + 10-minute walk at 4 km/h.`,'movement-'+today())){persistState({...state,lastReminder:today()});showStorageStatus();}}
  finally{reminderBusy=false;}
}
function initReminders() {
  if('serviceWorker' in navigator){
    const hadController=Boolean(navigator.serviceWorker.controller);let reloading=false;
    navigator.serviceWorker.addEventListener('controllerchange',()=>{if(hadController&&!reloading){reloading=true;location.reload();}});
  }
  registerWorker().then(()=>{if(activeScreen==='settings')renderSettings();});
  $('enable-notifications').addEventListener('click',async()=>{
    if(!notificationSupport()){toast('Use calendar reminders on this browser.');return;}
    try {
      // Permission request stays directly inside the user's tap, including on iOS.
      const permission=await Notification.requestPermission();
      if(permission==='granted') {saved(updateSettings({reminders:true}),'Browser reminders enabled. Try a test notification.');await registerWorker();}
      else toast('Permission was not granted. You can still use calendar reminders.');
    } catch {toast('This browser could not enable notifications. Use calendar reminders instead.');}
    renderNotificationStatus();
  });
  $('test-notification').addEventListener('click',async()=>{const ok=await showNotification('Your movement reminder','Four exercises and a 10-minute walk at 4 km/h.','movement-test');toast(ok?'Test sent. Check your device’s notification settings if it does not appear.':'Notification could not be sent. Try calendar reminders.');});
  $('disable-notifications').addEventListener('click',()=>{saved(updateSettings({reminders:false}),'Browser reminders turned off. Calendar alerts are managed in your calendar.');renderNotificationStatus();});
  setInterval(checkReminder,30000);
}

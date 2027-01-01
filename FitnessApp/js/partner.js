'use strict';
/* Shares a short daily summary between two exercise apps through Firestore.
   This file is identical in both apps. Each app supplies its own summary and
   its own js/partner-config.js. Full session history never leaves the phone.

   Summary shape:
     { name, goal, days: { 'YYYY-MM-DD': { main, title, detail } } }
   `main` marks a day that counts towards the weekly goal. */
const PartnerSync = (() => {
  const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
  const CACHE_KEY = 'partner_sync_last_seen';
  const DAYS_SHARED = 14;
  const RETRY_MS = 30000;

  let options = null;      // { getSummary, openSettings }
  let fb = null;           // loaded Firebase functions and handles
  let loading = false;
  let user;                // undefined until Firebase has checked the saved sign-in
  let partner = readCache();
  let problem = '';
  let lastSent = '';
  let sendTimer = null;
  let stopListening = null;

  const cfg = () => window.PARTNER_CONFIG || {};
  const configured = () => !!(cfg().firebase && cfg().firebase.apiKey && cfg().firebase.projectId);

  /* ─── Dates (always the phone's local day) ─────────────────────── */
  function dateStr(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function shift(date, n) {
    const d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return dateStr(d);
  }
  function mondayOf(date) {
    return shift(date, -((new Date(date + 'T12:00:00').getDay() + 6) % 7));
  }

  /* ─── Last seen partner summary, so the card also works offline ── */
  function readCache() {
    try { return JSON.parse(localStorage.getItem(CACHE_KEY)) || null; } catch { return null; }
  }
  function writeCache(value) {
    try {
      if (value) localStorage.setItem(CACHE_KEY, JSON.stringify(value));
      else localStorage.removeItem(CACHE_KEY);
    } catch {}
  }

  /* ─── Firebase ─────────────────────────────────────────────────── */
  async function load() {
    if (fb || loading || !configured()) return;
    loading = true;
    try {
      const [app, auth, store] = await Promise.all(
        ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(file => import(SDK + file)));
      // Named per person so both apps can be open in one browser with separate sign-ins.
      const instance = app.initializeApp(cfg().firebase, 'partner-' + cfg().me);
      fb = { auth, store, authHandle: auth.getAuth(instance), db: store.getFirestore(instance) };
      auth.onAuthStateChanged(fb.authHandle, onUser);
    } catch {
      setTimeout(load, RETRY_MS);   // Offline or blocked. The rest of the app carries on.
    } finally {
      loading = false;
      render();
    }
  }

  function onUser(next) {
    user = next;
    problem = '';
    lastSent = '';
    if (stopListening) { stopListening(); stopListening = null; }
    if (user) { listen(); send(); }
    else { partner = null; writeCache(null); }
    render();
  }

  function listen() {
    stopListening = fb.store.onSnapshot(fb.store.doc(fb.db, 'progress', cfg().partner), snap => {
      if (snap.exists()) {
        const data = snap.data();
        partner = {
          name: data.name, goal: data.goal, days: data.days || {},
          updatedAt: data.updatedAt && data.updatedAt.toMillis ? data.updatedAt.toMillis() : null,
        };
        writeCache(partner);
      } else if (!snap.metadata.fromCache) {
        partner = null;
        writeCache(null);
      }
      render();
    }, showProblem);
  }

  function showProblem(err) {
    problem = err && err.code === 'permission-denied'
      ? 'This sign-in is not allowed to share progress in this app.'
      : 'Progress could not be shared just now.';
    render();
  }

  function currentSummary() {
    const today = dateStr(new Date()), from = shift(today, 1 - DAYS_SHARED);
    const raw = options.getSummary(), days = {};
    Object.keys(raw.days).filter(d => d >= from && d <= today).sort().forEach(d => {
      const x = raw.days[d];
      days[d] = { main: !!x.main, title: String(x.title).slice(0, 60), detail: String(x.detail || '').slice(0, 160) };
    });
    return { name: String(raw.name || '').slice(0, 60), goal: raw.goal, days };
  }

  function send() {
    if (!fb || !user) return;
    const summary = currentSummary(), key = JSON.stringify(summary);
    if (key === lastSent) return;
    lastSent = key;
    // While offline, Firestore holds this and sends it on reconnecting. If the
    // app is closed first, the next launch sends the latest summary anyway.
    fb.store.setDoc(fb.store.doc(fb.db, 'progress', cfg().me), { ...summary, updatedAt: fb.store.serverTimestamp() })
      .catch(err => { if (lastSent === key) lastSent = ''; showProblem(err); });
  }

  /* Call after any saved change. Quick successive ticks become one write. */
  function changed() {
    clearTimeout(sendTimer);
    sendTimer = setTimeout(send, 800);
  }

  async function signIn(email, password) {
    try {
      await fb.auth.signInWithEmailAndPassword(fb.authHandle, email, password);
      return '';
    } catch (err) {
      if (err.code === 'auth/network-request-failed') return 'No connection. Try again when you are online.';
      if (err.code === 'auth/too-many-requests') return 'Too many attempts. Wait a few minutes and try again.';
      if (err.code === 'auth/operation-not-allowed') return 'Email sign-in is not switched on in Firebase yet.';
      return 'That email or password was not recognised.';
    }
  }

  /* ─── Display (text only, never HTML from the database) ────────── */
  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  const partnerLabel = () => cfg().partnerLabel || 'Your partner';

  function updatedText(ms) {
    if (!ms) return '';
    const d = new Date(ms), day = dateStr(d), today = dateStr(new Date());
    const time = d.toLocaleTimeString('en-IE', { hour: '2-digit', minute: '2-digit' });
    if (day === today) return `Updated today at ${time}`;
    if (day === shift(today, -1)) return `Updated yesterday at ${time}`;
    return `Updated ${d.toLocaleDateString('en-IE', { weekday: 'short', day: 'numeric', month: 'short' })}`;
  }

  function renderCard() {
    const card = document.getElementById('partner-card');
    if (!card) return;
    card.hidden = !configured();
    if (card.hidden) return;
    card.replaceChildren(el('h2', 'partner-title', `${partnerLabel()}’s week`));

    if (user === null) {
      card.append(el('p', 'partner-note', `Sign in once to see ${partnerLabel()}’s progress and share yours.`));
      const btn = el('button', 'btn btn-secondary btn-full', 'Sign in');
      btn.type = 'button';
      btn.addEventListener('click', () => options.openSettings());
      card.append(btn);
      return;
    }
    if (problem) card.append(el('p', 'partner-note partner-problem', problem));
    if (!partner) {
      if (!problem) card.append(el('p', 'partner-note', user ? `Nothing shared by ${partnerLabel()} yet.` : 'Connecting…'));
      return;
    }

    const today = dateStr(new Date()), start = mondayOf(today), done = partner.days[today];
    const now = el('div', 'partner-today' + (done ? ' done' : ''));
    now.append(el('strong', '', done ? `✓ ${done.title}` : 'Nothing logged today yet'));
    if (done && done.detail) now.append(el('span', '', done.detail));
    card.append(now);

    const row = el('div', 'partner-days');
    let count = 0;
    for (let i = 0; i < 7; i++) {
      const date = shift(start, i), entry = partner.days[date];
      if (entry && entry.main) count++;
      const day = el('div', 'partner-day' + (entry ? (entry.main ? ' done' : ' part') : '') + (date === today ? ' today' : ''));
      const mark = el('b', '', entry && entry.main ? '✓' : String(new Date(date + 'T12:00:00').getDate()));
      const name = new Date(date + 'T12:00:00').toLocaleDateString('en-IE', { weekday: 'long' });
      mark.setAttribute('role', 'img');
      mark.setAttribute('aria-label', `${name}: ${entry ? entry.title : 'nothing logged'}`);
      day.append(el('span', '', 'MTWTFSS'[i]), mark);
      row.append(day);
    }
    card.append(row, el('p', 'partner-note', `${count} of ${partner.goal} sessions this week`));
    const updated = updatedText(partner.updatedAt);
    if (updated) card.append(el('p', 'partner-updated', updated));
  }

  function renderAccount() {
    const box = document.getElementById('partner-account');
    if (!box) return;
    // Keep a half-typed sign-in form when something else triggers a render.
    const view = !configured() ? 'off' : user ? 'in' : fb && user === null ? 'out' : 'wait';
    if (view === 'out' && box.dataset.view === 'out') return;
    box.dataset.view = view;
    box.replaceChildren(el('h2', 'partner-title', `Share with ${partnerLabel()}`));

    if (view === 'off') { box.append(el('p', 'partner-note', 'Sharing has not been set up yet.')); return; }
    if (view === 'wait') { box.append(el('p', 'partner-note', 'Sign-in needs an internet connection. Connecting…')); return; }
    if (view === 'in') {
      box.append(el('p', 'partner-note', `Signed in as ${user.email}. ${partnerLabel()} can see your name, which sessions you did in the last ${DAYS_SHARED} days and how much of each you completed.`));
      if (problem) box.append(el('p', 'partner-note partner-problem', problem));
      const out = el('button', 'btn btn-secondary btn-full', 'Sign out');
      out.type = 'button';
      out.addEventListener('click', () => fb.auth.signOut(fb.authHandle));
      box.append(out);
      return;
    }

    const form = el('form');
    const field = (id, text, type, autocomplete) => {
      const label = el('label', '', text), input = el('input');
      label.htmlFor = input.id = id;
      input.type = type;
      input.autocomplete = autocomplete;
      input.required = true;
      form.append(label, input);
      return input;
    };
    const email = field('partner-email', 'Email', 'email', 'username');
    const password = field('partner-password', 'Password', 'password', 'current-password');
    const message = el('p', 'partner-note partner-problem');
    message.setAttribute('role', 'alert');
    const submit = el('button', 'btn btn-primary btn-full', 'Sign in');
    submit.type = 'submit';
    form.append(message, submit);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      submit.disabled = true;
      message.textContent = '';
      message.textContent = await signIn(email.value.trim(), password.value);
      submit.disabled = false;
    });
    box.append(form);
  }

  function render() { renderCard(); renderAccount(); }

  function init(opts) {
    options = opts;
    render();
    load();
    window.addEventListener('online', load);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      load();
      send();
      render();
    });
  }

  return { init, changed };
})();

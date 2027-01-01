  /* ═══════════════════════════════════════════════════════════════════
     RUNS — shows the planned workouts from Runna

     Display only: Runna plans the running and nothing is sent back to it.
     A web page can't read Runna's calendar, so the "Runna sync" GitHub job
     (.github/workflows/runna-sync.yml) reads it every few hours and leaves an
     encrypted copy on the runna-data branch. The calendar link is the key to
     it. This site is public: the link stays on the phone, never in the code.
  ═══════════════════════════════════════════════════════════════════ */
  const RUNS_FILE = 'https://raw.githubusercontent.com/darraghf17/Fitness-Tracker-App/runna-data/runs.json';
  const RUNS_MAX_AGE = 60 * 60 * 1000;          // look for changes at most once an hour
  const RUNS_STALE   = 36 * 60 * 60 * 1000;     // the job has stopped if its copy is older
  let _runsBusy = false;

  /* { url, events:[{ date, time, title, notes, link }], checked, updated, problem }
     checked: when the job last read Runna. updated: when this phone last looked. */
  function loadRuns() {
    return { url: '', events: [], checked: 0, updated: 0, problem: '', ...readJSON(KEYS.runs, {}) };
  }

  /* ─── Fetching ──────────────────────────────────────────────────── */
  function runsUrl(text) {
    try {
      const u = new URL(text.trim().replace(/^webcals?:/i, 'https:'));
      return u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  }

  async function fetchRuns(url) {
    const res = await fetch(RUNS_FILE, { cache: 'no-store' });
    if (res.status === 404) throw new Error('The Runna sync on GitHub has not run yet.');
    if (!res.ok) throw new TypeError();
    const file  = await res.json();
    const bytes = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const raw   = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('runna-sync:' + url));
    const key   = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    let plain;
    try {
      plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(file.iv) }, key, bytes(file.data));
    } catch { throw new Error('This link is not the same as the one saved on GitHub.'); }
    const { runs, checked } = JSON.parse(new TextDecoder().decode(plain));
    return { events: runs, checked };
  }

  /* Keeps the last runs on show when the phone is offline. */
  async function refreshRuns(force) {
    const { url, updated } = loadRuns();
    if (!url || _runsBusy || (!force && Date.now() - updated < RUNS_MAX_AGE)) return;
    _runsBusy = true;
    renderRuns();
    let result;
    try {
      result = { ...await fetchRuns(url), updated: Date.now(), problem: '' };
    } catch (err) {
      result = { problem: err instanceof TypeError ? 'Could not get your runs just now.' : err.message };
    }
    _runsBusy = false;
    const now = loadRuns();
    if (now.url === url) writeJSON(KEYS.runs, { ...now, ...result });   // unless removed meanwhile
    renderRuns();
  }

  /* ─── Display ───────────────────────────────────────────────────── */
  function escRun(s) {
    return String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  }

  /* One line for a day in the Calendar screen, or '' when there is no run. */
  function runsLine(dateStr) {
    if (dateStr < toDateStr(new Date())) return '';
    return loadRuns().events.filter(e => e.date === dateStr).map(e =>
      `<div class="run-line">${escRun(e.title)}${e.time ? ' · ' + e.time : ''}</div>`).join('');
  }

  function runRow(e, today) {
    const day  = e.date === today ? 'Today' : formatDisplayDate(e.date);
    const head = `<span class="run-day">${day}</span><span class="run-title">${escRun(e.title)}${e.time ? `<span class="run-time">${e.time}</span>` : ''}</span>`;
    return e.notes
      ? `<details class="run-row"><summary>${head}</summary><div class="run-notes">${escRun(e.notes)}${e.link ? `<a href="${escRun(e.link)}" target="_blank" rel="noopener">Open in Runna</a>` : ''}</div></details>`
      : `<div class="run-row">${head}</div>`;
  }

  function renderRuns() {
    const runs  = loadRuns();
    const today = toDateStr(new Date());
    const card  = document.getElementById('runs-card');
    card.hidden = !runs.url;
    if (runs.url) {
      const ahead = runs.events.filter(e => e.date >= today);
      const limit = toDateStr(addDays(new Date(), 7));
      const week  = ahead.filter(e => e.date < limit);
      const shown = week.length ? week : ahead.slice(0, 1);
      const empty = runs.updated ? 'Nothing planned in Runna.' : _runsBusy ? 'Getting your runs…' : '';
      const stale = runs.checked && Date.now() - runs.checked > RUNS_STALE;
      const note  = [runs.problem, (runs.problem || stale) && runs.checked && `Last updated from Runna ${formatDisplayDate(toDateStr(new Date(runs.checked)))}.`].filter(Boolean).join(' ');
      card.innerHTML = `<div class="card-title">${week.length || !shown.length ? 'Runna this week' : 'Next in Runna'}</div>`
        + (shown.map(e => runRow(e, today)).join('') || (empty && `<p class="runs-note">${empty}</p>`))
        + (note && `<p class="runs-note">${escRun(note)}</p>`);
    }

    document.getElementById('runs-form').hidden   = !!runs.url;
    document.getElementById('runs-linked').hidden = !runs.url;
    document.getElementById('runs-status').textContent = _runsBusy ? 'Getting your runs…'
      : runs.problem || `Connected. ${runs.events.filter(e => e.date >= today).length} workouts ahead.`;
  }

  function initRuns() {
    const input = document.getElementById('runs-url');
    const error = document.getElementById('runs-error');
    document.getElementById('runs-form').addEventListener('submit', e => {
      e.preventDefault();
      const url = runsUrl(input.value);
      error.textContent = url ? '' : 'Paste the whole calendar link from Runna.';
      if (!url) return;
      input.value = '';
      writeJSON(KEYS.runs, { url });
      refreshRuns(true);
    });
    document.getElementById('btn-runs-refresh').addEventListener('click', () => refreshRuns(true));
    document.getElementById('btn-runs-remove').addEventListener('click', () => {
      removeKey(KEYS.runs);
      renderRuns();
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { renderRuns(); refreshRuns(); }
    });
    renderRuns();
    refreshRuns();
  }

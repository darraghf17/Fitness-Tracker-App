
  function loadSettings() {
    return { ...SETTING_DEFAULTS, ...readJSON(KEY_SETTINGS, {}) };
  }

  function saveSettings(patch) {
    const updated = { ...loadSettings(), ...patch };
    writeJSON(KEY_SETTINGS, updated);
    return updated;
  }

  /* ─── SESSION DATA ──────────────────────────────────────────────── */
  function loadSessions(key) {
    return readJSON(key, []);
  }

  /* ─── HELPERS ───────────────────────────────────────────────────── */
  function toDateStr(d) {
    // Local date (not UTC) — avoids the day rolling early in timezones ahead of UTC
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function getAutoBlock(dateStr) {
    const d = new Date(dateStr + 'T00:00:00');
    for (const b of BLOCK_AUTO_RANGES) {
      if (d >= new Date(b.from + 'T00:00:00') && d <= new Date(b.to + 'T23:59:59')) return b.name;
    }
    return 'Block 1';
  }

  /* ─── TRAINING DAYS ─────────────────────────────────────────────────
     A block's schedule sets which sessions exist and their order. The days
     picked in Settings set when they happen. Weekdays are 0=Sun … 6=Sat.

     settings.trainingDays is a list of { from:'YYYY-MM-DD', days:[1,3,5] },
     oldest first. Each pick applies from its date on, so changing days never
     rewrites past weeks. With no pick, the block's own weekdays are used. */
  const WEEK_DAYS = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];   // weeks run Monday to Sunday

  function blockSchedule(blockName) {
    return BLOCK_SCHEDULES[blockName] || BLOCK_SCHEDULES['Block 1'];
  }

  function blockTrainingDays(blockName) {
    const schedule = blockSchedule(blockName);
    return WEEK_ORDER.filter(d => (schedule[WEEK_DAYS[d]] || 'Rest') !== 'Rest');
  }

  function trainingPick(dateStr) {
    return (loadSettings().trainingDays || []).filter(p => p.from <= dateStr).pop() || null;
  }

  function getTrainingDays(blockName, date) {
    const pick = trainingPick(toDateStr(date));
    return pick ? WEEK_ORDER.filter(d => pick.days.includes(d)) : blockTrainingDays(blockName);
  }

  function saveTrainingDays(days) {
    const from = toDateStr(new Date());
    const earlier = (loadSettings().trainingDays || []).filter(p => p.from < from);
    saveSettings({ trainingDays: [...earlier, { from, days }] });
  }

  /* The weekday in the block's schedule that this date follows, or -1 for a
     rest day. Sessions are handed out in order across the picked days and carry
     on into the next week, so none is lost when there are fewer days than
     sessions. A pick made mid-week carries on from the session that was due,
     then the order starts again from the first session on the next Monday. */
  function getTemplateDay(blockName, date) {
    const sessions = blockTrainingDays(blockName);
    const pick = trainingPick(toDateStr(date));
    if (!pick) return sessions.includes(date.getDay()) ? date.getDay() : -1;

    const days = getTrainingDays(blockName, date);
    const pos  = days.indexOf(date.getDay());
    if (pos < 0 || !sessions.length) return -1;

    const from   = new Date(pick.from + 'T00:00:00');
    const monday = d => addDays(d, -((d.getDay() + 6) % 7));
    const weeks  = Math.round((monday(date) - monday(from)) / (7 * 86400000));
    const midweekStart = from.getDay() !== 1;
    let index;
    if (midweekStart && weeks === 0) {
      const passed = days.filter(d => WEEK_ORDER.indexOf(d) < WEEK_ORDER.indexOf(from.getDay())).length;
      index = sessionDue(blockName, pick) + pos - passed;
    } else {
      index = (weeks - (midweekStart ? 1 : 0)) * days.length + pos;
    }
    return sessions[index % sessions.length];
  }

  /* Position in the block's order of the session that was next when a pick was
     made, going by the days that applied just before it. */
  function sessionDue(blockName, pick) {
    const sessions = blockTrainingDays(blockName);
    const from = new Date(pick.from + 'T00:00:00');
    for (let back = 1; back <= 7; back++) {
      const last = getTemplateDay(blockName, addDays(from, -back));
      if (last >= 0) return (sessions.indexOf(last) + 1) % sessions.length;
    }
    return 0;
  }

  function addDays(d, n) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  }

  function getDayType(blockName, date) {
    const day = getTemplateDay(blockName, date);
    return day < 0 ? 'Rest' : blockSchedule(blockName)[WEEK_DAYS[day]];
  }

  function formatDisplayDate(dateStr) {
    if (!dateStr) return '—';
    const d = new Date(dateStr + 'T00:00:00');
    const D = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    const M = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    return `${D[d.getDay()]} ${d.getDate()} ${M[d.getMonth()]}`;
  }

  function calcStreak(sessions) {
    if (!sessions.length) return 0;
    const uniqueDates = [...new Set(sessions.map(s => s.date).filter(Boolean))].sort().reverse();
    if (!uniqueDates.length) return 0;
    const today     = toDateStr(new Date());
    const yesterday = toDateStr(new Date(Date.now() - 86400000));
    if (uniqueDates[0] !== today && uniqueDates[0] !== yesterday) return 0;
    let cursor = new Date(uniqueDates[0] + 'T00:00:00');
    let streak = 0;
    for (const d of uniqueDates) {
      if (d === toDateStr(cursor)) { streak++; cursor = new Date(cursor.getTime() - 86400000); }
      else break;
    }
    return streak;
  }

  /* ─── NAVIGATION ────────────────────────────────────────────────── */
  // Several screens share one bottom-nav tab (Recovery groups mobility+rehab;
  // Insights groups progress+overload+report; settings keeps Home lit). This
  // maps a screen to the tab that should highlight while it's open.
  const NAV_GROUP = {
    'screen-home':     'screen-home',
    'screen-gym':      'screen-gym',
    'screen-mobility': 'screen-mobility',
    'screen-rehab':    'screen-mobility',
    'screen-progress': 'screen-progress',
    'screen-overload': 'screen-progress',
    'screen-report':   'screen-progress',
    'screen-calendar': 'screen-calendar',
    'screen-settings': 'screen-home',
  };

  function navigateTo(screenId) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const tab = document.querySelector(`.nav-tab[data-target="${NAV_GROUP[screenId] || screenId}"]`);
    if (tab) tab.classList.add('active');
    const scr = document.getElementById(screenId);
    if (scr) scr.classList.add('active');
    window.scrollTo(0, 0);
    if (screenId === 'screen-home')     renderDashboard();
    if (screenId === 'screen-gym')      renderGymLogger();
    if (screenId === 'screen-mobility') renderMobilityLogger();
    if (screenId === 'screen-rehab')    renderRehabLogger();
    if (screenId === 'screen-progress') renderProgress();
    if (screenId === 'screen-overload') renderOverload();
    if (screenId === 'screen-report')   renderReport();
    if (screenId === 'screen-settings') renderSettings();
    if (screenId === 'screen-calendar') renderCalendar();
  }


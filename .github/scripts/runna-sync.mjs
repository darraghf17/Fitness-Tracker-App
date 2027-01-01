// Usage: RUNNA_ICS_URL=<calendar link> node runna-sync.mjs <output file>
// This repository is public, so its logs and branches are too. Print no run
// details, and write only the encrypted file. The key comes from the calendar
// link, which the app also has (see FitnessApp/js/runs.js).
import { writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { pathToFileURL } from 'node:url';

process.env.TZ = 'Europe/Dublin';

const text = v => v.replace(/\\([nN,;\\])/g, (_, c) => (c === 'n' || c === 'N') ? '\n' : c).trim();

// '20270104' is an all-day run. A trailing Z is UTC. Any other time is local.
function when(v) {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(?:\d{2})?(Z)?)?$/.exec(v.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi, utc] = m;
  if (!h) return { date: `${y}-${mo}-${d}`, time: '' };
  if (!utc) return { date: `${y}-${mo}-${d}`, time: `${h}:${mi}` };
  const t = new Date(Date.UTC(+y, mo - 1, +d, +h, +mi)), two = n => String(n).padStart(2, '0');
  return { date: `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())}`, time: `${two(t.getHours())}:${two(t.getMinutes())}` };
}

// Planned workouts only. Completed ones carry private notes and are left out.
export function plannedRuns(ics) {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(ics)) throw new Error('The link did not return a calendar.');
  const runs = [];
  let ev = null, nested = 0;
  for (const line of ics.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = /^([A-Za-z-]+)((?:;[^:;="]+=(?:"[^"]*"|[^:;"]*))*):(.*)$/.exec(line);
    if (!m) continue;
    const name = m[1].toUpperCase(), value = m[3];
    if (name === 'BEGIN') {
      if (value === 'VEVENT') { ev = {}; nested = 0; }
      else if (ev) nested++;
    } else if (name === 'END') {
      if (value === 'VEVENT') {
        if (ev?.when && ev.planned) {
          const link = /https:\/\/club\.runna\.com\/\S+/.exec(ev.notes || '')?.[0] || '';
          const notes = (ev.notes || '').split('\n').filter(l => !link || !l.includes(link)).join('\n').trim();
          runs.push({ ...ev.when, title: ev.title || 'Run', notes, link });
        }
        ev = null;
      } else if (ev) nested--;
    } else if (ev && !nested) {
      if (name === 'UID') ev.planned = value.startsWith('UPCOMING_');
      if (name === 'DTSTART') ev.when = when(value);
      if (name === 'SUMMARY') ev.title = text(value);
      if (name === 'DESCRIPTION') ev.notes = text(value);
    }
  }
  return runs.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

export async function encrypt(url, value) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('runna-sync:' + url));
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(value)));
  return { iv: Buffer.from(iv).toString('base64'), data: Buffer.from(data).toString('base64') };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const link = (process.env.RUNNA_ICS_URL || '').trim().replace(/^webcals?:/i, 'https:');
  if (!link) throw new Error('Add the RUNNA_ICS_URL secret to this repository first.');
  const url = new URL(link).href;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Runna answered ${res.status}.`);
  const runs = plannedRuns(await res.text());
  writeFileSync(process.argv[2], JSON.stringify(await encrypt(url, { checked: Date.now(), runs })));
  console.log('Planned runs encrypted.');
}

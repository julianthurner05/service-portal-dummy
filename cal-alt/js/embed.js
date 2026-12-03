/* ================================================================
   CALENDAR (ALT) – Kopie des calendar-iframe (cal-iframe.sound-dna.com)
   als Ausgangspunkt fürs Redesign, im Portal unter „Calendar (alt)“.
   Unterschiede zum Original: zeigt ohne ?store= den Stand von IKEA
   Innsbruck (data/ikea-innsbruck.json), die „Live“-Haken kommen aus
   einer Momentaufnahme (data/<store>.live.json) statt aus der API.
   ================================================================
   EMBED CALENDAR – eigenständige, schreibgeschützte Wochenansicht
   - Datensatz kommt pro Store aus data/<store>.json (?store=… oder
     Pfadsegment /<store>/), nicht mehr aus den Scheduler-Karten;
     ?store=all-ikea ist der Master Viewer mit Store-Auswahl (MASTER_VIEWS)
   - Kategorie färbt die Slots, Hover leuchtet alle Slots eines Spots
   - Öffnungszeiten & Quiet Hours werden als gesperrt gezeichnet,
     an Sondertagen gilt die Sonderöffnungszeit (data.specialHours)
   - Keine Edit-Funktionen: kein Stift, kein "Schedule spot here"
   ================================================================ */

/* ---- Helfer (aus app.js übernommen) ---- */
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
const hhmm = mins => `${pad2(Math.floor(mins / 60))}:${pad2(mins % 60)}`;
const minutesOf = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function parseDate(str) {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(str || '');
  return m ? new Date(+m[3], +m[2] - 1, +m[1]) : new Date();
}

const dayIdx = date => (date.getDay() + 6) % 7;

function mondayOf(d) {
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  m.setDate(m.getDate() - dayIdx(m));
  return m;
}

/* Startansicht (beim Öffnen und mit „Today“): diese Woche – am Sonntag schon die Folgewoche,
   am Handy deren Montag (Bernhard, 08.11.2026: „alle kalender am sonntag schon die folgewoche zeigen“) */
const isSunday = d => dayIdx(d) === 6;
function startWeek(d = new Date()) {
  const m = mondayOf(d);
  if (isSunday(d)) m.setDate(m.getDate() + 7);
  return m;
}
const startDay = (d = new Date()) => (isSunday(d) ? 0 : dayIdx(d));

const use = name => `<use href="#i-${name}"/>`;
const icon = (name, cls = '') => `<svg class="icon${cls ? ' ' + cls : ''}">${use(name)}</svg>`;

/* ---- Kategorien (aus schedule.js übernommen) ---- */
const CATEGORIES = [
  { value: 'closing',    label: 'Opening/Closing', color: 'var(--cat-closing)' },
  { value: 'standard',   label: 'Standard',        color: 'var(--cat-standard)' },
  { value: 'commercial', label: 'Commercial',      color: 'var(--cat-commercial)' },
  { value: 'special',    label: 'Special',         color: 'var(--cat-special)' },
];
const catOf    = id => CATEGORIES.find(c => c.value === id) || {};
const catColor = id => catOf(id).color || 'transparent';

function catVars(id) {
  const v = { '--cat': catColor(id), '--cat-tint': '', '--cat-tint-strong': '' };
  if (id === 'commercial') { v['--cat-tint'] = 'var(--cat-tint-commercial)'; v['--cat-tint-strong'] = 'var(--cat-tint-commercial-strong)'; }
  return v;
}
const catStyle = id => Object.entries(catVars(id)).filter(([, v]) => v).map(([k, v]) => `${k}:${v};`).join('');

/* ---- DOM ---- */
const calStore  = document.getElementById('cal-store');
const calGrid   = document.getElementById('cal-grid');
const calRange  = document.getElementById('cal-range');
const calLegend = document.getElementById('cal-legend');
const calDays   = document.getElementById('cal-days');
const calNotices = document.getElementById('cal-notices');
const calendarView = document.querySelector('.calendar-view');

const isMobile = () => window.matchMedia('(max-width: 980px)').matches;
let mobileDay = startDay();             /* Tagesansicht am Handy */

const SLOT_MIN       = 15;                         /* Länge eines Slots in Minuten – einzige Quelle fürs Raster */
const CAL_HOUR_START = 9;                          /* kein Store öffnet früher */
const CAL_HOUR_END   = 21;                         /* späteste Schließzeit */
/* + 1: die Zeile zur Schließzeit selbst, dort liegt die letzte Schlussdurchsage (z. B. Fr 21:00) */
const CAL_SLOTS      = (CAL_HOUR_END - CAL_HOUR_START) * 60 / SLOT_MIN + 1;
const SLOTS_PER_HOUR = 60 / SLOT_MIN;
document.documentElement.style.setProperty('--cal-slots', CAL_SLOTS);
const DAYS           = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY_NAMES      = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_SHORT    = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---- Store-Datensatz: einzige Quelle für Regeln und Schedules ----
   Wird aus data/<store>.json geladen; bis dahin bleibt alles leer. */
let STORE_HOURS = [null, null, null, null, null, null, null];
let SPECIAL_HOURS = [];   /* data.specialHours: abweichende Öffnungszeiten an einzelnen Tagen (Late Night, Feiertage …) */
let RESERVED_TIMES = [];  /* data.reservedTimes: freigehaltene Zeiten für außerordentliche Spots (8.12., Silvester …) */
let QUIET_HOURS = [];
let SCHEDULES   = [];
let NOTICES     = [];   /* data.notices: geplante Spots, die nicht übernommen werden konnten */
/* Hinweise nur für freigegebene Stores – alle anderen zeigen nie einen, auch wenn einer in ihren
   Daten stünde. Erweitern nur auf ausdrückliche Freigabe von Bernhard.
   Live-Stores (Salzburg und Wien Nord seit 07.11.2026, Wien Westbahnhof seit 09.11.2026): die Hinweise schreibt
   der Worker calendar-automation. */
const NOTICE_STORES = ['demo-kalender', 'ikea-salzburg', 'ikea-wien-nord', 'ikea-wien-westbahnhof', 'ikea-voesendorf', 'ikea-linz-haid', 'ikea-innsbruck'];
/* „live“ am Spot: in der To-do-Liste abgehakt, also im Barix-Portal eingetragen (Liste von
   schedule-to-do/api/live/<slug>, worker/todo.js) – zum Ausprobieren nur im Demo-Kalender (Julian, 09.11.2026) */
const LIVE_STORES = ['demo-kalender', 'ikea-salzburg', 'ikea-wien-nord', 'ikea-wien-westbahnhof', 'ikea-voesendorf', 'ikea-linz-haid', 'ikea-innsbruck'];   /* seit 11.11.2026 alle (vorher nur Demo) */
let LIVE_ITEMS = [];

/* Läuft diese Spielzeit laut Barix-Auftrag (abgehakt)? Gleicher Titel, gleiche Audiodatei (falls bekannt),
   die Uhrzeit gehört zum Auftrag und der Tag liegt in seinem Zeitraum bzw. ist sein Einzeltermin */
function isLive(o, date, time) {
  if (!LIVE_ITEMS.length) return false;
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  return LIVE_ITEMS.some(it => {
    if (it.title !== o.title || (it.spot && o.spot && it.spot !== o.spot) || !(it.times || []).includes(time)) return false;
    const from = strictDate(it.start);
    if (!from) return false;
    if (it.single) return d.getTime() === from.getTime();
    const to = it.end ? strictDate(it.end) : null;
    return d >= from && (!to || d <= to) && (it.days || []).includes(DAYS[dayIdx(d)]);
  });
}
/* Lokal (overview.html über python3 -m http.server) gibt es die Haken-Liste nicht – dann online holen,
   damit die lokale Übersicht dieselben „live“-Tags zeigt (Julian, 11.11.2026) */
const LIVE_API = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? 'https://cal-iframe.sound-dna.com/' : '';
/* Lokale Übersicht (Julian, 18.11.2026: „mach dass die übersicht immer den online-stand zeigt“): mit ?quelle=online
   holt der Kalender auf localhost die Daten von cal-iframe.sound-dna.com statt aus dem lokalen Repo und schaut jede
   Minute nach, ob sich etwas geändert hat – dann zeichnet er neu, Woche und Tag bleiben stehen. Online (beim Kunden)
   ist LIVE_API leer, dort ändert sich nichts. */
const DATA_ONLINE = !!LIVE_API && new URLSearchParams(location.search).get('quelle') === 'online';
const DATA_BASE = DATA_ONLINE ? LIVE_API : '';
const DATA_REFRESH_MS = 60000;
let DATA_SIG = '';
/* null = Liste gerade nicht erreichbar (beim Nachschauen bleiben dann die bisherigen Tags stehen) */
async function loadLive(slug) {
  if (!LIVE_STORES.includes(slug)) return [];
  try {
    const res = await fetch(`data/${encodeURIComponent(slug)}.live.json`, { cache: 'no-store' });   /* Momentaufnahme statt API */
    if (!res.ok) return null;
    const j = await res.json();
    return Array.isArray(j.items) ? j.items : [];
  } catch { return null; }   /* ohne Liste einfach ohne „live“ – der Kalender lädt trotzdem */
}

/* Store-Slug: erst ?store=…, sonst letztes Pfadsegment (/<store>/) */
function storeSlug() {
  const p = new URLSearchParams(location.search).get('store');
  return p || 'ikea-innsbruck';   /* Portal: Beispielinhalt aus Innsbruck */
}

/* ---- Master Viewer (Julian, 24.11.2026: „mach einen neuen link der all ikea heißt und ein master viewer link ist, wo per
   dropdown alle kalender einsehbar sind, wo sich auch ganz gleich alles updatet“) ----
   ?store=all-ikea: derselbe Kalender mit Store-Auswahl vor der Woche, wie die Rolle Master Viewer im SpotTool. Gezeigt wird
   immer der gewählte Store genau wie unter ?store=<slug> – gleiche Daten, Hinweise und „live“-Tags. Wechseln ohne Neuladen,
   Woche, Tag und Ansicht bleiben stehen; jede Minute schaut er nach, ob sich etwas geändert hat (unten bei loadStore).
   Braucht wie jeder Kundenstore eine signierte URL (worker/index.js) – nie in PUBLIC_STORES. Neuer IKEA-Store: hier ergänzen. */
const MASTER_VIEWS = {
  'all-ikea': [
    { value: 'ikea-voesendorf',       label: 'IKEA Vösendorf' },
    { value: 'ikea-wien-westbahnhof', label: 'IKEA Wien Westbahnhof' },
    { value: 'ikea-wien-nord',        label: 'IKEA Wien Nord' },
    { value: 'ikea-linz-haid',        label: 'IKEA Linz Haid' },
    { value: 'ikea-innsbruck',        label: 'IKEA Innsbruck' },
    { value: 'ikea-salzburg',         label: 'IKEA Salzburg' },
  ],
};
const MASTER = Object.prototype.hasOwnProperty.call(MASTER_VIEWS, storeSlug()) ? MASTER_VIEWS[storeSlug()] : null;
/* zuletzt gewählter Store – nur im Browser des Besuchers, wie die Ansicht (DENSITY_KEY); gesperrt: der erste der Liste */
const MASTER_KEY = 'cal-master-store';
function savedMasterStore() {
  let v = null;
  try { v = localStorage.getItem(MASTER_KEY); } catch { /* gesperrt */ }
  return MASTER.some(o => o.value === v) ? v : MASTER[0].value;
}
function saveMasterStore(slug) {
  try { localStorage.setItem(MASTER_KEY, slug); } catch { /* gesperrt – dann eben nicht gemerkt */ }
}
/* gezeigter Store: im Master Viewer der gewählte, sonst der aus der URL */
let currentSlug = MASTER ? savedMasterStore() : storeSlug();

let calWeekStart = startWeek();

const slotIndex = t => Math.floor((minutesOf(t) - CAL_HOUR_START * 60) / SLOT_MIN);
const slotTime  = s => hhmm(CAL_HOUR_START * 60 + s * SLOT_MIN);

/* Zeitspalte: volle Stunde kräftig, halbe Stunde nur im ausgeklappten Modus;
   gestreckte Slots (rowsPer > 1) bekommen leere Zusatzzeilen */
function timeColumn(rowsPer) {
  let html = '<div class="cal-col cal-col--time"><div class="cal-col__head"></div><div class="cal-col__body">';
  for (let s = 0; s < CAL_SLOTS; s++) {
    const hour = s % SLOTS_PER_HOUR === 0;
    const half = !hour && s % (SLOTS_PER_HOUR / 2) === 0;
    html += `<div class="cal-time${half ? ' cal-time--half' : ''}">${hour || half ? slotTime(s) : ''}</div>`;
    html += '<div class="cal-time"></div>'.repeat(rowsPer[s] - 1);
  }
  return html + '</div></div>';
}
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const weekDates = monday => [...Array(7)].map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; });

/* Slot wird als offen gezeichnet: an jedem offenen Tag das ganze Raster 09:00–21:00, unabhängig von der
   Öffnungszeit (Julian, 10.11.2026: „einfach bei allen jeden Tag slots von 9-21h“ – Late Night ohne
   Sonderöffnungszeit). Geschlossene Tage (storeHours null, geschlossener Sondertag) bleiben zu. */
function isOpen(date) {
  return !!hoursOn(date);
}

/* Öffnungszeit an einem Datum: Sonderöffnungszeit (null = geschlossen), sonst die reguläre des Wochentags.
   Gleiche Regeln wie specialCovers/specialOn in scripts/validate.js: Eintrag { date } oder { from, to, days? },
   je Tag höchstens einer; Einträge mit kaputtem Datum oder kaputten Zeiten gelten nicht. */
function strictDate(str) {   /* parseDate oben fällt bei Unsinn auf heute zurück – hier nicht */
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(str || '');
  if (!m) return null;
  const d = new Date(+m[3], +m[2] - 1, +m[1]);
  return d.getMonth() === +m[2] - 1 && d.getDate() === +m[1] ? d : null;
}
const validHours = h => Array.isArray(h) && h.length === 2 && /^\d\d:\d\d$/.test(h[0]) && /^\d\d:\d\d$/.test(h[1]) && minutesOf(h[0]) < minutesOf(h[1]);
function specialCovers(e, d) {
  if (!e || typeof e !== 'object' || Array.isArray(e)) return false;
  if (e.date !== undefined) { const x = strictDate(e.date); return !!x && x.getTime() === d.getTime(); }
  const f = strictDate(e.from), t = strictDate(e.to);
  return !!f && !!t && d >= f && d <= t && (!Array.isArray(e.days) || e.days.includes(DAYS[dayIdx(d)]));
}
function hoursOn(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const e = SPECIAL_HOURS.find(x => specialCovers(x, d) && (x.hours === null || validHours(x.hours)));
  return e ? e.hours : STORE_HOURS[dayIdx(d)];
}

/* Geschlossener Sondertag (specialHours mit hours: null – Feiertage): Spalte bleibt sichtbar und zeigt nur
   „Geschlossen“, Spots laufen dort nicht (Julian, 19.11.2026: „diese sachen auch einfach anzeigen … Geschlossen“) */
function specialClosed(date) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const e = SPECIAL_HOURS.find(x => specialCovers(x, d) && (x.hours === null || validHours(x.hours)));
  return !!e && e.hours === null;
}

/* Freigehaltene Zeiten (data.reservedTimes) – gleiche Regeln wie reservedAt/forReserved in scripts/validate.js:
   Eintrag { date } oder { from, to, days? }, optional hours ["HH:MM","HH:MM"] (beide inklusive, ohne = ganzer Tag).
   Dort laufen nur Spots, die eigens für freigehaltene Tage geplant sind (Einzeltermin an so einem Tag oder befristeter
   Wochen-Spot, der nur an solchen Tagen spielt); alle anderen fallen dort aus (Julian, 19.11.2026). */
const reservedList = () => RESERVED_TIMES.filter(e => e && typeof e === 'object' && !Array.isArray(e) && (e.hours === undefined || validHours(e.hours)));
const reservedDay = d => reservedList().some(e => specialCovers(e, d));
const reservedAt = (d, t) => reservedList().some(e => specialCovers(e, d) &&
  (e.hours === undefined || (minutesOf(t) >= minutesOf(e.hours[0]) && minutesOf(t) <= minutesOf(e.hours[1]))));
const forReservedCache = new WeakMap();
function forReserved(o) {
  if (forReservedCache.has(o)) return forReservedCache.get(o);
  let res = false;
  const start = strictDate(o.start);
  if (reservedList().length && start) {
    if (o.type === 'single') res = reservedDay(start);
    else if (o.end && strictDate(o.end) && (strictDate(o.end) - start) / 86400000 < 400) {
      const end = strictDate(o.end);
      let any = true, hit = false;
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        if (!(o.days || []).includes(DAYS[dayIdx(d)])) continue;
        if (!reservedDay(d)) { any = false; break; }
        hit = true;
      }
      res = any && hit;
    }
  }
  forReservedCache.set(o, res);
  return res;
}

/* Gespielte Slots eines Tages (1:1 aus dem SpotTool): vergangene Tage ganz,
   heute bis einschließlich des laufenden Slots, künftige Tage keiner */
function playedSlots(date, now = new Date()) {
  const d0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const n0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (d0 < n0) return CAL_SLOTS;
  if (d0 > n0) return 0;
  const elapsed = now.getHours() * 60 + now.getMinutes() - CAL_HOUR_START * 60;
  return elapsed < 0 ? 0 : Math.min(CAL_SLOTS, Math.floor(elapsed / SLOT_MIN) + 1);
}
let playedMark = '';                   /* Stand beim letzten Aufbau – ändert er sich, neu zeichnen */

/* Quiet Hour; an Ausnahmetagen (q.except, z. B. Vösendorf 30.12.2026) gilt sie nicht – wie in scripts/validate.js */
function isQuiet(dayI, time, date) {
  const ds = date ? `${pad2(date.getDate())}.${pad2(date.getMonth() + 1)}.${date.getFullYear()}` : '';
  return QUIET_HOURS.some(q => q.day === dayI && minutesOf(time) >= minutesOf(q.from) && minutesOf(time) < minutesOf(q.to)
    && !(ds && Array.isArray(q.except) && q.except.includes(ds)));
}

/* Slot-Vorkommen eines Schedules an einem Datum */
function occurrences(o, date) {
  const start = parseDate(o.start);
  if (date < start) return [];
  if (o.type === 'single') {
    if (!sameDay(start, date)) return [];
  } else {
    if (o.end && date > parseDate(o.end)) return [];
    if (!(o.days || []).includes(DAYS[dayIdx(date)])) return [];
  }

  const times = [];
  if (o.times) times.push(...o.times);
  else if (o.once) times.push(o.from);
  else {
    for (let t = minutesOf(o.from); t <= minutesOf(o.to); t += o.every) times.push(hhmm(t));
  }
  const di = dayIdx(date);
  const d0 = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const cleared = t => !forReserved(o) && reservedAt(d0, t);   /* freigehalten – nur eigens geplante Spots laufen */
  return times
    .map(t => ({ time: t, slot: slotIndex(t) }))
    .filter(x => x.slot >= 0 && x.slot < CAL_SLOTS && !isQuiet(di, x.time, date) && !cleared(x.time));
}

/* ---- Hinweise: geplante Spots, die nicht übernommen werden konnten ----
   Leiste über dem Raster (Grund + was im Scheduler zu tun ist) und eine
   gestrichelte Markierung an der geplanten Stelle im Raster. Abgelaufene
   Hinweise (geplantes Datum vorbei) werden nicht angezeigt. */
const DAY_DE = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
/* Markierung ohne Hover-Label (Julian, 09.11.2026) – die Erklärung steht in der Leiste oben */

function noticeActive(n, today) {
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const last = n.type === 'single' ? parseDate(n.start) : (n.end ? parseDate(n.end) : null);
  return !last || last >= t0;
}

function noticePlan(n) {
  const times = n.times || [];
  /* steht selbst in Klammern hinter dem Titel → Anzahl ohne eigene Klammer */
  const t = times.length > 4 ? `${times[0]}–${times[times.length - 1]} · ${times.length} Slots` : times.join(', ');
  if (n.type === 'single') {
    const d = parseDate(n.start);
    return `${d ? `${DAY_DE[dayIdx(d)]} ` : ''}${n.start} · ${t}`;
  }
  const days = (n.days || []).map(c => DAY_DE[DAYS.indexOf(c)]).filter(Boolean).join(', ');
  return `${days} · ${t} · ab ${n.start}${n.end ? ` bis ${n.end}` : ''}`;
}

/* Je Fehler (rot) direkt darunter seine Lösung (→) – Julian, 22.11.2026: „in rot einfach möglichst kurz und klar was der
   fehler ist und dann darunter im pfeil was zu tun ist“. Eine gleiche Lösung steht nur einmal. Ältere Hinweise, deren
   Lösungen nicht je Fehler gespeichert sind, wie bisher: erst alle Fehler, dann alle Lösungen. */
function noticeLines(n) {
  const ps = n.problems || [], fs = n.fixes || [];
  const problem = p => `<div class="cal-notices__problem">${escapeHtml(p)}</div>`;
  /* eine zweite Möglichkeit steht in einer eigenen Zeile mit „Oder:“ – jede Zeile mit eigenem Pfeil */
  const fix = f => String(f).split('\n').map(l => `<div class="cal-notices__fix">${escapeHtml(l)}</div>`).join('');
  if (ps.length !== fs.length) return ps.map(problem).join('') + fs.map(fix).join('');
  const shown = new Set();
  return ps.map((p, i) => {
    const f = fs[i] && !shown.has(fs[i]) ? fs[i] : '';
    if (f) shown.add(f);
    return problem(p) + (f ? fix(f) : '');
  }).join('');
}

function renderNotices() {
  const active = NOTICES.filter(n => noticeActive(n, new Date()));
  calNotices.hidden = !active.length;
  if (!active.length) { calNotices.innerHTML = ''; return; }
  const head = active.length === 1 ? '1 Spot wurde nicht übernommen' : `${active.length} Spots wurden nicht übernommen`;
  calNotices.innerHTML = `
    <details class="cal-notices__box"${active.length <= 2 ? ' open' : ''}>
      <summary class="cal-notices__summary">${icon('alert', 'cal-notices__icon')}<span>${head}</span><span class="cal-notices__toggle"></span></summary>
      <ul class="cal-notices__list">${active.map(n => `
        <li class="cal-notices__item">
          <div class="cal-notices__title">${escapeHtml(n.title || '')} <span class="cal-notices__plan">(${escapeHtml(noticePlan(n))})</span></div>
          ${noticeLines(n)}
        </li>`).join('')}
      </ul>
    </details>`;
  /* Auf-/Zuklappen ändert die Höhe der Leiste → Collapsed-Raster neu einpassen */
  const box = calNotices.querySelector('details');
  box.addEventListener('toggle', measureChrome);
  box.querySelector('summary').addEventListener('click', e => { e.preventDefault(); toggleNotices(box); });
}

/* Hinweisliste auf-/zuklappen: gleitet wie der Wechsel Collapsed ↔ Expanded (gleiche Dauer und Kurve),
   der Kalender darunter rutscht mit. Ein Klick mitten im Gleiten kehrt von der aktuellen Höhe aus um. */
let noticesAnim = null;
function toggleNotices(box) {
  const list = box.querySelector('.cal-notices__list');
  const closing = box.open && !box.classList.contains('is-closing');
  const wasOpen = box.open;
  const cs = getComputedStyle(list);
  const start = wasOpen
    ? { h: list.getBoundingClientRect().height, m: parseFloat(cs.marginTop) || 0, o: parseFloat(cs.opacity) }
    : { h: 0, m: 0, o: 0 };
  if (noticesAnim) { noticesAnim.cancel(); noticesAnim = null; }
  box.classList.toggle('is-closing', closing);
  if (!closing) box.open = true;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (closing) { box.open = false; box.classList.remove('is-closing'); }
    return;
  }
  const end = closing ? { h: 0, m: 0, o: 0 } : { h: list.offsetHeight, m: parseFloat(getComputedStyle(list).marginTop) || 0, o: 1 };
  const view = getComputedStyle(calendarView);
  list.style.overflow = 'hidden';
  const anim = list.animate([
    { height: `${start.h}px`, marginTop: `${start.m}px`, opacity: start.o },
    { height: `${end.h}px`, marginTop: `${end.m}px`, opacity: end.o },
  ], {
    duration: parseFloat(view.getPropertyValue('--density-dur')) || 560,
    easing: view.getPropertyValue('--ease').trim() || 'ease',
    fill: 'forwards',
  });
  noticesAnim = anim;
  anim.finished.then(() => {
    if (noticesAnim !== anim) return;
    noticesAnim = null;
    if (closing) { box.open = false; box.classList.remove('is-closing'); }
    anim.cancel();
    list.style.overflow = '';
    measureChrome();
  }, () => {});
}

function renderLegend() {
  calLegend.innerHTML = CATEGORIES.map(c =>
    `<span class="cal-legend__item"><span class="cal-legend__dot" style="background:${c.color}"></span>${c.label}</span>`
  ).join('');
}

function renderCalendar() {
  const days = weekDates(calWeekStart);
  const today = new Date();

  /* Belegung je Tag & Slot */
  const activeNotices = NOTICES.filter(n => noticeActive(n, today));
  const grid = days.map((date, di) => {
    const slots = [...Array(CAL_SLOTS)].map((_, s) => ({
      spots: [],
      notices: [],
      closed: !isOpen(date, slotTime(s)),
      quiet: isQuiet(di, slotTime(s), date),
    }));
    if (specialClosed(date)) return slots;   /* Feiertag geschlossen: keine Spots, keine Markierungen */
    SCHEDULES.forEach((o, uid) => occurrences(o, date).forEach(({ time, slot }) =>
      slots[slot].spots.push({ o, uid, time })));
    /* nicht übernommene Spots: nur markieren, nie als Spot zählen */
    activeNotices.forEach(n => occurrences(n, date).forEach(({ time, slot }) =>
      slots[slot].notices.push({ n, time })));

    return slots;
  });

  /* Geschlossene Tage ohne Spots (z. B. Sonntag, geschlossener Sondertag) fallen aus der Ansicht */
  let visible = days.map((_, di) => di).filter(di => hoursOn(days[di]) || specialClosed(days[di]) || grid[di].some(s => s.spots.length || s.notices.length));
  if (!visible.length) visible = days.map((_, di) => di);
  if (!visible.includes(mobileDay)) mobileDay = visible.find(di => di > mobileDay) ?? visible[visible.length - 1];
  calGrid.style.setProperty('--cal-cols', visible.length);

  const first = days[visible[0]];
  const last = days[visible[visible.length - 1]];
  /* ganz schmal (Handy) ohne Jahr – sonst passt die Leiste unten samt Store-Namen nicht */
  const year = window.matchMedia('(max-width: 600px)').matches ? '' : `, ${last.getFullYear()}`;
  calRange.textContent = first.getMonth() === last.getMonth()
    ? `${MONTH_SHORT[first.getMonth()]} ${first.getDate()} – ${last.getDate()}${year}`
    : `${MONTH_SHORT[first.getMonth()]} ${first.getDate()} – ${MONTH_SHORT[last.getMonth()]} ${last.getDate()}${year}`;

  /* Zeilen je Slot: mehrere Opening/Closing-Zeiten im selben Slot passen
     nicht ins Raster und bekommen je eine eigene Zeile – der Slot wird für
     die ganze Woche gestreckt, damit Zeitspalte und alle Tage bündig bleiben */
  const rowsPer = [...Array(CAL_SLOTS)].map((_, s) => Math.max(1, ...grid.map(slots => slots[s].spots.length)));
  const totalRows = rowsPer.reduce((a, b) => a + b, 0);
  calendarView.style.setProperty('--cal-slots', totalRows);

  let html = timeColumn(rowsPer);

  /* Tagesleiste (Handy) */
  const mobile = isMobile();
  calDays.innerHTML = visible.map(di => `
    <button class="cal-days__btn${di === mobileDay ? ' is-active' : ''}" data-day="${di}" type="button">
      <span>${DAYS[di]}</span><span>${days[di].getDate()}</span>
    </button>`).join('');

  /* Tagesspalten */
  playedMark = days.map(d => playedSlots(d, today)).join();
  days.forEach((date, di) => {
    if (!visible.includes(di) || (mobile && di !== mobileDay)) return;
    const slots = grid[di];
    const isToday = sameDay(date, today);
    /* schon Gespieltes (vergangene Tage, heute bis jetzt) wird ausgegraut */
    const played = playedSlots(date, today);
    const pastCls = s => (s < played ? ' is-past' : '');
    const pastDay = played === CAL_SLOTS && !isToday;
    html += `<div class="cal-col${isToday ? ' cal-col--today' : ''}${pastDay ? ' cal-col--past' : ''}" data-day="${di}">
      <div class="cal-col__head">${DAY_NAMES[di].slice(0, 3)}<span class="cal-col__date">${date.getDate()}</span></div>
      <div class="cal-col__body">`;

    /* geschlossener Feiertag: ein Block über den ganzen Tag, gezeichnet wie die Quiet Hour */
    if (specialClosed(date)) {
      html += `<div class="cal-quiet${pastCls(0)}" data-slot="0" data-span="${CAL_SLOTS}" style="height: calc(${totalRows} * var(--slot-h) + ${totalRows - 1} * var(--slot-gap))">Geschlossen</div>`;
      html += '</div></div>';
      return;
    }

    let skip = 0;
    let row = 0;                             /* laufende Zeile – für die Stapelung */
    const emptyRow = (s, closed) =>
      `<div class="cal-slot${closed ? ' cal-slot--closed' : ''}${pastCls(s)}" data-slot="${s}" style="z-index:${totalRows - row++}"><div class="cal-slot__inner"></div></div>`;
    /* freier Slot mit nicht übernommenem Spot: gestrichelte Markierung */
    const noticeRow = (s, { n, time }) =>
      `<div class="cal-slot cal-slot--notice${pastCls(s)}" data-slot="${s}" style="z-index:${totalRows - row++}">
        <div class="cal-slot__inner">
          <div class="cal-slot__title">
            <span class="cal-slot__time">${time}</span>
            <span class="cal-slot__text">${escapeHtml(n.title || '')}</span>
          </div>
        </div>
      </div>`;

    slots.forEach((slot, s) => {
      if (skip > 0) { skip--; return; }

      /* Quiet Hour als Block */
      if (slot.quiet && !slot.spots.length) {
        let n = 1;
        while (slots[s + n] && slots[s + n].quiet && !slots[s + n].spots.length) n++;
        skip = n - 1;
        const rows = rowsPer.slice(s, s + n).reduce((a, b) => a + b, 0);
        row += rows;
        html += `<div class="cal-quiet${pastCls(s)}" data-slot="${s}" data-span="${n}" style="height: calc(${rows} * var(--slot-h) + ${rows - 1} * var(--slot-gap))">Quiet Hour</div>`;
        return;
      }

      /* ein Spot pro Zeile – mehrere (nur Opening/Closing) stehen untereinander */
      const sorted = [...slot.spots].sort((a, b) => minutesOf(a.time) - minutesOf(b.time));
      /* belegter Slot, auf den ein nicht übernommener Spot fallen sollte: gestrichelt umrandet */
      const conflict = slot.notices.length ? ' cal-slot--conflict' : '';
      sorted.forEach(({ o, uid, time }) => {
        /* „Live“ nur an Spielzeiten, die noch kommen – ausgegraute (gespielte) Slots ohne Tag (Julian, 11.11.2026) */
        const live = s >= played && isLive(o, date, time);
        /* gespielte Slots reagieren nicht auf die Maus – kein Aufleuchten, auch nicht über einen kommenden Slot
           desselben Spots (Julian, 17.11.2026: „spots in der vergangenheit sollen auch nicht hoverbar sein“) */
        const hit = s < played ? '' : ' cal-hit';
        html += `<div class="cal-slot cal-slot--spot${hit}${conflict}${pastCls(s)}" data-slot="${s}" data-uid="${uid}" style="${catStyle(o.category)}z-index:${totalRows - row++}">
          <div class="cal-slot__inner">
            <div class="cal-slot__title${live ? ' has-live' : ''}${live && o.locked ? ' has-lock' : ''}">
              <span class="cal-slot__time">${time}</span>
              ${o.locked ? icon('lock', 'cal-slot__lock') : ''}
              <span class="cal-slot__text">${escapeHtml(o.title)}</span>
              ${live ? '<span class="cal-slot__live">Live</span>' : ''}
            </div>
          </div>
        </div>`;
      });
      for (let r = sorted.length; r < rowsPer[s]; r++) {
        html += (r === 0 && slot.notices.length) ? noticeRow(s, slot.notices[0]) : emptyRow(s, slot.closed);
      }
    });

    html += '</div></div>';
  });

  calGrid.innerHTML = html;
  measureChrome();
  litUid = null;
  renderLegend();
  renderNowLine();
}

/* Höhen für den Sticky-Stapel (Kopf, darunter Hinweisleiste, darunter Tageszeile)
   und die Collapsed-Einpassung neu messen – nach jedem Rendern und beim Auf-/Zuklappen der Leiste */
function measureChrome() {
  calendarView.style.setProperty('--cal-head-h', `${document.querySelector('.cal-head').offsetHeight}px`);
  calendarView.style.setProperty('--cal-notices-h', `${calNotices.hidden ? 0 : calNotices.offsetHeight}px`);
  measureFixedHeight();
}

/* Collapsed füllt die Viewport-Höhe: Höhe von allem außer den Slot-Zeilen
   (Kopf, Hinweisleiste, Tagesleiste am Handy, Tageszeile, Innenabstände) –
   Gesamthöhe minus Zeilenbereich; calendar.css verteilt den Rest auf die Zeilen */
function measureFixedHeight() {
  const body = calGrid.querySelector('.cal-col__body');
  if (!body) return;
  /* aufgeklappte Hinweisliste zählt nicht mit: zugeklappt passt alles genau in den Viewport,
     aufgeklappt schiebt die Liste den Kalender nach unten, statt die Zeilen zu quetschen */
  const list = calNotices.hidden ? null : calNotices.querySelector('.cal-notices__box[open] .cal-notices__list');
  const extra = list ? list.offsetHeight + (parseFloat(getComputedStyle(list).marginTop) || 0) : 0;
  const fixed = calendarView.offsetHeight - body.offsetHeight - extra;
  calendarView.style.setProperty('--cal-fixed-h', `${Math.max(0, fixed)}px`);
}

/* ---- Jetzt-Linie in der heutigen Spalte ---- */
function renderNowLine() {
  calGrid.querySelectorAll('.cal-now').forEach(n => n.remove());
  const col = calGrid.querySelector('.cal-col--today');
  if (!col) return;
  const now = new Date();
  const s = (now.getHours() * 60 + now.getMinutes() - CAL_HOUR_START * 60) / SLOT_MIN;
  if (s < 0 || s >= CAL_SLOTS) return;
  const body = col.querySelector('.cal-col__body');
  /* Elemente des aktuellen Slots (gestreckte Slots: mehrere Zeilen, Quiet-Block:
     mehrere Slots) – Position aus dem DOM */
  const covers = el => {
    const a = parseInt(el.dataset.slot, 10), n = parseInt(el.dataset.span, 10) || 1;
    return Math.floor(s) >= a && Math.floor(s) < a + n;
  };
  const els = [...body.querySelectorAll('.cal-slot, .cal-quiet')].filter(covers);
  if (!els.length) return;
  const start = parseInt(els[0].dataset.slot, 10);
  const span = parseInt(els[0].dataset.span, 10) || 1;
  const top = els[0].offsetTop;
  const last = els[els.length - 1];
  const line = document.createElement('div');
  line.className = 'cal-now';
  line.style.top = `${top + (s - start) / span * (last.offsetTop + last.offsetHeight - top)}px`;
  body.appendChild(line);
}

/* jede Minute: Jetzt-Linie nachziehen; hat ein neuer Slot begonnen, graut
   der gerade gespielte aus (nicht mitten im Dichte-Wechsel) */
setInterval(() => {
  const mark = weekDates(calWeekStart).map(d => playedSlots(d)).join();
  if (mark !== playedMark && !calGrid.classList.contains('is-morphing')) renderCalendar();
  else renderNowLine();
}, 60000);

calDays.addEventListener('click', e => {
  const btn = e.target.closest('.cal-days__btn');
  if (!btn) return;
  mobileDay = parseInt(btn.dataset.day, 10);
  renderCalendar();
});

let calResizeTimer = null;
window.addEventListener('resize', () => {
  clearTimeout(calResizeTimer);
  calResizeTimer = setTimeout(renderCalendar, 150);
});

/* ---- Hover: alle Slots desselben Spots leuchten auf ---- */
let litUid = null;

function setLit(uid) {
  if (uid === litUid) return;
  litUid = uid;
  calGrid.querySelectorAll('.cal-hit').forEach(s =>
    s.classList.toggle('is-lit', uid !== null && s.dataset.uid === uid));
}

calGrid.addEventListener('mousemove', e => {
  const hit = e.target.closest('.cal-hit');
  if (hit) { setLit(hit.dataset.uid); return; }
  if (e.target.closest('.cal-slot, .cal-quiet, .cal-col__head')) setLit(null);
});

calGrid.addEventListener('mouseleave', () => setLit(null));

/* ---- Dichte: Collapsed (Farblinien) ↔ Expanded (Slots mit Titel) ----
   FLIP: das Layout springt sofort in den Zielzustand, sichtbar gleitet es
   nur per transform – jede Zeile startet an ihrer alten Position und Höhe.
   Keyframes enthalten nur transform (transform-origin steht fest im CSS),
   damit der Browser sie auf dem Compositor abspielt; Höhen-Transitions über
   ~450 Zeilen hätten jeden Frame ein Layout erzwungen (in Safari ruckelig).
   Das Raster selbst – Fläche und Spaltenlinien – wird per clip-path auf-
   bzw. zugedeckt: ohne Layout, mit exakten runden Ecken. */
let densityAnims = [];
let titleTimer = null;

function morphDensity(value) {
  setLit(null);
  calGrid.querySelectorAll('.cal-now').forEach(n => n.remove());

  const rows = [...calGrid.querySelectorAll('.cal-col__body > .cal-time, .cal-col__body > .cal-slot, .cal-col__body > .cal-quiet')];
  const top0 = calGrid.getBoundingClientRect().top;
  const first = rows.map(el => el.getBoundingClientRect());

  densityAnims.forEach(a => a.cancel());
  densityAnims = [];
  calGrid.style.minHeight = '';
  const gridFirst = calGrid.getBoundingClientRect().height;
  calendarView.dataset.density = value;

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { renderNowLine(); return; }

  const top1 = calGrid.getBoundingClientRect().top;
  const last = rows.map(el => el.getBoundingClientRect());
  const gridLast = calGrid.getBoundingClientRect().height;
  const css = getComputedStyle(calendarView);
  const timing = {
    duration: parseFloat(css.getPropertyValue('--density-dur')) || 560,
    easing: css.getPropertyValue('--ease').trim() || 'ease',
  };

  calGrid.classList.add('is-morphing', 'is-hiding-titles');
  clearTimeout(titleTimer);
  titleTimer = setTimeout(() => calGrid.classList.remove('is-hiding-titles'), timing.duration * 0.6);
  rows.forEach((el, i) => {
    const a = first[i], b = last[i];
    let from;
    if (el.classList.contains('cal-time') || el.classList.contains('cal-quiet')) {
      /* reine Text-Zeilen (Uhrzeit, „Quiet Hour“) nur verschieben (mittig), nie stauchen */
      const dy = (a.top - top0 + a.height / 2) - (b.top - top1 + b.height / 2);
      if (Math.abs(dy) < 0.5) return;
      from = `translateY(${dy}px)`;
    } else {
      const dy = (a.top - top0) - (b.top - top1);
      const sy = b.height ? a.height / b.height : 1;
      from = `translateY(${dy}px) scaleY(${sy})`;
    }
    densityAnims.push(el.animate([{ transform: from }, { transform: 'none' }], timing));
  });

  /* Raster für die Dauer mindestens so hoch wie das größere der beiden
     Zustände halten (beim Zuklappen) und den Überstand unten wegclippen */
  const gridMax = Math.max(gridFirst, gridLast);
  const radius = getComputedStyle(calGrid).borderTopLeftRadius;
  const clip = h => `inset(0px 0px ${gridMax - h}px 0px round ${radius})`;
  calGrid.style.minHeight = `${gridMax}px`;
  const gridAnim = calGrid.animate([{ clipPath: clip(gridFirst) }, { clipPath: clip(gridLast) }], timing);
  densityAnims.push(gridAnim);

  gridAnim.finished.then(() => {
    calGrid.style.minHeight = '';
    calGrid.classList.remove('is-morphing');
    renderNowLine();
  }, () => {});                                   /* abgebrochen: der nächste Wechsel übernimmt */
}

/* Ansicht merken (Julian, 09.11.2026: „mach dass sich der calendar on reload merkt ob expanded oder collapsed war“):
   nur im Browser des Besuchers; ist der Speicher gesperrt (z. B. im iframe), startet der Kalender wie bisher zugeklappt */
const DENSITY_KEY = 'cal-density';
function savedDensity() {
  try { return localStorage.getItem(DENSITY_KEY) === 'expanded' ? 'expanded' : 'collapsed'; } catch { return 'collapsed'; }
}
function saveDensity(value) {
  try { localStorage.setItem(DENSITY_KEY, value); } catch { /* gesperrt – dann eben nicht gemerkt */ }
}

const densityToggle = document.getElementById('cal-density');
function setDensityToggle(expanded) {
  densityToggle.setAttribute('aria-checked', String(expanded));
  densityToggle.dataset.tip = expanded ? 'Collapse' : 'Expand';
}
densityToggle.addEventListener('click', () => {
  const expanded = densityToggle.getAttribute('aria-checked') !== 'true';
  setDensityToggle(expanded);
  saveDensity(expanded ? 'expanded' : 'collapsed');
  morphDensity(expanded ? 'expanded' : 'collapsed');
});
/* beim Laden ohne Animation in die gemerkte Ansicht – vor dem ersten Zeichnen des Rasters */
if (savedDensity() === 'expanded') {
  setDensityToggle(true);
  calendarView.dataset.density = 'expanded';
}

/* ---- Wochennavigation ---- */
const calPrev = document.getElementById('cal-prev');
const calNext = document.getElementById('cal-next');
calPrev.addEventListener('click', () => { calWeekStart.setDate(calWeekStart.getDate() - 7); renderCalendar(); });
calNext.addEventListener('click', () => { calWeekStart.setDate(calWeekStart.getDate() + 7); renderCalendar(); });
document.getElementById('cal-today').addEventListener('click', () => { calWeekStart = startWeek(); mobileDay = startDay(); renderCalendar(); });

document.addEventListener('keydown', e => {
  if (e.key === 'ArrowLeft') calPrev.click();
  if (e.key === 'ArrowRight') calNext.click();
});

/* ---- Dropdown – 1:1 aus dem SpotTool (service-portal-dummy, buildDropdown in js/app.js), ohne Farbpunkt und Platzhalter;
   im Kalender nur die Store-Auswahl des Master Viewers. options: [{ value, label }] ---- */
function closeMenus() {
  document.querySelectorAll('.dropdown.is-open').forEach(dd => {
    dd.classList.remove('is-open');
    dd.querySelector('.dropdown__toggle').setAttribute('aria-expanded', 'false');
    dd.querySelector('.dropdown__menu').hidden = true;
  });
}
document.addEventListener('click', e => { if (!e.target.closest('.dropdown')) closeMenus(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenus(); });
window.addEventListener('blur', closeMenus);   /* Klick außerhalb des iframes */

function buildDropdown(root, { options, value = null, onChange = null, tall = false }) {
  root.innerHTML = `
    <button class="dropdown__toggle" type="button" aria-haspopup="listbox" aria-expanded="false">
      <span class="dropdown__value"><span></span></span>
      <span class="dropdown__chevron"></span>
    </button>
    <div class="dropdown__menu${tall ? ' dropdown__menu--tall' : ''}" role="listbox" hidden></div>
  `;
  const toggle  = root.querySelector('.dropdown__toggle');
  const valueEl = root.querySelector('.dropdown__value span');
  const menu    = root.querySelector('.dropdown__menu');
  let current = value;

  const render = () => {
    const opt = options.find(o => o.value === current);
    valueEl.textContent = opt ? opt.label : '';
    menu.querySelectorAll('.dropdown__option').forEach(o => {
      const selected = o.dataset.value === String(current);
      o.classList.toggle('is-selected', selected);
      o.setAttribute('aria-selected', String(selected));
    });
  };

  const close = () => { root.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); menu.hidden = true; };

  options.forEach(o => {
    const el = document.createElement('button');
    el.className = 'dropdown__option';
    el.type = 'button';
    el.setAttribute('role', 'option');
    el.dataset.value = o.value;
    el.innerHTML = '<span></span>';
    el.querySelector('span').textContent = o.label;
    el.addEventListener('click', e => {
      e.stopPropagation();
      const changed = current !== o.value;
      current = o.value;
      render();
      close();
      if (changed && onChange) onChange(current);
    });
    menu.appendChild(el);
  });

  /* Tastatur: Pfeile bewegen, Enter wählt, Escape schließt. Gescrollt wird nur das Menü selbst –
     scrollIntoView würde im iframe auch die Seite darum verschieben */
  const setFocus = el => {
    menu.querySelectorAll('.is-focus').forEach(o => o.classList.remove('is-focus'));
    if (!el) return;
    el.classList.add('is-focus');
    if (el.offsetTop < menu.scrollTop) menu.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > menu.scrollTop + menu.clientHeight) menu.scrollTop = el.offsetTop + el.offsetHeight - menu.clientHeight;
  };

  const open = () => {
    closeMenus();
    root.classList.add('is-open');
    toggle.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    const sel = menu.querySelector('.is-selected');
    if (sel) {
      menu.scrollTop = sel.offsetTop - menu.clientHeight / 2 + sel.clientHeight / 2;
      setFocus(sel);
    }
  };

  toggle.addEventListener('click', e => {
    e.stopPropagation();
    if (menu.hidden) open(); else close();
  });

  root.addEventListener('keydown', e => {
    const items = [...menu.querySelectorAll('.dropdown__option')];
    const idx = items.findIndex(o => o.classList.contains('is-focus'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (menu.hidden) { open(); return; }
      const next = e.key === 'ArrowDown' ? Math.min(items.length - 1, idx + 1) : Math.max(0, idx - 1);
      setFocus(items[next]);
    } else if (e.key === 'Enter' && !menu.hidden) {
      e.preventDefault();
      (items[idx] || items[0])?.click();
      toggle.focus();
    } else if (e.key === 'Escape' && !menu.hidden) {
      e.stopPropagation();
      close();
      toggle.focus();
    }
  });

  render();
  return { set(v) { current = v; render(); } };
}

/* ---- Master Viewer: Store-Auswahl vor der Woche (nur ?store=all-ikea) ---- */
const pickerEl = document.getElementById('cal-picker');
const picker = MASTER ? buildDropdown(pickerEl, {
  options: MASTER,
  value: currentSlug,
  tall: true,
  onChange: slug => { currentSlug = slug; loadStore(); },
}) : null;
if (MASTER) pickerEl.hidden = false;

/* ---- Datensatz laden ---- */
/* „live“-Haken beim Nachschauen höchstens alle 5 Minuten neu holen (beim Öffnen und bei jedem Storewechsel immer): jede
   Abfrage von /live/<slug> kann einen KV-Listen-Vorgang kosten, und die sind im Gratis-Tarif knapp (worker/todo.js) */
const LIVE_REFRESH_MS = 5 * 60000;
let liveFor = '';
let liveAt = 0;
let shownSlug = '';   /* Store, dessen Daten gerade zu sehen sind */

async function loadStore(refresh = false) {
  const slug = currentSlug;
  if (refresh && calGrid.classList.contains('is-morphing')) return;   /* nicht mitten im Dichte-Wechsel – nächste Runde */
  try {
    if (!slug) throw new Error('no store');
    const needLive = !refresh || liveFor !== slug || Date.now() - liveAt >= LIVE_REFRESH_MS;
    const [res, fresh] = await Promise.all([
      fetch(`${DATA_BASE}data/${encodeURIComponent(slug)}.json`, { cache: 'no-store' }),
      needLive ? loadLive(slug) : null,
    ]);
    if (slug !== currentSlug) return;   /* inzwischen anderer Store gewählt – dessen Laden zeichnet */
    if (!res.ok) throw new Error(res.status);
    const text = await res.text();
    if (slug !== currentSlug) return;
    /* Haken-Liste nicht geholt oder nicht erreichbar: die bisherigen Tags bleiben, ein anderer Store startet ohne */
    const live = fresh ?? (liveFor === slug ? LIVE_ITEMS : []);
    if (fresh) { liveFor = slug; liveAt = Date.now(); }
    const sig = `${text}\n${JSON.stringify(live)}`;
    if (refresh && sig === DATA_SIG) return;   /* nichts Neues – nicht neu zeichnen */
    DATA_SIG = sig;
    const data = JSON.parse(text);
    LIVE_ITEMS = live;

    STORE_HOURS = data.storeHours || [null, null, null, null, null, null, null];
    SPECIAL_HOURS = Array.isArray(data.specialHours) ? data.specialHours : [];
    RESERVED_TIMES = Array.isArray(data.reservedTimes) ? data.reservedTimes : [];
    QUIET_HOURS = data.quietHours || [];
    SCHEDULES   = data.schedules  || [];
    NOTICES     = NOTICE_STORES.includes(slug) && Array.isArray(data.notices) ? data.notices : [];
    if (MASTER) {
      /* Master Viewer: Überschrift ohne Store – den zeigt die Auswahl daneben */
      calStore.textContent = 'Announcement Calendar';
      document.title = `${data.storeName || 'All IKEA'} – Announcement Calendar`;
      saveMasterStore(slug);
    } else if (data.title) {
      /* title (optional) ersetzt den Namen, z. B. „Demo Calendar“ */
      calStore.textContent = data.title;
      document.title = data.title;
    } else if (data.storeName) {
      /* Portal: welcher Kalender das ist, steht vorne in der Wochen-Leiste – keine Überschrift */
      calStore.textContent = data.storeName;
      document.title = `${data.storeName} – Announcement Calendar`;
    }
    shownSlug = slug;
    renderNotices();
    renderCalendar();
  } catch {
    if (refresh || slug !== currentSlug) return;   /* beim Nachschauen still – der angezeigte Stand bleibt stehen */
    /* Storewechsel im Master Viewer fehlgeschlagen: Auswahl zurück auf den angezeigten Store – nie dessen Daten unter fremdem Namen */
    if (MASTER && shownSlug) { currentSlug = shownSlug; picker.set(shownSlug); return; }
    document.querySelector('.calendar-view').hidden = true;
    const err = document.createElement('p');
    err.className = 'embed-error';
    err.innerHTML = `${icon('alert')} Calendar could not be loaded – unknown store.`;
    document.querySelector('.embed-main').appendChild(err);
  }
}

renderLegend();
loadStore();
/* Nachschauen, ob sich etwas geändert hat – dann neu zeichnen, Woche, Tag und Ansicht bleiben stehen: im Master Viewer
   („wo sich auch ganz gleich alles updatet“) und in der archivierten lokalen Übersicht (?quelle=online). Nur solange die Seite
   sichtbar ist, beim Zurückkommen sofort. Die Store-Kalender selbst laden weiter nur beim Öffnen. */
if (DATA_ONLINE || MASTER) {
  setInterval(() => { if (!document.hidden) loadStore(true); }, DATA_REFRESH_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadStore(true); });
}

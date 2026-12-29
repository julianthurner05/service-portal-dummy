/* ================================================================
   PLAN – die eine Quelle für den Durchsagenplan
   - Kategorien, Store-Regeln (Öffnungszeiten, Quiet Hours), Slot-Raster
   - Schedules: die Liste „Scheduling Spots“ im Calendar – je ein Name, eine
     Kategorie und höchstens ein Spot – jeder Spot ist eine Karte der
     Creation History im SpotTool (die des Basisplans genauso wie die im
     Calendar in eine Kategorie gezogenen); das SpotTool zeigt nur an, ob ein Spot in der Liste steht
     (Ready) oder läuft (Scheduled)
   - Wochen im Calendar: jede Woche wird beim ersten Öffnen aus den Serien
     befüllt (Basisplan + im Calendar angelegte), danach lebt jeder Slot
     für sich; ein verschobener oder gelöschter Slot einer Serie ist eine
     Ausnahme der Serie in dieser Woche. Serien lassen sich nachträglich
     bearbeiten – ab heute, Gespieltes bleibt, wie es gespielt hat
   - Kontingent: ein Spot zählt, sobald er im Monat einmal gespielt hat
   - Feiertage / Sonderöffnungszeiten, Ersetzen belegter Slots
   - der ganze Plan bleibt im Browser gespeichert (?reset setzt zurück)
   - fixe Slots (Opening/Closing) vergibt sounddna – sie kommen jede Woche
     aus dem Basisplan und sind nicht verschieb- oder löschbar
   SpotTool, Calendar und Home lesen und schreiben nur hierüber.
   ================================================================ */

/* ---- Tage & Monate ---- */
const DAYS        = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const DAY_NAMES   = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---- Kategorien = Farben der Slots ---- */
const CATEGORIES = [
  { value: 'closing',    label: 'Opening/Closing', color: 'var(--cat-closing)' },
  { value: 'standard',   label: 'Standard',        color: 'var(--cat-standard)' },
  { value: 'commercial', label: 'Commercial',      color: 'var(--cat-commercial)' },
  { value: 'marketing',  label: 'Marketing',       color: 'var(--cat-marketing)' },
  { value: 'special',    label: 'Special',         color: 'var(--cat-special)' },
];
const catOf    = id => CATEGORIES.find(c => c.value === id) || {};
const catColor = id => catOf(id).color || 'transparent';

/* Kategorie-Variablen als Style-String (Commercial/Gelb und Marketing/Türkis
   bekommen mehr Farbanteil) */
function catStyle(id) {
  const v = { '--cat': catColor(id) };
  if (id === 'commercial') { v['--cat-tint'] = 'var(--cat-tint-commercial)'; v['--cat-tint-strong'] = 'var(--cat-tint-commercial-strong)'; }
  if (id === 'marketing') { v['--cat-tint'] = 'var(--cat-tint-marketing)'; v['--cat-tint-strong'] = 'var(--cat-tint-marketing-strong)'; }
  return Object.entries(v).map(([k, val]) => `${k}:${val};`).join('');
}

/* ---- Stores – Öffnungszeiten, Stille Stunde, Team; jeder Store hat seinen
   eigenen Plan. Wer alle Stores sieht (Account → Access), schaltet im
   Calendar zwischen ihnen um. shift: der Basisplan läuft dort um so viele
   Minuten versetzt; team: [Name, Rolle]. Index 0 = Montag ---- */
const weekHours = (wd, fr, sa) => [wd, wd, wd, wd, fr, sa, null];
const STORES = [
  { id: 'voesendorf',  name: 'IKEA Vösendorf',        hours: weekHours(['09:00', '20:00'], ['09:00', '21:00'], ['09:00', '18:00']), quiet: [{ day: 2, from: '16:00', to: '18:00' }], shift: 0,   team: [['Lisa Berger', 'editor'], ['Markus Hofer', 'editor'], ['Julian Thurner', 'editor']] },
  { id: 'wien-nord',   name: 'IKEA Wien Nord',        hours: weekHours(['10:00', '20:00'], ['10:00', '20:00'], ['09:00', '18:00']), quiet: [{ day: 1, from: '15:00', to: '17:00' }], shift: 30,  team: [['Sarah Gruber', 'editor'], ['Tobias Wagner', 'editor']] },
  { id: 'westbahnhof', name: 'IKEA Wien Westbahnhof', hours: weekHours(['09:00', '21:00'], ['09:00', '21:00'], ['09:00', '20:00']), quiet: [{ day: 3, from: '14:00', to: '16:00' }], shift: 15,  team: [['Elena Novak', 'editor'], ['David Pichler', 'editor']] },
  { id: 'graz',        name: 'IKEA Graz',             hours: weekHours(['09:30', '19:30'], ['09:30', '20:00'], ['09:00', '18:00']), quiet: [{ day: 2, from: '17:00', to: '19:00' }], shift: -15, team: [['Katharina Mayer', 'editor'], ['Florian Steiner', 'editor']] },
  { id: 'haid',        name: 'IKEA Haid',             hours: weekHours(['10:00', '20:00'], ['10:00', '20:00'], ['09:00', '18:00']), quiet: [{ day: 0, from: '16:00', to: '18:00' }], shift: 45,  team: [['Johanna Leitner', 'editor'], ['Stefan Huber', 'editor']] },
  { id: 'salzburg',    name: 'IKEA Salzburg',         hours: weekHours(['09:30', '19:00'], ['09:30', '20:00'], ['09:00', '18:00']), quiet: [{ day: 3, from: '16:00', to: '18:00' }], shift: 15,  team: [['Anna Fuchs', 'editor'], ['Lukas Eder', 'editor']] },
  { id: 'innsbruck',   name: 'IKEA Innsbruck',        hours: weekHours(['10:00', '19:00'], ['10:00', '19:00'], ['09:00', '18:00']), quiet: [{ day: 1, from: '16:00', to: '18:00' }], shift: 30,  team: [['Marie Hofmann', 'editor'], ['Jakob Brunner', 'editor']] },
  { id: 'klagenfurt',  name: 'IKEA Klagenfurt',       hours: weekHours(['09:00', '19:00'], ['09:00', '19:00'], ['09:00', '18:00']), quiet: [{ day: 4, from: '15:00', to: '17:00' }], shift: 0,   team: [['Laura Wieser', 'editor'], ['Simon Moser', 'editor']] },
];
const HOME_STORE = STORES[0];          /* der eigene Store des eingeloggten Users */
const CURRENT_USER = 'Julian Thurner';
const MASTER_USER = 'Claudia Brandl';  /* Master Editor – plant zentrale Kampagnen */

/* ---- Rollen – wer was im Calendar darf
   viewer         eigener Store, nur ansehen und anhören
   editor         eigener Store, alles
   master-viewer  alle Stores, nur ansehen und anhören
   master         alle Stores, alles – dazu Kampagnen in alle Stores auf einmal ---- */
const ROLES = [
  { value: 'viewer',        label: 'Viewer' },
  { value: 'editor',        label: 'Editor' },
  { value: 'master-viewer', label: 'Master Viewer' },
  { value: 'master',        label: 'Master Editor' },
];
let currentRole = 'editor';           /* aus dem Speicher – siehe unten */

const canEdit        = () => currentRole === 'editor' || currentRole === 'master';
const isMaster       = () => currentRole === 'master';
const seesAllStores  = () => currentRole === 'master' || currentRole === 'master-viewer';

/* einen Spot neu einplanen */
const canPlaceSpot = spot => canEdit() && !!spot;

/* Serie oder einzelnen Slot ändern – wer bearbeiten darf, darf alles */
const canEditEntry = entry => canEdit() && !!entry;
const canEditItem  = item => canEdit() && !!item;

const seriesOf = item => (item.seriesId && userSeries.find(x => x.id === item.seriesId)) || null;

/* Regeln des gerade gewählten Stores */
const STORE_HOURS = [];
const QUIET_HOURS = [];
let currentStore = HOME_STORE;

function applyStore(store) {
  currentStore = store;
  STORE_HOURS.splice(0, STORE_HOURS.length, ...store.hours);
  QUIET_HOURS.splice(0, QUIET_HOURS.length, ...store.quiet);
  closedEdits = {};                   /* kommen mit dem Plan des Stores (restorePlan) */
}

/* "9" bzw. "9:30" */
const hourLabel = t => (t.endsWith(':00') ? String(parseInt(t, 10)) : t.replace(/^0/, ''));

/* "Wednesday 16–18" bzw. "Mo–Th 9–20 · Fr 9–21 · Sa 9–18" */
const quietHoursLabel = () =>
  QUIET_HOURS.map(q => `${DAY_NAMES[q.day]} ${hourLabel(q.from)}–${hourLabel(q.to)}`).join(', ');

function storeHoursLabel() {
  const parts = [];
  STORE_HOURS.forEach((h, i) => {
    if (!h) return;
    const last = parts[parts.length - 1];
    if (last && last.h[0] === h[0] && last.h[1] === h[1] && last.to === i - 1) { last.to = i; return; }
    parts.push({ from: i, to: i, h });
  });
  return parts.map(p => `${DAYS[p.from]}${p.to > p.from ? `–${DAYS[p.to]}` : ''} ${hourLabel(p.h[0])}–${hourLabel(p.h[1])}`).join(' · ');
}

/* Feiertage und Sonderöffnungszeiten (Beispiel Österreich) – hours null = geschlossen */
const SPECIAL_DAYS = [
  { date: '26.10.2026', name: 'National Day',           hours: null },
  { date: '08.12.2026', name: 'Immaculate Conception',  hours: ['10:00', '18:00'] },
  { date: '24.12.2026', name: 'Christmas Eve',          hours: ['09:00', '14:00'] },
  { date: '25.12.2026', name: 'Christmas Day',          hours: null },
  { date: '26.12.2026', name: 'St. Stephen’s Day',      hours: null },
  { date: '31.12.2026', name: 'New Year’s Eve',         hours: ['09:00', '16:00'] },
  { date: '01.01.2027', name: 'New Year’s Day',         hours: null },
  { date: '06.01.2027', name: 'Epiphany',               hours: null },
  { date: '29.03.2027', name: 'Easter Monday',          hours: null },
  { date: '01.05.2027', name: 'Labour Day',             hours: null },
  { date: '06.05.2027', name: 'Ascension Day',          hours: null },
  { date: '17.05.2027', name: 'Whit Monday',            hours: null },
  { date: '27.05.2027', name: 'Corpus Christi',         hours: null },
];
const specialDay = date => SPECIAL_DAYS.find(s => s.date === fmtDate(date)) || null;

/* ---- Geschlossene Tage je Store – im Calendar unter „Closed days“
   einzustellen, von Editor und Master Editor.
   Ausgangspunkt sind die Feiertage ohne Öffnungszeit; was jemand davon
   abweichend einstellt, steht im Plan des Stores: 'dd.mm.yyyy' → true
   (zu) / false (doch offen). Gehört zum Entwurf wie jede Änderung im
   Calendar – gilt mit „Save“, zurück geht es mit ⌘Z oder „Discard“ ---- */
const closedKey = id => `sounddna-plan-closed:${id}`;   /* früher eigener Eintrag – reviveSnapshot übernimmt ihn */
let closedEdits = {};
const canSetClosedDays = canEdit;
const defaultClosed = date => { const sp = specialDay(date); return !!sp && !sp.hours; };

/* Öffnungszeit an einem bestimmten Tag – geschlossene Tage und Feiertage
   gehen vor; ein doch geöffneter Feiertag hat die Zeiten des Wochentags */
function hoursOn(date) {
  const sp = specialDay(date);
  const edit = closedEdits[fmtDate(date)];
  if (edit === true) return null;
  if (edit === false) return (sp && sp.hours) || STORE_HOURS[dayIdx(date)];
  return sp ? sp.hours : STORE_HOURS[dayIdx(date)];
}

/* die geschlossenen Tage ab heute, ohne Sonntage (die sind immer zu) */
function upcomingClosedDays(from = new Date()) {
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const keys = new Set([...SPECIAL_DAYS.map(s => s.date), ...Object.keys(closedEdits)]);
  return [...keys].map(parseDate).filter(d => d >= start && dayIdx(d) < 6 && !isOpen(d)).sort((a, b) => a - b);
}

/* Wie im calendar-iframe: an jedem offenen Tag durchgehend Slots von 09:00
   bis 21:00 – die Öffnungszeit schränkt nichts ein, wann Spots laufen, legt
   der Store selbst fest. Zu sind nur geschlossene Tage (Sonntag, Feiertag);
   auch eine verkürzte Sonderöffnungszeit (Heiligabend) sperrt nichts. */
function isOpen(date) {
  return !!hoursOn(date);
}

function isQuiet(dayI, time) {
  return QUIET_HOURS.some(q => q.day === dayI && minutesOf(time) >= minutesOf(q.from) && minutesOf(time) < minutesOf(q.to));
}

/* ---- Slot-Raster ---- */
const CAL_HOUR_START = 9;                          /* Öffnung – davor läuft nichts */
const CAL_HOUR_END   = 21;                         /* exklusiv: letzte Zeile 20:45 */
const CAL_SLOTS      = (CAL_HOUR_END - CAL_HOUR_START) * 60 / SLOT_MIN;
const SLOTS_PER_HOUR = 60 / SLOT_MIN;
const CAL_DAYS       = 6;                          /* Mo–Sa: Sonntag ist geschlossen und wird nicht gezeigt */
document.documentElement.style.setProperty('--cal-slots', CAL_SLOTS);
document.documentElement.style.setProperty('--cal-days', CAL_DAYS);

const slotIndex = t => Math.floor((minutesOf(t) - CAL_HOUR_START * 60) / SLOT_MIN);
const slotTime  = s => hhmm(CAL_HOUR_START * 60 + s * SLOT_MIN);
const sameDay   = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const weekDates = monday => [...Array(7)].map((_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; });
const calWeekDays = monday => weekDates(monday).slice(0, CAL_DAYS);

/* Quiet Hour: dort spielt nie etwas, auch nichts von Hand */
const cellQuiet = (date, slot) => isQuiet(dayIdx(date), slotTime(slot));
/* gesperrt: Quiet Hour oder ein geschlossener Tag – der hat keine Slots (im
   Calendar steht dort nur „Closed“), nichts kommt hinein, auch nicht von Hand */
const cellBlocked = (date, slot) => !isOpen(date) || cellQuiet(date, slot);

/* ---------------------------------------------------------------
   Änderungen melden – Calendar, Home und SpotTool hören mit
   --------------------------------------------------------------- */
const planListeners = new Set();
const onPlanChange  = fn => planListeners.add(fn);
let planMuted = false;                /* beim Aufsetzen eines Plans still */
let dirtyMemo = null;                 /* „ungespeichert?“ – nach jeder Änderung neu bestimmt */
let restoreQueued = false;
const emitPlanChange = kind => {
  dirtyMemo = null;
  if (planMuted) return;
  /* ist durch die Änderung eine Zelle frei geworden, in der ein ersetzter
     Slot stand, kommt er zurück – erst wenn die Änderung ganz durch ist
     (restoreReplaced) */
  if (kind === 'spots' || kind === 'week') syncSavedList();
  if (kind === 'week' && !restoreQueued) {
    restoreQueued = true;
    queueMicrotask(() => { restoreQueued = false; if (restoreReplaced()) emitPlanChange('week'); });
  }
  planListeners.forEach(fn => fn(kind));
};

/* ---------------------------------------------------------------
   Schedules – die Einträge der Liste „Scheduling Spots“
   Spot und Schedule sind zwei Dinge: der Spot ist die Aufnahme (eine Karte
   der Creation History im SpotTool), die Schedule nur das, worauf
   er in die Stores fährt – Name, Kategorie, Serien und Slots im Calendar.
   In einer Schedule steckt immer höchstens ein Spot; „Change audio“ tauscht
   ihn aus, „Remove audio“ nimmt ihn heraus – die Schedule bleibt dann leer
   stehen. Das ✕ an einer Schedule der Liste löscht sie selbst (removeSchedule).
   Ein Spot, der so herausfällt, bleibt im SpotTool und lässt sich aus der
   Creation History im Calendar wieder in die Liste ziehen.
   Gespielte Slots zeigen immer den Stand von damals (hist, entryAt).
   --------------------------------------------------------------- */
let spotUid = 0;
const spots = [];                     /* { id, title (der Spot, mit dem sie angelegt wurde), name (umbenannt, sonst title),
                                          category, duration, source: 'plan' | 'spottool',
                                          ready (steht in der Liste), retired (Spot im SpotTool gelöscht),
                                          audio (null = der Spot title, { title } = ein anderer Spot, { title: null } = leer),
                                          hist: [{ until, name, audio, category }] – frühere Stände, jeweils gültig bis until (ms) } */

const findSpot = title => spots.find(s => s.title === title) || null;
const spotById = id => spots.find(s => s.id === id) || null;

/* Name der Schedule und der Spot darin (null = leer) */
const entryName = s => s.name || s.title;
const entrySpot = s => (s.audio ? s.audio.title : s.title);

/* hat die Schedule Serien oder Slots im Calendar? */
const entryPlaced = s => userSeries.some(r => r.spotId === s.id) || [...weeks.values()].some(items => items.some(i => i.spotId === s.id));

/* läuft noch bzw. kommt noch – eingeplant und nicht abgelaufen */
const entryLive = s => !s.retired && entryPlaced(s) && !isSpotExpired(s);

/* Beginn des zuletzt angelaufenen Slots (ms) – bis dahin hat alles gespielt */
function playedEdge(now = new Date()) {
  const n = playedSlots(now, now);
  return +dayStart(now) + (n ? (CAL_HOUR_START * 60 + (n - 1) * SLOT_MIN) * 6e4 : 0);
}

/* Was gespielt hat, bleibt so: vor jeder Änderung an Name, Spot oder
   Kategorie merkt sich die Schedule den bisherigen Stand und bis wann er
   galt. Hat seit dem letzten gemerkten Stand kein Slot begonnen, hat der
   Zwischenstand nie gespielt – dann nichts dazu. hist wird nie verändert,
   nur ersetzt (die Stände im Verlauf teilen sich das Array). */
function noteHist(s) {
  const now = new Date();
  const last = s.hist && s.hist[s.hist.length - 1];
  if (last && last.until > playedEdge(now)) return;
  s.hist = [...(s.hist || []), { until: +now, name: s.name, audio: s.audio, category: s.category }];
}

/* Stand einer Schedule zu einem Slot – für schon gespielte der von damals */
function entryAt(s, date, slot) {
  const t = +dayStart(date) + (CAL_HOUR_START * 60 + slot * SLOT_MIN) * 6e4;
  const h = (s.hist || []).find(x => t < x.until) || s;
  return { name: h.name || s.title, spot: h.audio ? h.audio.title : s.title, category: h.category };
}

function addSpot({ title, category = 'standard', duration = 9, source = 'plan', ready = true }) {
  let s = findSpot(title);
  if (s) {
    if (s.retired) { s.retired = false; emitPlanChange('spots'); }
    return s;
  }
  s = { id: ++spotUid, title, category, duration, source, ready, retired: false, audio: null };
  spots.push(s);
  emitPlanChange('spots');
  return s;
}

/* Creation History im Calendar: ein Spot aus dem SpotTool kommt als neue
   Schedule in die Liste – in die Kategorie-Gruppe, in die er gezogen wurde.
   Steckt er schon in einer Schedule der Liste, kommt keine zweite dazu. */
const spotListed = title => spots.some(s => !s.retired && s.ready && entrySpot(s) === title);

function addToList({ title, duration }, category) {
  if (!category || spotListed(title)) return null;
  const s = { id: ++spotUid, title, category, duration, source: 'spottool', ready: true, retired: false, audio: null };
  spots.push(s);
  emitPlanChange('spots');
  return s;
}

/* Tag im SpotTool: 'scheduled' – steckt in einer Schedule, die im Calendar
   läuft oder noch kommt; 'ready' – steht nur in der Liste; sonst null */
function spotStatus(title) {
  const mine = spots.filter(s => !s.retired && s.ready && entrySpot(s) === title);
  if (mine.some(entryLive)) return 'scheduled';
  return mine.length ? 'ready' : null;
}

function moveSpotToEnd(s) {
  spots.splice(spots.indexOf(s), 1);
  spots.push(s);
}

/* Kategorie ändern (Ziehen in eine andere Gruppe der Liste) – der Spot steht
   danach unten in seiner neuen Gruppe; Farbe ändert sich überall mit */
function setSpotCategory(spotId, category) {
  const s = spotById(spotId);
  if (!s || s.category === category) return false;
  noteHist(s);
  s.category = category;
  moveSpotToEnd(s);
  emitPlanChange('spots');
  return true;
}

const paletteSpots = () => spots.filter(s => s.ready && !s.retired);

/* Spot im SpotTool gelöscht: jede Schedule, in der er steckt, wird leer –
   eingeplante bleiben mit ihren Slots stehen, noch nicht eingeplante
   verschwinden aus der Liste. Das braucht kein „Save“: der gespeicherte Stand
   bekommt dieselbe Änderung. Liefert die Zahl der leeren Schedules. */
function emptySchedules(list, title, placed) {
  let n = 0;
  list.forEach(s => {
    if (s.retired || entrySpot(s) !== title) return;
    if (placed(s)) { noteHist(s); s.audio = { title: null }; n++; }
    else { s.retired = true; s.ready = false; }
  });
  return n;
}

function retireSpot(title) {
  const n = emptySchedules(spots, title, entryPlaced);
  if (savedSnap) {
    const inSaved = s => savedSnap.series.some(r => r.spotId === s.id) || savedSnap.weeks.some(([, items]) => items.some(i => i.spotId === s.id));
    emptySchedules(savedSnap.spots, title, inSaved);
    writeLocal(savedKey(currentStore.id), savedSnap);
    dirtyMemo = null;
  }
  emitPlanChange('spots');
  emitPlanChange('week');
  return n;
}

/* Spot in der Schedule tauschen (Change audio) bzw. herausnehmen: Slots,
   Serien, Name und Kategorie bleiben, nur der Spot darin wechselt.
   null = wieder der Spot, mit dem sie angelegt wurde, { title: null } = leer */
function setSpotAudio(spotId, audio) {
  const s = spotById(spotId);
  if (!s) return;
  noteHist(s);
  s.audio = audio;
  emitPlanChange('spots');
  emitPlanChange('week');
}

/* Schedule umbenennen – leer oder wie der Spot: wieder der ursprüngliche Name */
function renameEntry(spotId, name) {
  const s = spotById(spotId);
  if (!s) return;
  const v = name.trim();
  noteHist(s);
  if (!v || v === s.title) delete s.name; else s.name = v;
  emitPlanChange('spots');
}

/* Schedule aus der Liste löschen (✕ in der Liste): was von ihr noch kommt,
   fällt weg – überall ab dem nächsten Slot, wie „All from here on“;
   Gespieltes bleibt, wie es gespielt hat. Ihr Spot bleibt in der Creation
   History und lässt sich wieder in die Liste ziehen (als neue Schedule).
   Ein Entwurf wie jede Änderung im Calendar. */
function removeSchedule(spotId) {
  const s = spotById(spotId);
  if (!s) return;
  const now = new Date();
  removeSpotSlots(spotId, 'from', mondayOf(now), dayIdx(now), playedSlots(now, now));
  s.ready = false;
  emitPlanChange('spots');
}

/* ---------------------------------------------------------------
   Basisplan – IKEA Vösendorf, Durchsagenplan aus der Excel-Vorlage
   (Woche 21.–26.09.2026), läuft ab 31.08.2026 jede Woche weiter; die
   anderen Stores bekommen ihn um ihren shift versetzt.
   Ein Spot pro Slot. Serien laufen durch die Stille Stunde hindurch – dort
   spielt nur nichts (cellBlocked). Zeitlich begrenzte Aktionen stehen vorne
   und haben damit in ihrem Zeitraum Vorrang vor den Dauerbrennern.
   --------------------------------------------------------------- */
const PLAN_START = '31.08.2026';
const MO_FR = ['Mo', 'Tu', 'We', 'Th', 'Fr'];
const MO_SA = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const SPOT_LIBRARY = [
  { title: 'Weihnachtsöffnungszeiten Hinweis', category: 'special', duration: 14 },
  { title: 'IKEA Family Punkte Aktion Juli',   category: 'commercial', duration: 13 },
  { title: 'IKEA FOOD Frühstücksangebot',      category: 'commercial', duration: 11 },
  { title: 'IKEA FAMILY Durchsage',            category: 'marketing', duration: 12 },
  { title: 'SCAN & PAY Durchsage',             category: 'standard', duration: 9 },
  { title: 'IKEA Geschenkkarte Durchsage',     category: 'standard', duration: 10 },
  { title: 'Neuer Gesenkter Preis Durchsage',  category: 'commercial', duration: 11 },
  { title: 'ZLS Durchsage',                    category: 'standard', duration: 8 },
  { title: 'SMÅLAND Kipa Durchsage',           category: 'special', duration: 10 },
  { title: 'Stille Stunde Durchsage',          category: 'special', duration: 12 },
  { title: 'Café Bar Schlussdurchsage',        category: 'commercial', duration: 9 },
  { title: '1. Schlussdurchsage',              category: 'closing', duration: 8 },
  { title: '2. Schlussdurchsage',              category: 'closing', duration: 8 },
  { title: '3. Schlussdurchsage',              category: 'closing', duration: 9 },
  { title: '4. Schlussdurchsage',              category: 'closing', duration: 10 },
];

/* Je Spot und Tagen die Uhrzeiten – der Plan macht daraus je Spot eine Serie,
   was an einzelnen Tagen anders läuft, steht als wöchentliche Ausnahme darin.
   master: zentrale Kampagne vom Master Editor.
   19:00 bzw. 17:10 der Vorlage liegen jetzt eine Spur früher – die letzte
   Stunde vor Ladenschluss gehört den Schlussdurchsagen */
const BASE_PLAN = [
  { spot: 'Weihnachtsöffnungszeiten Hinweis', days: MO_SA, times: ['11:00', '17:00'], start: '01.12.2026', end: '23.12.2026', master: true },
  { spot: 'IKEA Family Punkte Aktion Juli',   days: MO_SA, times: ['10:00', '15:00'], start: '01.07.2026', end: '31.07.2026', master: true },
  { spot: 'IKEA FOOD Frühstücksangebot',      days: MO_SA, times: ['09:00', '09:45'] },
  { spot: 'IKEA FAMILY Durchsage',            days: MO_FR, times: ['10:00', '13:00', '16:00', '18:45'] },
  { spot: 'IKEA FAMILY Durchsage',            days: ['Sa'], times: ['10:00', '13:00', '16:00'] },
  { spot: 'SCAN & PAY Durchsage',             days: MO_FR, times: ['10:30', '12:30', '15:30', '17:30'] },
  { spot: 'SCAN & PAY Durchsage',             days: ['Sa'], times: ['11:30', '13:30', '15:30'] },
  { spot: 'IKEA Geschenkkarte Durchsage',     days: MO_SA, times: ['11:00', '14:00'] },
  { spot: 'Neuer Gesenkter Preis Durchsage',  days: MO_FR, times: ['11:30', '14:30', '16:30', '18:30'] },
  { spot: 'Neuer Gesenkter Preis Durchsage',  days: ['Sa'], times: ['12:30', '14:30', '16:30'] },
  { spot: 'ZLS Durchsage',                    days: MO_FR, times: ['12:00', '15:00', '18:00'] },
  { spot: 'ZLS Durchsage',                    days: ['Sa'], times: ['12:00', '15:00'] },
  { spot: 'SMÅLAND Kipa Durchsage',           days: ['Fr'], times: ['13:30'] },
  { spot: 'SMÅLAND Kipa Durchsage',           days: ['Sa'], times: ['10:30'] },
  { spot: 'Café Bar Schlussdurchsage',        days: MO_SA, times: ['16:45'] },
];

/* wann ein Spot des Basisplans im SpotTool entstand und eingeplant wurde –
   zwei bis sechs Tage vor seinem Start (Karte in der Creation History) */
function recordedAt(title) {
  const n = SPOT_LIBRARY.findIndex(s => s.title === title);
  const e = BASE_PLAN.find(x => x.spot === title);
  const at = new Date(Math.min(parseDate(e && e.start || PLAN_START), parseDate(PLAN_START)));
  at.setDate(at.getDate() - 2 - n % 5);
  at.setHours(8 + n * 3 % 9, (n * 37 + 11) % 60);
  return at;
}

/* Spots aus dem SpotTool im Basisplan (Titel wie in der Creation History) */
const SPOTTOOL_SEED = {
  swap:  [['Café Bar Schlussdurchsage', 'IKEA FOOD Vösendorf Schlussdurchsage Café Bar_2']],
  ready: [{ title: 'IKEA Family Angebot RIAN Beistelltisch', duration: 14, category: 'marketing' }],
};

/* Schlussdurchsagen: die vier Slots vor Ladenschluss – je Schließzeit eine
   Serie. Ganz normale Slots: verschieben, löschen, Serie bearbeiten */
const CLOSINGS = ['1. Schlussdurchsage', '2. Schlussdurchsage', '3. Schlussdurchsage', '4. Schlussdurchsage'];

function closingPlan() {
  const byClose = new Map();
  STORE_HOURS.forEach((h, i) => {
    if (!h || i >= CAL_DAYS) return;
    if (!byClose.has(h[1])) byClose.set(h[1], []);
    byClose.get(h[1]).push(DAYS[i]);
  });
  const out = [];
  byClose.forEach((days, close) => CLOSINGS.forEach((spot, k) =>
    out.push({ spot, days, times: [hhmm(minutesOf(close) - (CLOSINGS.length - k) * SLOT_MIN)], by: 'sounddna', role: 'editor' })));
  return out;
}

/* Stille Stunde: Hinweis im Slot davor */
const quietPlan = () => QUIET_HOURS.map(q =>
  ({ spot: 'Stille Stunde Durchsage', days: [DAYS[q.day]], times: [hhmm(minutesOf(q.from) - SLOT_MIN)] }));

/* ---------------------------------------------------------------
   Wochen
   --------------------------------------------------------------- */
let itemUid = 0;
const weeks = new Map();              /* Montag 'dd.mm.yyyy' → [{ id, spotId, day, slot, seriesId?, by?, at? }]
                                         by/at nur bei Slots ohne Serie – sonst steht es an der Serie */
const buried = [];                    /* ersetzte einzelne Slots: [{ week: Montag, item, seq }] (restoreReplaced) */

/* Slots einer Woche – beim ersten Zugriff aus den Serien befüllt, in ihrer
   Reihenfolge (Schlussdurchsagen zuerst, zeitlich begrenzte Aktionen vorne);
   Serien mit „Replace taken slots“ gehen allen vor */
function weekItems(monday) {
  const key = fmtDate(monday);
  if (weeks.has(key)) return weeks.get(key);
  const items = buildWeek(monday, userSeries, spots).map(i => ({ id: ++itemUid, ...i }));
  weeks.set(key, items);
  return items;
}

/* die Slots einer Woche aus Serien (auch aus einem gespeicherten Stand) –
   Ausnahmen der Serien (verschoben, entfernt) gleich mit */
function buildWeek(monday, seriesList, spotList) {
  const taken = new Set();
  const items = [];
  const dates = weekDates(monday);
  const order = [...seriesList.filter(r => r.override), ...seriesList.filter(r => !r.override)];
  dates.forEach((date, di) => order.forEach(r => {
    const spot = spotList.find(x => x.id === r.spotId);
    if (!spot || spot.retired || !seriesOn(r, date, di)) return;
    daySlots(r, di).forEach(slot => {
      const x = excOf(r, date, slot);
      if (x && !x.to) return;
      const day = x ? dayIdx(parseDate(x.to.date)) : di;
      const at = x ? x.to.slot : slot;
      const cell = `${day}:${at}`;
      if (at < 0 || at >= CAL_SLOTS || taken.has(cell) || (x ? cellQuiet(dates[day], at) : cellBlocked(dates[day], at))) return;
      taken.add(cell);
      items.push({ spotId: r.spotId, day, slot: at, seriesId: r.id });
    });
  }));
  /* Extra: von Hand dazu, nur an dem Tag. Wie alles von Hand Eingeplante
     bleibt es an einem geschlossenen Tag stehen, nur verborgen (der Tag
     zeigt „Closed“) – geht er wieder auf, ist es wieder da */
  order.forEach(r => {
    const spot = spotList.find(x => x.id === r.spotId);
    if (!spot || spot.retired) return;
    (r.except || []).forEach(x => {
      if (!isExtra(x) || !x.to) return;
      const d = parseDate(x.to.date);
      const day = dates.findIndex(dd => sameDay(dd, d));
      const cell = `${day}:${x.to.slot}`;
      if (day < 0 || day >= CAL_DAYS || taken.has(cell) || cellQuiet(d, x.to.slot)) return;
      taken.add(cell);
      items.push({ spotId: r.spotId, day, slot: x.to.slot, seriesId: r.id });
    });
  });
  return items;
}

/* ein Tag geht zu oder wieder auf: in einer schon angelegten Woche die Slots
   der Serien an dem Tag herausnehmen bzw. wieder setzen. Gespieltes, von Hand
   Eingeplantes, Verschobenes und Extras bleiben, wo sie sind – solange der
   Tag zu ist, verborgen (calendar.js zeigt dort nur „Closed“) */
function reflowDay(items, monday, di, seriesList, spotList) {
  const date = weekDates(monday)[di];
  const played = playedSlots(date);
  if (!isOpen(date)) {
    for (let k = items.length - 1; k >= 0; k--) {
      const it = items[k];
      if (it.day !== di || it.slot < played || !it.seriesId) continue;
      const r = seriesList.find(x => x.id === it.seriesId);
      if (r && seriesOn(r, date, di) && daySlots(r, di).includes(it.slot) && !excOf(r, date, it.slot)) items.splice(k, 1);
    }
    return;
  }
  const taken = new Set(items.filter(i => i.day === di).map(i => i.slot));
  [...seriesList.filter(r => r.override), ...seriesList.filter(r => !r.override)].forEach(r => {
    const spot = spotList.find(x => x.id === r.spotId);
    if (!spot || spot.retired || !seriesOn(r, date, di)) return;
    daySlots(r, di).forEach(slot => {
      if (slot < played || taken.has(slot) || excOf(r, date, slot) || cellQuiet(date, slot)) return;
      taken.add(slot);
      items.push({ id: ++itemUid, spotId: r.spotId, day: di, slot, seriesId: r.id });
    });
  });
}

/* Tag zu (closed true) oder wieder auf – im Entwurf, bis „Save“ */
function setClosedDay(date, closed) {
  const key = fmtDate(date);
  if (closed === defaultClosed(date)) delete closedEdits[key]; else closedEdits[key] = closed;
  const di = dayIdx(date);
  const monday = mondayOf(date);
  const week = weeks.get(fmtDate(monday));
  if (week && di < CAL_DAYS) reflowDay(week, monday, di, userSeries, spots);
  emitPlanChange('week');
}

/* eine Woche ansehen, ohne sie anzulegen (Kontingent) */
const peekWeek = monday => weeks.get(fmtDate(monday)) || buildWeek(monday, userSeries, spots);

/* ---------------------------------------------------------------
   Wiederholungen (Serien) – im Calendar beim Ablegen eingestellt:
   ein Spot zu einer oder mehreren Uhrzeiten (Repeat: alle N Minuten)
   an gewählten Wochentagen, ab dem Ablegedatum bis zu einem Enddatum
   oder ohne Ende
   --------------------------------------------------------------- */
let seriesUid = 0;
const userSeries = [];                /* je Spot eine Serie (dazu abgeschlossene Teile, past): { id, spotId, days: ['Mo', …], slots: [slot, …], start: Date, end: Date | null, override,
                                          by: wer sie eingeplant hat, role: dessen Rolle, at: Date,
                                          except: [{ date: 'dd.mm.yyyy', slot, to: { date, slot } | null }] – Ausnahmen,
                                          weekly: [{ day: 'Sa', slot | null, to: slot | null }] – wöchentliche Ausnahmen,
                                          past: true – abgeschlossener Teil einer später bearbeiteten Serie } */

const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());

/* Kopie einer Serie mit eigenen Listen (Verlauf, Speichern) */
const copySeries = r => ({ ...r, days: [...r.days], slots: [...r.slots],
                           except: (r.except || []).map(x => ({ ...x, to: x.to && { ...x.to }, ...(x.replaced && { replaced: { ...x.replaced } }) })),
                           weekly: (r.weekly || []).map(w => ({ ...w })) });

function seriesOn(r, date, dayI) {
  if (dayI >= CAL_DAYS || !r.days.includes(DAYS[dayI])) return false;
  const d = dayStart(date);
  return d >= r.start && (!r.end || d <= r.end);
}

/* ---- Wöchentliche Ausnahmen (weekly) – alles, was an einem Wochentag
   anders läuft als die Uhrzeiten der Serie, jede Woche:
     { day, slot, to: null }  die Uhrzeit läuft an dem Tag nicht (Skip)
     { day, slot, to }        sie läuft dort zu einer anderen Uhrzeit
     { day, slot: null, to }  an dem Tag läuft zusätzlich eine Uhrzeit (Extra)
   z. B. samstags nicht um 18:45, weil der Store früher schließt. ---- */
const ruleOf = (r, dayI, slot) => (r.weekly || []).find(w => w.day === DAYS[dayI] && w.slot === slot) || null;

/* wo die Serie an einem Wochentag spielt: ihre Uhrzeiten nach den wöchentlichen Ausnahmen */
function daySlots(r, dayI) {
  const out = new Set();
  r.slots.forEach(s => {
    const w = ruleOf(r, dayI, s);
    const at = w ? w.to : s;
    if (at !== null && at !== undefined) out.add(at);
  });
  (r.weekly || []).forEach(w => { if (w.slot === null && w.day === DAYS[dayI] && w.to !== null) out.add(w.to); });
  return [...out].sort((a, b) => a - b);
}

/* nur, was wirkt: Tag der Serie, eine ihrer Uhrzeiten (oder Extra), je Tag
   und Uhrzeit eine, nach Tag und Uhrzeit sortiert */
function cleanWeekly(weekly, days, slots) {
  const seen = new Set();
  return (weekly || [])
    .filter(w => {
      const extra = w.slot === null || w.slot === undefined;
      const key = extra ? `${w.day}:+${w.to}` : `${w.day}:${w.slot}`;
      if (!days.includes(w.day) || seen.has(key)) return false;
      if (extra ? typeof w.to !== 'number' || slots.includes(w.to) : !slots.includes(w.slot) || w.to === w.slot) return false;
      seen.add(key);
      return true;
    })
    .map(w => ({ day: w.day, slot: w.slot ?? null, to: w.to ?? null }))
    .sort((a, b) => DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || (a.slot ?? a.to) - (b.slot ?? b.to));
}
const weeklySig = list => (list || []).map(w => `${w.day}${w.slot ?? '+'}>${w.to ?? '-'}`).join();

/* aus den Uhrzeiten der Serie die eines Tages machen: gleiche bleiben, die
   übrigen wandern zur nächstgelegenen fehlenden (gleich weit: die frühere),
   was dann noch fehlt, kommt extra dazu, was übrig ist, fällt aus */
function rulesFor(day, base, want) {
  const from = base.filter(s => !want.includes(s));
  const out = [];
  want.filter(s => !base.includes(s)).forEach(t => {
    let best = -1;
    from.forEach((b, i) => { if (best < 0 || Math.abs(b - t) < Math.abs(from[best] - t)) best = i; });
    if (best < 0) { out.push({ day, slot: null, to: t }); return; }
    out.push({ day, slot: from[best], to: t });
    from.splice(best, 1);
  });
  from.forEach(b => out.push({ day, slot: b, to: null }));
  return out;
}

/* Uhrzeiten je Wochentag (Map Tag → Slots) als eine Serie: Uhrzeiten der
   Serie sind die, die an mehr als der Hälfte der Tage laufen (gibt es keine:
   die der meisten Tage – gleich viele: die mit mehr Uhrzeiten, dann der
   frühere Tag), die Tage, die davon abweichen, wöchentliche Ausnahmen */
function scheduleOf(sets) {
  const days = DAYS.filter(d => (sets.get(d) || []).length);
  if (!days.length) return { days: [], slots: [], weekly: [] };
  const runs = new Map();
  days.forEach(d => sets.get(d).forEach(s => runs.set(s, (runs.get(s) || 0) + 1)));
  let slots = [...runs].filter(([, n]) => n * 2 > days.length).map(([s]) => s).sort((a, b) => a - b);
  if (!slots.length) {
    const count = new Map();
    days.forEach(d => { const k = sets.get(d).join(); count.set(k, (count.get(k) || 0) + 1); });
    const best = [...count].reduce((a, b) => (b[1] > a[1] || (b[1] === a[1] && b[0].split(',').length > a[0].split(',').length) ? b : a));
    slots = best[0].split(',').map(Number);
  }
  return { days, slots, weekly: cleanWeekly(days.flatMap(d => rulesFor(d, slots, sets.get(d))), days, slots) };
}

/* eine Serie plus weitere Tage/Uhrzeiten (add: { days, slots, weekly }) als
   eine Serie: Tage, an denen sich nichts ändert, behalten ihre Ausnahmen; gilt
   das Neue an allen Tagen, kommen seine Uhrzeiten zu denen der Serie */
function joinedSchedule(r, add) {
  const days = DAYS.filter(d => r.days.includes(d) || add.days.includes(d));
  const covers = !(add.weekly || []).length && days.every(d => add.days.includes(d));
  const slots = covers ? [...new Set([...r.slots, ...add.slots])].sort((a, b) => a - b) : [...r.slots];
  const weekly = days.flatMap(d => {
    const i = DAYS.indexOf(d);
    const had = r.days.includes(d) ? daySlots(r, i) : [];
    const want = [...new Set([...had, ...(add.days.includes(d) ? daySlots(add, i) : [])])].sort((a, b) => a - b);
    const keep = (r.weekly || []).filter(w => w.day === d);
    const now = r.days.includes(d) ? daySlots({ slots, weekly: keep }, i) : [];
    return now.join() === want.join() ? keep : rulesFor(d, slots, want);
  });
  return { days, slots, weekly: cleanWeekly(weekly, days, slots) };
}

/* die Serie eines Spots, die zu einem Datum noch läuft oder erst kommt */
const runningSeries = (spotId, from) =>
  userSeries.find(r => r.spotId === spotId && !r.past && (!r.end || r.end >= dayStart(from))) || null;

/* ---- Ausnahmen: ein Slot einer Serie, in einer Woche verschoben (to) oder
   entfernt (to: null). Die Serie selbst bleibt, wie sie ist – auch ohne
   Ende. date/slot: wo der Slot laut Serie stünde (nach den wöchentlichen).
   Extra (slot: null): an dem Tag läuft der Spot zusätzlich um to – von Hand
   in den Kalender gezogen, während seine Serie läuft (dropSpot). ---- */
const isExtra = x => x.slot === null;
const excOf = (r, date, slot) => (r.except || []).find(x => x.date === fmtDate(date) && x.slot === slot) || null;
const excTo = (r, date, slot) => (r.except || []).find(x => x.to && x.to.date === fmtDate(date) && x.to.slot === slot) || null;
const seriesSlotAt = (r, date, dayI, slot) => seriesOn(r, date, dayI) && daySlots(r, dayI).includes(slot) && !excOf(r, date, slot);

/* ein Slot einer Serie wird verschoben – zurück an seinen Platz hebt die
   Ausnahme wieder auf; wo die Serie nur ausfällt (Skip), spielt sie dort
   wieder, und der verschobene Slot fällt an seinem Platz aus */
function noteMove(it, monday, dayI, slot) {
  const r = seriesOf(it);
  if (!r) return;
  const dates = weekDates(monday);
  let x = excTo(r, dates[it.day], it.slot);
  if (!x) {
    if (!seriesSlotAt(r, dates[it.day], it.day, it.slot)) return;
    x = { date: fmtDate(dates[it.day]), slot: it.slot, to: null };
    r.except = [...(r.except || []), x];
  }
  const to = fmtDate(dates[dayI]);
  const skip = excOf(r, dates[dayI], slot);
  const fills = skip && skip !== x && !skip.to && seriesOn(r, dates[dayI], dayI) && daySlots(r, dayI).includes(slot);
  if (fills) r.except = r.except.filter(e => e !== skip);
  if ((to === x.date && slot === x.slot) || (fills && isExtra(x))) r.except = r.except.filter(e => e !== x);
  else x.to = fills ? null : { date: to, slot };
}

/* ein Slot einer Serie wird entfernt – replaced: ein anderer Spot hat ihn
   ersetzt (Replace taken slots); die Ausnahme merkt sich die Zelle, damit er
   zurückkommt, wenn sie wieder frei wird. Liefert, ob es eine Ausnahme gibt */
function noteRemove(it, monday, replaced = false) {
  const r = seriesOf(it);
  if (!r) return false;
  const date = weekDates(monday)[it.day];
  const mark = replaced ? { replaced: { date: fmtDate(date), slot: it.slot, seq: Date.now() } } : {};
  const x = excTo(r, date, it.slot);
  if (x && isExtra(x) && !replaced) { r.except = r.except.filter(e => e !== x); return true; }
  if (x) { x.to = null; Object.assign(x, mark); return true; }
  if (!seriesSlotAt(r, date, it.day, it.slot)) return false;
  r.except = [...(r.except || []), { date: fmtDate(date), slot: it.slot, to: null, ...mark }];
  return true;
}

/* ---- Replace taken slots: ersetzt ist nicht gelöscht – wird die Zelle
   wieder frei (der ersetzende Slot gelöscht oder verschoben), kommt der
   Slot, der dort stand, zurück; ein Slot einer Serie über seine Ausnahme
   (replaced), ein einzelner Slot liegt solange in buried. Wurden in einer
   Zelle nacheinander mehrere ersetzt, kommt der zuletzt ersetzte zurück.
   Gespieltes bleibt, wie es war. ---- */
function restoreReplaced() {
  const back = [];
  userSeries.forEach(r => (r.except || []).forEach(x => {
    if (!x.replaced || x.to) return;
    const d = parseDate(x.replaced.date);
    back.push({ seq: x.replaced.seq || 0, monday: mondayOf(d), day: dayIdx(d), slot: x.replaced.slot, spotId: r.spotId,
      put: () => {
        weekItems(mondayOf(d)).push({ id: ++itemUid, spotId: r.spotId, day: dayIdx(d), slot: x.replaced.slot, seriesId: r.id });
        if (x.replaced.date === x.date && x.replaced.slot === x.slot) r.except = r.except.filter(e => e !== x);
        else { x.to = { date: x.replaced.date, slot: x.replaced.slot }; delete x.replaced; }
      } });
  }));
  buried.forEach(b => back.push({ seq: b.seq, monday: parseDate(b.week), day: b.item.day, slot: b.item.slot, spotId: b.item.spotId,
    put: () => { weekItems(parseDate(b.week)).push({ ...b.item, id: ++itemUid }); buried.splice(buried.indexOf(b), 1); } }));
  let n = 0;
  back.sort((a, b) => b.seq - a.seq).forEach(c => {
    const sp = spotById(c.spotId);
    if (!weeks.has(fmtDate(c.monday)) || !sp || sp.retired) return;
    if (c.slot < playedSlots(weekDates(c.monday)[c.day]) || !cellFree(c.monday, c.day, c.slot)) return;
    c.put();
    n++;
  });
  return n;
}

/* der Spot wird dort ganz herausgenommen (removeSpotSlots): seine ersetzten
   Slots in dieser Reichweite kommen auch nicht mehr zurück */
function forgetReplaced(spotId, scope, monday, day, slot) {
  const dates = weekDates(monday);
  const inScope = (date, s) => {
    if (scope === 'from') return date > dates[day] || (sameDay(date, dates[day]) && s >= slot);
    return sameDay(mondayOf(date), monday) && (scope !== 'day' || dayIdx(date) === day);
  };
  userSeries.forEach(r => {
    if (r.spotId !== spotId || !canEditEntry(r)) return;
    const gone = x => x.replaced && inScope(parseDate(x.replaced.date), x.replaced.slot);
    r.except = (r.except || []).filter(x => !(gone(x) && isExtra(x)));
    r.except.forEach(x => { if (gone(x)) delete x.replaced; });
  });
  for (let i = buried.length - 1; i >= 0; i--) {
    const { week, item } = buried[i];
    if (item.spotId === spotId && canEditItem(item) && inScope(weekDates(parseDate(week))[item.day], item.slot)) buried.splice(i, 1);
  }
}

/* noch nicht gespielt – nur solche Ausnahmen lassen sich zurücknehmen */
const excAhead = x => (isExtra(x) || x.slot >= playedSlots(parseDate(x.date))) && (!x.to || x.to.slot >= playedSlots(parseDate(x.to.date)));

/* der verschobene Slot einer Ausnahme in seiner Woche */
function excItem(r, x) {
  if (!x.to) return null;
  const d = parseDate(x.to.date);
  return weekItems(mondayOf(d)).find(i => i.seriesId === r.id && i.day === dayIdx(d) && i.slot === x.to.slot) || null;
}

/* Ausnahme zurücknehmen: der Slot kommt wieder an seinen Platz in der
   Serie. false, wenn der inzwischen belegt ist; dry: nur nachsehen */
function resetException(seriesId, date, slot, dry = false) {
  const r = userSeries.find(x => x.id === seriesId);
  const d = parseDate(date);
  const x = r && excOf(r, d, slot);
  if (!x || !excAhead(x)) return false;
  const monday = mondayOf(d);
  const moved = excItem(r, x);
  if (!cellFree(monday, dayIdx(d), slot, moved ? moved.id : null)) return false;
  if (dry) return true;
  if (moved) Object.assign(moved, { day: dayIdx(d), slot });
  else weekItems(monday).push({ id: ++itemUid, spotId: r.spotId, day: dayIdx(d), slot, seriesId: r.id });
  r.except = r.except.filter(e => e !== x);
  emitPlanChange('week');
  return true;
}

/* Slots einer Serie an einem Tag, die dort wirklich stehen (an ihrem Platz, noch ohne Ausnahme) */
const seriesSlotsOn = (r, date) =>
  weekItems(mondayOf(date)).filter(i => i.seriesId === r.id && i.day === dayIdx(date) && !excTo(r, date, i.slot) && !excOf(r, date, i.slot))
    .map(i => i.slot).sort((a, b) => a - b);

/* einmalige Ausnahme festlegen (Bearbeitungsfeld): der Slot der Serie um
   slot an dem Tag fällt aus (to null) oder läuft um to – to === slot hebt
   sie auf. false, wenn die Zelle belegt ist */
function setOnce(seriesId, date, slot, to) {
  const r = userSeries.find(x => x.id === seriesId);
  if (!r) return false;
  const d = parseDate(date);
  const dayI = dayIdx(d);
  const monday = mondayOf(d);
  const x = excOf(r, d, slot);
  const cur = x ? excItem(r, x) : weekItems(monday).find(i => i.seriesId === r.id && i.day === dayI && i.slot === slot);
  if (to === null) return cur ? removeItem(mondayOf(parseDate(x && x.to ? x.to.date : date)), cur.id) : !!x;
  if (cur) return moveItem(mondayOf(parseDate(x && x.to ? x.to.date : date)), cur.id, dayI, to);
  if (!x || !cellFree(monday, dayI, to)) return false;
  weekItems(monday).push({ id: ++itemUid, spotId: r.spotId, day: dayI, slot: to, seriesId: r.id });
  if (to === slot) r.except = r.except.filter(e => e !== x);
  else { x.to = { date, slot: to }; delete x.replaced; }
  emitPlanChange('week');
  return true;
}

/* an einem Wochentag grundsätzlich nicht zu vergeben: Tag zu oder Stille Stunde */
function weekdayBlocked(dayI, slot) {
  return !STORE_HOURS[dayI] || isQuiet(dayI, slotTime(slot));
}

/* Plan eines Stores neu aufsetzen: Spot-Bibliothek, dann Schlussdurchsagen,
   Stille Stunde und Basisplan als ganz normale Serien (je Spot eine) – jeder Slot ist im
   Calendar bearbeitbar. Eingeplant hat sie das Team des Stores (die
   Schlussdurchsagen sounddna, zentrale Kampagnen der Master Editor), ein paar
   Tage vor dem Start. */
function seedPlan(store) {
  spots.length = 0;
  userSeries.length = 0;
  weeks.clear();
  buried.length = 0;
  spotUid = itemUid = seriesUid = 0;
  SPOT_LIBRARY.forEach(s => addSpot(s));
  const shifted = t => hhmm(minutesOf(t) + store.shift);
  /* je Spot eine Serie: die Uhrzeiten aller Einträge je Wochentag zusammen */
  const bySpot = new Map();
  [...closingPlan(), ...quietPlan(), ...BASE_PLAN.map(e => ({ ...e, times: e.times.map(shifted) }))].forEach(e => {
    if (!bySpot.has(e.spot)) bySpot.set(e.spot, []);
    bySpot.get(e.spot).push(e);
  });
  bySpot.forEach(list => {
    const e = list[0];
    const sets = new Map();
    list.forEach(x => x.days.forEach(d => {
      const slots = x.times.map(slotIndex).filter(s => s >= 0 && s < CAL_SLOTS);
      sets.set(d, [...new Set([...(sets.get(d) || []), ...slots])].sort((a, b) => a - b));
    }));
    const { days, slots, weekly } = scheduleOf(sets);
    if (!slots.length) return;
    const n = SPOT_LIBRARY.findIndex(s => s.title === e.spot);
    const start = parseDate(e.start || PLAN_START);
    const at = recordedAt(e.spot);
    const [name, role] = e.master ? [MASTER_USER, 'master'] : e.by ? [e.by, e.role] : store.team[n % store.team.length];
    userSeries.push({
      id: ++seriesUid, spotId: findSpot(e.spot).id, days, slots,
      start, end: e.end ? parseDate(e.end) : null, override: false,
      weekly, by: name, role, at,
    });
  });
  /* Beispiele mit Spots aus dem SpotTool: die Café-Bar-Schedule fährt eine
     neuere Aufnahme, ein frischer Spot steht schon in der Liste (Ready) */
  SPOTTOOL_SEED.swap.forEach(([schedule, spot]) => { const s = findSpot(schedule); if (s) s.audio = { title: spot }; });
  SPOTTOOL_SEED.ready.forEach(meta => addToList(meta, meta.category));
  planRev = savedRev = revUid = 0;
}

/* Zelle für einen Spot freimachen (Replace taken slots): ein anderer,
   noch nicht gespielter Slot dort macht Platz – sofern der User ihn ändern
   darf. Er ist nur ersetzt: wird die Zelle wieder frei, kommt er zurück
   (restoreReplaced). Gesperrte und gespielte Zellen bleiben, wie sie sind,
   derselbe Spot auch. */
function clearCellFor(monday, dayI, slot, spotId = null) {
  const date = weekDates(monday)[dayI];
  if (slot < playedSlots(date) || cellBlocked(date, slot)) return;
  const items = weekItems(monday);
  const i = items.findIndex(x => x.day === dayI && x.slot === slot);
  if (i >= 0 && items[i].spotId !== spotId && canEditItem(items[i])) {
    if (!noteRemove(items[i], monday, true)) buried.push({ week: fmtDate(monday), item: { ...items[i] }, seq: Date.now() });
    items.splice(i, 1);
  }
}

/* läuft der Spot dort schon (z. B. aus einer anderen seiner Serien)? */
function spotAt(monday, dayI, slot, spotId) {
  return weekItems(monday).some(x => x.day === dayI && x.slot === slot && x.spotId === spotId);
}

/* Serie anlegen (hat der Spot schon eine laufende, kommt es in diese): gilt für alle Wochen, die später zum ersten Mal geöffnet
   werden, und wird sofort in die schon geöffneten Wochen eingetragen.
   override: belegte Slots werden ersetzt statt übersprungen.
   Liefert { placed, skipped } für die schon geöffneten Wochen. */
function addSeries({ spotId, days, slots, start, end = null, override = false, weekly = [] }) {
  /* je Spot eine Serie: läuft schon eine, kommt das Neue dort hinein (ihr Ende bleibt) */
  const cur = runningSeries(spotId, start);
  if (cur) return updateSeries(cur.id, { ...joinedSchedule(cur, { days, slots, weekly }), end: cur.end, override });
  const r = { id: ++seriesUid, spotId, days, slots, start: dayStart(start), end: end ? dayStart(end) : null, override,
              weekly: cleanWeekly(weekly, days, slots), by: CURRENT_USER, role: currentRole, at: new Date() };
  userSeries.push(r);
  let placed = 0, skipped = 0;
  weeks.forEach((items, key) => {
    const monday = parseDate(key);
    weekDates(monday).forEach((date, di) => {
      if (!seriesOn(r, date, di)) return;
      daySlots(r, di).forEach(slot => {
        /* gespielt oder gesperrt (zu, Feiertag, Quiet Hour) zählt nicht als belegt */
        if (slot < playedSlots(date) || cellBlocked(date, slot)) return;
        if (override) clearCellFor(monday, di, slot, spotId);
        if (cellFree(monday, di, slot)) {
          weekItems(monday).push({ id: ++itemUid, spotId, day: di, slot, seriesId: r.id });
          placed++;
        } else if (!spotAt(monday, di, slot, spotId)) {
          skipped++;
        }
      });
    });
  });
  emitPlanChange('week');
  return { placed, skipped };
}

/* Was eine Serie mit neuer Einstellung in einer Woche ändert – dieselbe
   Rechnung für die Vorschau im Calendar und fürs Übernehmen, damit beide
   gleich aussehen. old: die bestehende Serie (null = neu), next: { days,
   slots, start, end, weekly }. Gespieltes bleibt, wie es ist. Ausnahmen bleiben,
   solange es ihren Slot in der Serie noch gibt – sonst fallen sie mit ihm
   weg (ein verschobener Slot verschwindet dann, außer er steht schon da,
   wo die Serie jetzt läuft). Ein Slot, der schon lief
   und dabei übersprungen wurde (belegt), bleibt, wie er ist.
   Liefert keep / remove (Slot-IDs), place ({ day, slot }), conflict
   ({ id, day, slot } – dort steht ein anderer Spot) und drop (Ausnahmen). */
function seriesPlan(monday, old, next, spotId) {
  const out = { keep: [], remove: [], place: [], conflict: [], drop: [] };
  const items = weekItems(monday);
  const dates = weekDates(monday);
  const played = it => it.slot < playedSlots(dates[it.day]);
  dates.slice(0, CAL_DAYS).forEach((date, di) => {
    const done = playedSlots(date);
    const was = old && seriesOn(old, date, di) ? daySlots(old, di) : [];
    const is = seriesOn(next, date, di) ? daySlots(next, di) : [];
    new Set([...was, ...is]).forEach(slot => {
      if (slot < done) return;
      const before = was.includes(slot), after = is.includes(slot);
      const at = items.find(i => i.day === di && i.slot === slot);
      const x = before ? excOf(old, date, slot) : null;
      if (x) {
        const moved = excItem(old, x);
        if (after) { if (moved && !played(moved)) out.keep.push(moved.id); return; }
        out.drop.push(x);
        if (moved && !played(moved)) out.remove.push(moved.id);
        return;
      }
      if (before && at && at.seriesId === old.id) { (after ? out.keep : out.remove).push(at.id); return; }
      if (before || !after || cellBlocked(date, slot)) return;
      if (!at) out.place.push({ day: di, slot });
      else if (at.spotId === spotId) out.keep.push(at.id);
      else out.conflict.push({ id: at.id, day: di, slot });
    });
  });
  /* ein einmalig verschobener Slot, dessen Ausnahme wegfällt, der aber schon
     auf einer neuen Uhrzeit der Serie steht (Fr 16:00 nur diese Woche auf
     15:45, jetzt jeden Fr 15:45), bleibt stehen – statt beides: bleibt und fällt weg */
  out.remove = out.remove.filter(id => !out.keep.includes(id));
  return out;
}

/* Bearbeiten gilt ab heute: lief die Serie schon, bleibt ihr bisheriger
   Teil als eigene, abgeschlossene Serie bis gestern stehen – vergangene
   Wochen (auch noch nicht geöffnete) sehen weiter so aus, wie sie gespielt
   haben */
function splitSeries(r) {
  const today = dayStart(new Date());
  if (r.start >= today) return;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const ahead = x => parseDate(x.date) >= today || (x.to && parseDate(x.to.date) >= today);
  const copy = { ...copySeries(r), id: ++seriesUid, end: r.end && r.end < yesterday ? r.end : yesterday, past: true };
  copy.except = copy.except.filter(x => !ahead(x));
  r.except = (r.except || []).filter(ahead);
  r.start = today;
  userSeries.splice(userSeries.indexOf(r), 0, copy);
  weeks.forEach((items, key) => {
    const dates = weekDates(parseDate(key));
    items.forEach(it => { if (it.seriesId === r.id && dates[it.day] < today) it.seriesId = copy.id; });
  });
}

/* Serie bearbeiten (Tage, Uhrzeiten, Ende, wöchentliche Ausnahmen) – gilt ab jetzt: Gespieltes bleibt,
   in den geöffneten Wochen kommt nur der Unterschied dazu bzw. weg (seriesPlan);
   Ausnahmen bleiben, solange es ihren Slot noch gibt */
function updateSeries(seriesId, { days, slots, end = null, override = false, weekly = [] }) {
  const r = userSeries.find(x => x.id === seriesId);
  if (!r) return { placed: 0, skipped: 0 };
  const next = { days: [...days], slots: [...slots], start: r.start, end: end ? dayStart(end) : null, weekly: cleanWeekly(weekly, days, slots) };
  const sorted = list => [...list].sort((a, b) => a - b).join();
  if (next.days.join() === r.days.join() && sorted(next.slots) === sorted(r.slots) && +(next.end || 0) === +(r.end || 0)
      && weeklySig(next.weekly) === weeklySig(r.weekly)) {
    return { placed: 0, skipped: 0 };
  }
  let placed = 0, skipped = 0;
  const put = (monday, day, slot) => {
    if (!cellFree(monday, day, slot)) return false;
    weekItems(monday).push({ id: ++itemUid, spotId: r.spotId, day, slot, seriesId: r.id });
    placed++;
    return true;
  };
  weeks.forEach((items, key) => {
    const monday = parseDate(key);
    const p = seriesPlan(monday, r, next, r.spotId);
    const gone = new Set(p.remove);
    for (let i = items.length - 1; i >= 0; i--) if (gone.has(items[i].id)) items.splice(i, 1);
    if (p.drop.length) r.except = r.except.filter(x => !p.drop.includes(x));
    p.place.forEach(({ day, slot }) => put(monday, day, slot));
    p.conflict.forEach(({ day, slot }) => {
      if (override) clearCellFor(monday, day, slot, r.spotId);
      if (!put(monday, day, slot)) skipped++;
    });
  });
  splitSeries(r);
  Object.assign(r, { days: next.days, slots: next.slots, end: next.end, weekly: next.weekly, override: r.override || override });
  /* ein Extra auf einer Uhrzeit, zu der die Serie jetzt ohnehin läuft, ist keins mehr */
  r.except = (r.except || []).filter(x => {
    if (!isExtra(x) || !x.to) return true;
    const d = parseDate(x.to.date);
    return !(seriesSlotAt(r, d, dayIdx(d), x.to.slot) && !cellBlocked(d, x.to.slot));
  });
  emitPlanChange('week');
  return { placed, skipped };
}

/* Gespielt: vergangene Tage ganz, heute alle Slots bis zur aktuellen Uhrzeit
   (ein Slot zählt ab seiner Startzeit). Liefert die Zahl gespielter Slots. */
function playedSlots(date, now = new Date()) {
  if (dayStart(date) < dayStart(now)) return CAL_SLOTS;
  if (!sameDay(date, now)) return 0;
  const elapsed = now.getHours() * 60 + now.getMinutes() - CAL_HOUR_START * 60;
  return elapsed < 0 ? 0 : Math.min(CAL_SLOTS, Math.floor(elapsed / SLOT_MIN) + 1);
}

/* noch nicht gespielte Slots eines Spots in einer Woche (optional nur an einem Tag) */
function spotSlotsAhead(spotId, monday, day = null) {
  const dates = weekDates(monday);
  return weekItems(monday).filter(i =>
    i.spotId === spotId && (day === null || i.day === day) && i.slot >= playedSlots(dates[i.day]));
}

/* Spot aus dem Kalender nehmen – nur, was noch nicht gespielt hat:
   'from' ab dem angeklickten Slot (Tag + Uhrzeit) überall: seine Serien
          enden mit dem Vortag, was an dem Tag davor liegt, bleibt,
   'week' nur in dieser Woche, 'day' nur an einem Tag dieser Woche.
   Nur, was der User ändern darf (Rollen). Liefert die Zahl der entfernten Slots in den schon geöffneten Wochen. */
function removeSpotSlots(spotId, scope, monday, day = null, slot = 0) {
  const s = spotById(spotId);
  if (!s) return 0;
  const from = scope === 'from' ? weekDates(monday)[day] : null;
  if (from) {
    const before = new Date(from);
    before.setDate(from.getDate() - 1);
    const cut = new Map();
    for (let i = userSeries.length - 1; i >= 0; i--) {
      const r = userSeries[i];
      if (r.spotId !== spotId || !canEditEntry(r)) continue;
      if (r.start >= from) { cut.set(r.id, r); userSeries.splice(i, 1); }
      else if (!r.end || r.end > before) {
        cut.set(r.id, r);
        r.end = before;
        if (r.except) r.except = r.except.filter(x => parseDate(x.date) < from);
      }
    }
    /* was an dem Tag vor dem Slot bleibt, gehört zu keiner Serie mehr –
       wer es eingeplant hat, steht dann am Slot selbst */
    weekItems(monday).forEach(it => {
      const r = it.day === day && cut.get(it.seriesId);
      if (!r) return;
      delete it.seriesId;
      Object.assign(it, { by: r.by, role: r.role, at: r.at });
    });
  }
  let removed = 0;
  weeks.forEach((items, key) => {
    const m = parseDate(key);
    if (!from && !sameDay(m, monday)) return;
    const dates = weekDates(m);
    const ahead = new Set(spotSlotsAhead(spotId, m, scope === 'day' ? day : null));
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      if (!ahead.has(it) || !canEditItem(it)) continue;
      if (from && (dates[it.day] < from || (sameDay(dates[it.day], from) && it.slot < slot))) continue;
      if (!from) noteRemove(it, m);       /* „ab hier“ beendet die Serie – sonst eine Ausnahme der Woche */
      items.splice(i, 1);
      removed++;
    }
  });
  forgetReplaced(spotId, scope, monday, day, slot);
  emitPlanChange('week');
  return removed;
}

/* Wie viele Slots removeSpotSlots mit derselben Reichweite nähme – ohne
   etwas zu ändern, gezählt nur bis `cap`: das ✕-Menü bietet „All …“ nur an,
   wenn es wirklich mehr als den einen Slot träfe. 'from' sieht auch in die
   Wochen danach, die noch nicht geöffnet sind – dort laufen die Serien des
   Spots weiter (längstens zwei Jahre voraus) */
function countSpotSlots(spotId, scope, monday, day = null, slot = 0, cap = 2) {
  if (scope !== 'from') {
    return Math.min(cap, spotSlotsAhead(spotId, monday, scope === 'day' ? day : null).filter(canEditItem).length);
  }
  const from = weekDates(monday)[day];
  /* bis wann noch etwas kommen kann: das Ende der Serien (ohne Ende offen)
     und die letzte geöffnete Woche mit dem Spot */
  let last = from;
  for (const r of userSeries) {
    if (r.spotId !== spotId || !canEditEntry(r) || (r.end && r.end < from)) continue;
    if (!r.end) { last = null; break; }
    if (r.end > last) last = r.end;
  }
  if (last) weeks.forEach((items, key) => {
    const sunday = weekDates(parseDate(key))[6];
    if (sunday > last && items.some(i => i.spotId === spotId)) last = sunday;
  });
  let n = 0;
  for (let k = 0, m = new Date(monday); k < 105 && n < cap && (!last || m <= last); k++, m.setDate(m.getDate() + 7)) {
    const dates = weekDates(m);
    for (const it of peekWeek(m)) {
      if (it.spotId !== spotId || !canEditItem(it) || it.slot < playedSlots(dates[it.day])) continue;
      if (dates[it.day] < from || (sameDay(dates[it.day], from) && it.slot < slot)) continue;
      if (++n >= cap) break;
    }
  }
  return n;
}

/* ---------------------------------------------------------------
   Abgelaufen: eine Schedule war nur zeitlich begrenzt geplant (alle ihre
   Serien haben ein Ende) und es kommt kein Slot mehr – auch heute nicht.
   „until“ ist der letzte Tag, an dem sie wirklich läuft: das Ende der
   Serien auf einen ihrer Wochentage zurückgerechnet, dazu einzelne Slots
   (z. B. was nach „All from here on“ am selben Tag davor stehen bleibt).
   --------------------------------------------------------------- */
function seriesLastDay(r) {
  const d = new Date(r.end);
  for (let k = 0; k < 7; k++, d.setDate(d.getDate() - 1)) {
    if (d < r.start) return null;
    if (seriesOn(r, d, dayIdx(d)) && isOpen(d)) return dayStart(d);
  }
  return null;
}

function spotEnd(spot) {
  let last = null;
  for (const r of userSeries) {
    if (r.spotId !== spot.id) continue;
    if (!r.end) return null;                         /* unbefristet */
    const d = seriesLastDay(r);
    if (d && (!last || d > last)) last = d;
  }
  weeks.forEach((items, key) => {
    const dates = weekDates(parseDate(key));
    items.forEach(i => { if (i.spotId === spot.id && (!last || dates[i.day] > last)) last = dayStart(dates[i.day]); });
  });
  return last;                                       /* null: nie geplant */
}

function isSpotExpired(spot) {
  const end = spotEnd(spot);
  if (!end) return false;
  const today = dayStart(new Date());
  if (end > today) return false;
  if (end < today) return true;
  /* endet heute: abgelaufen, sobald heute nichts mehr kommt */
  return !spotSlotsAhead(spot.id, mondayOf(today), dayIdx(today)).length;
}

/* läuft in den nächsten Tagen aus (für einen Hinweis in der Liste) */
const ENDS_SOON_DAYS = 7;
function spotEndsSoon(spot) {
  const end = spotEnd(spot);
  if (!end) return false;
  const today = dayStart(new Date());
  return end >= today && (end - today) / 864e5 <= ENDS_SOON_DAYS;
}

/* frei für einen Spot: offen, keine Quiet Hour, kein anderer Slot */
function cellFree(monday, dayI, slot, ignoreId = null) {
  if (dayI < 0 || dayI >= CAL_DAYS || slot < 0 || slot >= CAL_SLOTS || cellBlocked(weekDates(monday)[dayI], slot)) return false;
  return !weekItems(monday).some(i => i.id !== ignoreId && i.day === dayI && i.slot === slot);
}

function placeSpot(monday, spotId, dayI, slot, override = false) {
  if (override) clearCellFor(monday, dayI, slot, spotId);
  if (!cellFree(monday, dayI, slot)) return null;
  const it = { id: ++itemUid, spotId, day: dayI, slot, by: CURRENT_USER, role: currentRole, at: new Date() };
  weekItems(monday).push(it);
  emitPlanChange('week');
  return it;
}

/* Spot von Hand in eine Zelle (aus der Liste gezogen oder kopiert): läuft an
   dem Tag eine Serie von ihm, gehört der Slot zu ihr – ist es eine ihrer
   Uhrzeiten, steht er einfach wieder da (ein Skip dort fällt weg), sonst als
   Ausnahme Extra, nur an dem Tag. Ohne Serie ein einzelner Slot (placeSpot).
   Liefert { item, series } */
function dropSpot(monday, spotId, dayI, slot) {
  const date = weekDates(monday)[dayI];
  const r = runningSeries(spotId, date);
  /* eine Serie nur dieser Woche nimmt den Slot über mergeSingles auf – sie richtet sich neu aus */
  if (!r || r.start > dayStart(date) || !canEditEntry(r) || weekSeriesOf(monday, spotId) === r) {
    return { item: placeSpot(monday, spotId, dayI, slot), series: null };
  }
  if (!cellFree(monday, dayI, slot)) return { item: null, series: null };
  const skip = excOf(r, date, slot);
  if (skip && !skip.to) r.except = r.except.filter(e => e !== skip);
  else if (skip || !seriesSlotAt(r, date, dayI, slot) || cellBlocked(date, slot)) {
    r.except = [...(r.except || []), { date: fmtDate(date), slot: null, to: { date: fmtDate(date), slot } }];
  }
  const item = { id: ++itemUid, spotId, day: dayI, slot, seriesId: r.id };
  weekItems(monday).push(item);
  emitPlanChange('week');
  return { item, series: r };
}

/* Extra aus dem Bearbeitungsfeld: dazu bzw. wieder weg (to: { date, slot }) */
function addExtra(seriesId, to) {
  const r = userSeries.find(x => x.id === seriesId);
  const d = parseDate(to.date);
  if (!r || !cellFree(mondayOf(d), dayIdx(d), to.slot)) return false;
  r.except = [...(r.except || []), { date: to.date, slot: null, to: { ...to } }];
  weekItems(mondayOf(d)).push({ id: ++itemUid, spotId: r.spotId, day: dayIdx(d), slot: to.slot, seriesId: r.id });
  emitPlanChange('week');
  return true;
}

function removeExtra(seriesId, to) {
  const r = userSeries.find(x => x.id === seriesId);
  const x = r && (r.except || []).find(e => isExtra(e) && e.to && e.to.date === to.date && e.to.slot === to.slot);
  if (!x) return false;
  const d = parseDate(to.date);
  const items = weekItems(mondayOf(d));
  const i = items.findIndex(it => it.seriesId === r.id && it.day === dayIdx(d) && it.slot === to.slot);
  if (i >= 0) items.splice(i, 1);
  r.except = r.except.filter(e => e !== x);
  emitPlanChange('week');
  return true;
}

/* die Serie eines Spots, die nur in dieser Woche läuft (Ende spätestens Samstag) */
function weekSeriesOf(monday, spotId) {
  const cur = runningSeries(spotId, monday);
  const last = dayStart(weekDates(monday)[CAL_DAYS - 1]);
  return cur && cur.end && cur.start >= dayStart(monday) && cur.end <= last ? cur : null;
}

/* Einzelne Slots eines Spots in einer Woche schließen sich zusammen: laufen
   sie an mindestens zwei Tagen zur selben Uhrzeit, werden sie eine Serie, die
   nur diese Woche läuft (Ende Samstag). Ihr Hauptrhythmus ist, was die meisten
   Slots abdeckt; was davon abweicht, sind Ausnahmen – Skip, andere Uhrzeit,
   Extra (scheduleOf, wie im Bearbeitungsfeld). So eine Serie richtet sich nach
   jeder Änderung in der Woche neu danach aus, was dort steht – ein weiterer
   Slot kommt dazu, Verschobenes und Entferntes zählt mit, der Hauptrhythmus
   kann wechseln; bleibt nichts, ist sie weg. Hat der Spot eine Serie, die
   länger läuft, bleibt die, wie sie ist (dort gibt es Ausnahmen). Gespielte
   einzelne Slots bleiben einzeln. Liefert die Serie, wenn sich etwas
   zusammengeschlossen hat. */
function mergeSingles(monday, spotId) {
  const dates = weekDates(monday);
  const week = weekSeriesOf(monday, spotId);
  if (runningSeries(spotId, monday) && !week) return null;
  const items = weekItems(monday);
  const singles = items.filter(i => i.spotId === spotId && !i.seriesId && i.slot >= playedSlots(dates[i.day]) && canEditItem(i));
  const own = week ? items.filter(i => i.seriesId === week.id) : [];
  if (!week && !singles.length) return null;
  if (week && !own.length && !singles.length) {
    userSeries.splice(userSeries.indexOf(week), 1);
    emitPlanChange('week');
    return null;
  }
  const sets = new Map();
  [...own, ...singles].forEach(i => sets.set(DAYS[i.day], [...(sets.get(DAYS[i.day]) || []), i.slot].sort((x, y) => x - y)));
  if (!week) {
    const runs = new Map();
    sets.forEach(list => list.forEach(t => runs.set(t, (runs.get(t) || 0) + 1)));
    if (![...runs.values()].some(n => n >= 2)) return null;
  }
  /* die Serie liegt ganz in dieser Woche – was dort steht, ist sie (nur ein
     ersetzter Slot behält seine Ausnahme, damit er zurückkommen kann) */
  const r = week || { id: ++seriesUid, spotId, start: dayStart(monday), end: dayStart(dates[CAL_DAYS - 1]), override: false, by: CURRENT_USER, role: currentRole, at: new Date() };
  Object.assign(r, scheduleOf(sets), { except: (r.except || []).filter(x => x.replaced) });
  if (!week) userSeries.push(r);
  singles.forEach(i => { i.seriesId = r.id; delete i.by; delete i.role; delete i.at; });
  emitPlanChange('week');
  return r;
}

function moveItem(monday, id, dayI, slot) {
  const it = weekItems(monday).find(i => i.id === id);
  if (!it || !cellFree(monday, dayI, slot, id)) return false;
  noteMove(it, monday, dayI, slot);
  it.day = dayI;
  it.slot = slot;
  emitPlanChange('week');
  return true;
}

function removeItem(monday, id) {
  const items = weekItems(monday);
  const idx = items.findIndex(i => i.id === id);
  if (idx < 0) return false;
  noteRemove(items[idx], monday);
  items.splice(idx, 1);
  emitPlanChange('week');
  return true;
}

/* alle Durchsagen eines Tages, nach Uhrzeit – für Home; leere Schedules
   spielen nichts. at: Name, Spot und Kategorie zu dem Slot (Gespieltes wie damals) */
function announcementsOn(date) {
  const di = dayIdx(date);
  return weekItems(mondayOf(date))
    .filter(i => i.day === di)
    .map(i => ({ time: slotTime(i.slot), slot: i.slot, spot: spotById(i.spotId), at: entryAt(spotById(i.spotId), date, i.slot) }))
    .filter(x => x.at.spot)
    .sort((a, b) => a.slot - b.slot);
}

/* Kontingent: jeder Spot zählt, sobald er in diesem Monat einmal gespielt
   hat – egal wie oft und in wie vielen Schedules */
function spotsPlayedThisMonth(now = new Date()) {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const played = new Set();
  for (let m = mondayOf(first); m <= now; m = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 7)) {
    const dates = weekDates(m);
    peekWeek(m).forEach(it => {
      const date = dates[it.day];
      if (date < first || it.slot >= playedSlots(date, now)) return;
      const spot = entryAt(spotById(it.spotId), date, it.slot).spot;
      if (spot) played.add(spot);
    });
  }
  return played.size;
}

/* wer einen Slot eingeplant hat (an seiner Serie bzw. am Slot selbst) */
function scheduledBy(item) {
  const src = seriesOf(item) || item;
  return src.by ? { by: src.by, role: src.role || null, at: src.at || null } : null;
}

/* ---------------------------------------------------------------
   Rückgängig / Wiederholen (⌘Z / ⇧⌘Z im Calendar)
   Vor jeder Änderung im Calendar wird der ganze Plan-Zustand gemerkt:
   geöffnete Wochen, Serien, die Spots (Kategorie, Liste, Reihenfolge) und
   die geschlossenen Tage.
   Noch nicht geöffnete Wochen entstehen beim nächsten Öffnen ohnehin neu.
   --------------------------------------------------------------- */
const undoStack = [];
const redoStack = [];
const UNDO_LIMIT = 60;

function snapshotPlan() {
  return {
    weeks: [...weeks].map(([key, items]) => [key, items.map(i => ({ ...i }))]),
    series: userSeries.map(copySeries),
    spots: spots.map(sp => ({ ...sp })),     /* hist wird nie verändert, nur ersetzt */
    buried: buried.map(b => ({ ...b, item: { ...b.item } })),
    closed: { ...closedEdits },
    rev: planRev,
  };
}

function restorePlan(snap) {
  closedEdits = { ...snap.closed };
  weeks.clear();
  snap.weeks.forEach(([key, items]) => weeks.set(key, items.map(i => ({ ...i }))));
  userSeries.splice(0, userSeries.length, ...snap.series.map(copySeries));
  spots.splice(0, spots.length, ...snap.spots.map(sp => ({ ...sp })));
  buried.splice(0, buried.length, ...(snap.buried || []).map(b => ({ ...b, item: { ...b.item } })));
  if (snap.rev !== undefined) planRev = snap.rev;
  emitPlanChange('spots');
  emitPlanChange('week');
}

/* vor einer Änderung aufrufen */
function recordUndo() {
  undoStack.push(snapshotPlan());
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack.length = 0;
  planRev = ++revUid;                 /* neuer Stand – bis „Save“ ungespeichert */
  emitPlanChange('dirty');
}

function undoPlan() {
  if (!undoStack.length) return false;
  redoStack.push(snapshotPlan());
  restorePlan(undoStack.pop());
  return true;
}

/* Abbrechen: letzten Schritt verwerfen – zurück auf den Stand davor, ohne
   dass er sich wiederherstellen lässt */
function discardPlanStep() {
  if (!undoStack.length) return false;
  restorePlan(undoStack.pop());
  return true;
}

/* „Cancel“ im Bearbeitungsfeld: der dort getauschte Spot kommt zurück, ohne
   Spur im Verlauf. steps: die Stände vor jedem Tausch (aus recordUndo). Was
   dazwischen sonst geändert wurde, bleibt – auch in seinen Schritten steckt
   dann der Spot von vorher */
function revertSpotAudio(spotId, steps) {
  const s = spotById(spotId);
  const was = steps.length && steps[0].spots.find(x => x.id === spotId);
  if (!s || !was) return;
  const at = undoStack.indexOf(steps[0]);
  const others = undoStack.slice(at + 1).filter(snap => !steps.includes(snap));
  const kept = (was.hist || []).length;
  const back = x => {
    x.audio = was.audio;
    x.hist = others.length ? (x.hist || []).map((h, i) => (i < kept ? h : { ...h, audio: was.audio })) : was.hist;
  };
  others.forEach(snap => { const x = snap.spots.find(y => y.id === spotId); if (x) back(x); });
  back(s);
  undoStack.splice(0, undoStack.length, ...undoStack.filter(snap => !steps.includes(snap)));
  if (at >= 0 && !others.length) planRev = steps[0].rev;
  emitPlanChange('spots');
  emitPlanChange('week');
}

function redoPlan() {
  if (!redoStack.length) return false;
  undoStack.push(snapshotPlan());
  restorePlan(redoStack.pop());
  return true;
}

/* Änderungen aus dem SpotTool (Liste, Löschen) gehören nicht in den Verlauf
   des Calendar – danach ist ein Zurückspringen nicht mehr eindeutig */
function clearPlanHistory() {
  undoStack.length = 0;
  redoStack.length = 0;
}

/* ---------------------------------------------------------------
   Speichern: Änderungen im Calendar gelten erst mit „Save“. Bis dahin ist
   der Plan ein Entwurf – er bleibt im Browser und übersteht ein Neuladen,
   der Menüpunkt Calendar trägt so lange einen Punkt. Jede Änderung im
   Calendar (recordUndo) bekommt eine neue Nummer (planRev); gespeichert
   ist, solange sie der zuletzt gespeicherten entspricht – Undo bis dorthin
   heißt also wieder „nichts zu speichern“. Änderungen aus dem SpotTool
   (Liste, Löschen, Audio) brauchen kein „Save“, und was nur in der Liste
   steht und noch nicht im Calendar, auch nicht (syncSavedList).
   Jeder Store hat seinen eigenen Plan; ?reset in der Adresse startet
   überall wieder beim Basisplan. PLAN_VERSION hochzählen, wenn sich der
   Basisplan im Code ändert.
   --------------------------------------------------------------- */
const PLAN_KEY = 'sounddna-plan';
const PLAN_VERSION = 13;
const UNSAVED_KEY = 'sounddna-unsaved';
const ROLE_KEY = 'sounddna-role';
const STORE_KEY = 'sounddna-store';
const planKey  = id => `${PLAN_KEY}:${id}`;        /* Entwurf (was gerade zu sehen ist) */
const savedKey = id => `${PLAN_KEY}-saved:${id}`;  /* zuletzt gespeicherter Stand – für „Discard“ */

function readLocal(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function writeLocal(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* privat / voll – dann eben ohne Speichern */ }
}

let planRev = 0, savedRev = 0, revUid = 0;

/* gespeicherter Stand des geöffneten Stores – für Discard und den Vergleich */
let savedSnap = null;
let savedWeekMap = new Map();         /* seine offenen Wochen */
const savedGen = new Map();           /* Wochen, die dort noch nicht offen waren – aus seinen Serien */

function setSavedSnap(snap) {
  savedSnap = snap;
  savedWeekMap = new Map(snap.weeks);
  savedGen.clear();
  dirtyMemo = null;
}

/* Ungespeichert heißt: der Plan sieht anders aus als der gespeicherte Stand.
   Wer etwas ändert und es wieder zurückstellt (Slot zurückgeschoben, Tag
   wieder an), hat also nichts zu speichern. Verglichen werden Slots (ohne
   ihre IDs), Serien, geschlossene Tage und von den Schedules Name, Kategorie, der Spot darin und
   ob sie in der Liste stehen (Creation History) – nicht, was das Löschen im SpotTool
   ändert (das bekommt der gespeicherte Stand gleich mit). */
const itemSig = i => `${i.spotId}:${i.day}:${i.slot}:${i.seriesId || 0}`;
const weekSig = (items, gone) => items.filter(i => !gone.has(i.spotId)).map(itemSig).sort().join('|');
const seriesSig = r => [r.id, r.spotId, r.days.join(), [...r.slots].sort((a, b) => a - b).join(), +r.start, +(r.end || 0), r.override ? 1 : 0, weeklySig(r.weekly)].join('/');

/* Schedules, die weder im Entwurf noch im gespeicherten Stand Slots haben,
   stehen nur in der Liste – neu dazu, andere Kategorie, wieder gelöscht: das
   gilt sofort, der gespeicherte Stand zieht mit. Zu speichern gibt es erst
   etwas, wenn sich im Calendar etwas ändert. */
function syncSavedList() {
  if (!savedSnap) return;
  const inSaved = new Set(savedSnap.series.map(r => r.spotId));
  savedSnap.weeks.forEach(([, items]) => items.forEach(i => inSaved.add(i.spotId)));
  const listOnly = new Map(spots.filter(s => !inSaved.has(s.id) && !entryPlaced(s)).map(s => [s.id, s]));
  const now = new Set(spots.map(s => s.id));
  const kept = [], last = [];
  savedSnap.spots.forEach(o => {
    const s = listOnly.get(o.id);
    listOnly.delete(o.id);
    if (s) (s.category === o.category ? kept : last).push({ ...s });
    else if (inSaved.has(o.id) || now.has(o.id)) kept.push(o);
  });
  const next = [...kept, ...last, ...[...listOnly.values()].map(s => ({ ...s }))];
  if (JSON.stringify(next) === JSON.stringify(savedSnap.spots)) return;
  savedSnap.spots = next;
  writeLocal(savedKey(currentStore.id), savedSnap);
  dirtyMemo = null;
}

const closedSig = closed => Object.entries(closed || {}).map(e => e.join('=')).sort().join('|');

function planDiffers() {
  const saved = savedSnap;
  if (closedSig(closedEdits) !== closedSig(saved.closed)) return true;
  const gone = new Set(spots.filter(sp => sp.retired).map(sp => sp.id));
  const savedSpots = new Map(saved.spots.map(sp => [sp.id, sp]));
  for (const sp of spots) {
    if (sp.retired) continue;
    const o = savedSpots.get(sp.id);
    if (!o) { if (sp.ready) return true; continue; }   /* dazugekommen und wieder gelöscht */
    if (o.retired) return true;
    if (o.category !== sp.category || entrySpot(o) !== entrySpot(sp) || entryName(o) !== entryName(sp) || o.ready !== sp.ready) return true;
  }
  const sig = list => list.filter(r => !gone.has(r.spotId)).map(seriesSig).sort().join('\n');
  if (sig(userSeries) !== sig(saved.series)) return true;
  for (const key of new Set([...weeks.keys(), ...savedWeekMap.keys()])) {
    let old = savedWeekMap.get(key);
    if (!old) {
      if (!savedGen.has(key)) savedGen.set(key, buildWeek(parseDate(key), saved.series, saved.spots));
      old = savedGen.get(key);
    }
    if (weekSig(weekItems(parseDate(key)), gone) !== weekSig(old, gone)) return true;
  }
  return false;
}

function planDirty() {
  if (dirtyMemo === null) dirtyMemo = !!savedSnap && planDiffers();
  return dirtyMemo;
}

/* Stores mit ungespeicherten Änderungen – auch die gerade nicht gewählten */
const unsavedStores = new Set(readLocal(UNSAVED_KEY, []));

/* Entwurf ablegen (nach jeder Änderung, kurz verzögert) */
function savePlan() {
  if (planDirty()) unsavedStores.add(currentStore.id); else unsavedStores.delete(currentStore.id);
  writeLocal(planKey(currentStore.id), { v: PLAN_VERSION, ...snapshotPlan(), savedRev, uids: { spotUid, itemUid, seriesUid, revUid } });
  writeLocal(UNSAVED_KEY, [...unsavedStores]);
}

/* den jetzigen Stand als gespeicherten festhalten */
function writeSaved() {
  const snap = { v: PLAN_VERSION, ...snapshotPlan() };
  writeLocal(savedKey(currentStore.id), snap);
  setSavedSnap(snap);
}

/* „Save“: der Entwurf gilt */
function commitPlan() {
  savedRev = planRev;
  clearTimeout(saveTimer);
  writeSaved();
  savePlan();
  emitPlanChange('saved');
}

/* „Discard“: zurück auf den gespeicherten Stand. Was über die Creation
   History in die Liste kam (syncSavedList) und im SpotTool Gelöschtes
   (retireSpot) stecken dort schon drin. Mit ⌘Z lässt sich das Verwerfen
   zurücknehmen. */
function discardPlan() {
  if (!planDirty() || !savedSnap) return false;
  recordUndo();
  planMuted = true;
  restorePlan(savedSnap);
  planRev = savedRev;
  planMuted = false;
  emitPlanChange('spots');
  emitPlanChange('week');
  emitPlanChange('saved');
  return true;
}

/* Datumsangaben aus dem Speicher wieder zu Dates */
function reviveSnapshot(data) {
  data.closed = data.closed || readLocal(closedKey(currentStore.id), {});
  data.series.forEach(r => { r.start = new Date(r.start); r.end = r.end ? new Date(r.end) : null; r.at = r.at ? new Date(r.at) : null; });
  data.weeks.forEach(([, items]) => items.forEach(i => { if (i.at) i.at = new Date(i.at); }));
  (data.buried || []).forEach(b => { if (b.item.at) b.item.at = new Date(b.item.at); });
}

function loadPlan() {
  const data = readLocal(planKey(currentStore.id), null);
  if (!data || data.v !== PLAN_VERSION) return false;
  try {
    reviveSnapshot(data);
    ({ spotUid, itemUid, seriesUid, revUid } = data.uids);
    savedRev = data.savedRev;
    restorePlan(data);
    return true;
  } catch {
    seedPlan(currentStore);           /* kaputt – Basisplan */
    return false;
  }
}

/* ---- Rolle (Account → Role): Master Viewer und Master Editor sehen alle Stores ---- */
{
  const saved = readLocal(ROLE_KEY, '') === 'head' ? 'master' : readLocal(ROLE_KEY, '');   /* früher „Master“ */
  currentRole = ROLES.some(x => x.value === saved) ? saved : 'editor';
}
const accessibleStores = () => (seesAllStores() ? STORES : [HOME_STORE]);
const storeUnsaved = id => (id === currentStore.id ? planDirty() : unsavedStores.has(id));
const unsavedList = () => accessibleStores().filter(s => storeUnsaved(s.id));
const anyUnsaved = () => unsavedList().length > 0;

/* Store öffnen: gespeicherter Entwurf bzw. Basisplan */
function openStore(store) {
  applyStore(store);
  writeLocal(STORE_KEY, store.id);
  planMuted = true;
  seedPlan(store);
  /* noch nie gespeichert: der Basisplan ist der gespeicherte Stand */
  const saved = readLocal(savedKey(store.id), null);
  try {
    if (!saved || saved.v !== PLAN_VERSION) throw new Error('none');
    reviveSnapshot(saved);
    setSavedSnap(saved);
  } catch { writeSaved(); }
  loadPlan();
  syncSavedList();
  planMuted = false;
}

/* anderer Store: der Entwurf des bisherigen bleibt liegen, wie er ist */
function switchStore(id) {
  const store = STORES.find(s => s.id === id);
  if (!store || store === currentStore) return;
  clearTimeout(saveTimer);
  savePlan();
  clearPlanHistory();
  openStore(store);
  emitPlanChange('store');
  emitPlanChange('spots');
  emitPlanChange('week');
}

function setRole(role) {
  currentRole = role;
  writeLocal(ROLE_KEY, role);
  if (!accessibleStores().includes(currentStore)) switchStore(HOME_STORE.id);
  emitPlanChange('access');
}

/* ---- Master: eine neue Serie in allen anderen Stores anlegen – dort
   ungespeichert wie jede Änderung. Fehlt der Spot in einem Store, kommt er
   mit Kategorie und Audio dazu. Liefert die Zahl der Stores. ---- */
function addSeriesToAllStores(spot, def) {
  const home = currentStore;
  clearTimeout(saveTimer);
  savePlan();
  planMuted = true;
  let n = 0;
  STORES.forEach(st => {
    if (st === home) return;
    openStore(st);
    const had = findSpot(spot.title);
    const sp = addSpot({ title: spot.title, category: spot.category, duration: spot.duration, source: spot.source });
    if (!had) { sp.audio = spot.audio; if (spot.name) sp.name = spot.name; }
    if (!sp.category) sp.category = spot.category;
    sp.ready = true;
    planRev = ++revUid;
    addSeries({ ...def, spotId: sp.id });
    savePlan();
    n++;
  });
  openStore(home);
  planMuted = false;
  emitPlanChange('dirty');
  return n;
}

/* ---- Save / Discard über alle Stores, die der User sieht (Master);
   die nicht geöffneten direkt im Speicher ---- */
function commitStoredPlan(id) {
  const data = readLocal(planKey(id), null);
  if (!data) return;
  data.savedRev = data.rev;
  writeLocal(planKey(id), data);
  const { savedRev, uids, ...snap } = data;
  writeLocal(savedKey(id), snap);
  unsavedStores.delete(id);
}

function discardStoredPlan(id) {
  const data = readLocal(planKey(id), null);
  const saved = readLocal(savedKey(id), null);
  if (!data || !saved || saved.v !== PLAN_VERSION) return;
  writeLocal(planKey(id), { ...saved, savedRev: saved.rev, uids: data.uids });
  unsavedStores.delete(id);
}

/* liefert die Zahl der betroffenen Stores */
function commitAll() {
  const list = unsavedList();
  list.forEach(st => { if (st !== currentStore) commitStoredPlan(st.id); });
  writeLocal(UNSAVED_KEY, [...unsavedStores]);
  if (planDirty()) commitPlan(); else emitPlanChange('saved');
  return list.length;
}

function discardAll() {
  const list = unsavedList();
  list.forEach(st => { if (st !== currentStore) discardStoredPlan(st.id); });
  writeLocal(UNSAVED_KEY, [...unsavedStores]);
  if (planDirty()) discardPlan(); else emitPlanChange('saved');
  return list.length;
}

try {
  if (new URLSearchParams(location.search).has('reset')) {
    Object.keys(localStorage).filter(k => k.startsWith(PLAN_KEY)).forEach(k => localStorage.removeItem(k));
    localStorage.removeItem(UNSAVED_KEY);
    unsavedStores.clear();
  }
  localStorage.removeItem(PLAN_KEY);  /* Stand von vor den Stores */
} catch { /* ohne Speicher */ }

openStore(accessibleStores().find(s => s.id === readLocal(STORE_KEY, HOME_STORE.id)) || HOME_STORE);
let saveTimer = null;
onPlanChange(() => { clearTimeout(saveTimer); saveTimer = setTimeout(savePlan, 150); });

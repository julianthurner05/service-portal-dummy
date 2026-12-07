/* ================================================================
   CHANNEL BUILDER – Branche, Teilbereich, Energie, Klangraum und
   Charakter ergeben live einen Channel (und den Steckbrief, vorerst
   ausgeblendet)
   ================================================================ */

/* ---- Modell: erste Setzungen aus dem Prototyp, alles noch zu kuratieren.
        Werte auf der kalibrierten Konzept-Skala (0 bis 1). ---- */

const CB_BRANCHEN = [
  { value: 'retail', label: 'Retail', icon: 'bag',
    teile: [
      { value: 'fashion',   label: 'Fashion',         icon: 'shirt' },
      { value: 'living',    label: 'Living / Design', icon: 'sofa' },
      { value: 'concept',   label: 'Concept Store',   icon: 'sparkles' },
      { value: 'food',      label: 'Lebensmittel',    icon: 'apple' },
      { value: 'fachmarkt', label: 'Fachmarkt',       icon: 'wrench' },
    ],
    flaechen: ['Boutique', 'Große Fläche'] },
  { value: 'gastro', label: 'Gastronomie', icon: 'utensils',
    teile: [
      { value: 'cafe',   label: 'Café / Bäckerei', icon: 'coffee' },
      { value: 'casual', label: 'Casual Dining',   icon: 'pizza' },
      { value: 'fine',   label: 'Fine Dining',     icon: 'wine' },
      { value: 'bar',    label: 'Bar / Cocktail',  icon: 'martini', bpm: 'bar' },
      { value: 'quick',  label: 'Quick Service',   icon: 'timer' },
    ] },
  { value: 'hotel', label: 'Hotellerie', icon: 'bed',
    teile: [
      { value: 'lobby',       label: 'Lobby / Empfang',   icon: 'concierge' },
      { value: 'fruehstueck', label: 'Frühstücksbereich', icon: 'egg' },
      { value: 'hotelbar',    label: 'Hotelbar',          icon: 'martini' },
      { value: 'restaurant',  label: 'Hotelrestaurant',   icon: 'chef-hat' },
      { value: 'spa',         label: 'Spa & Wellness',    icon: 'leaf', bpm: 'wellness' },
    ] },
];

/* Icons der Flächen (Retail) */
const CB_FLAECHEN_ICON = { 'Boutique': 'store', 'Große Fläche': 'warehouse' };

/* BPM-Korridore Low / Mid / High: ca. 20 BPM breit, ca. 5 BPM Überlappung,
   der ganze Block verschiebt sich je Teilbereich */
const CB_BPM = {
  standard: [[70, 95], [90, 115], [110, 130]],
  bar:      [[75, 100], [95, 120], [115, 135]],   // „leicht nach oben“ – hier +5 BPM (Annahme)
  wellness: [[60, 80], [75, 95], [90, 110]],
};

/* Default-Ranges der drei Energylevels aus dem Konzept */
const CB_LEVELS = [
  { dance: [0.3, 0.5], valence: [0.3, 0.6] },    // Low
  { dance: [0.5, 0.7], valence: [0.5, 0.75] },   // Mid
  { dance: [0.7, 0.9], valence: [0.65, 0.9] },   // High
];

/* Energie in fünf Stufen: Low, Mid und High wie im Konzept, die beiden
   Zwischenstufen liegen mit allen Werten genau dazwischen */
const CB_STUFEN = [
  { label: 'Low',      farbe: 'var(--level-low)' },
  { label: 'Low–Mid',  farbe: 'color-mix(in srgb, var(--level-low), var(--level-mid))' },
  { label: 'Mid',      farbe: 'var(--level-mid)' },
  { label: 'Mid–High', farbe: 'color-mix(in srgb, var(--level-mid), var(--level-high))' },
  { label: 'High',     farbe: 'var(--level-high)' },
];
const CB_STUFE_ABSTAND = 100 / (CB_STUFEN.length - 1);   // Rastpunkte 0, 25, 50, 75, 100

/* Mood-Raster: Zeile = Level (Danceability niedrig / mittel / hoch),
   Spalte = Valence niedrig / mittel / hoch */
const CB_RASTER = [
  [['melancholic', 'wistful', 'somber'], ['calm', 'serene', 'contemplative'], ['peaceful', 'tender', 'hopeful']],
  [['moody', 'brooding', 'tense'],       ['steady', 'focused', 'smooth'],    ['upbeat', 'cheerful', 'sunny']],
  [['intense', 'urgent', 'dark-energetic'], ['driving', 'confident', 'groovy'], ['euphoric', 'exuberant', 'celebratory']],
];
const CB_SPALTEN = ['links', 'mitte', 'rechts'];

/* Klangraum (das Briefing nennt keine Formeln – alles Annahmen):
   Danceability verschiebt die Danceability-Ranges um bis zu ± 0,1 und lenkt
   den Genre-Mix zu tanzbareren oder freieren Genres; Valenz verschiebt die
   Valence-Ranges um bis zu ± 0,1 und wählt die Raster-Spalte; Arousal rückt
   die Raster-Zeile um bis zu eine nach unten oder oben und den BPM-Korridor
   um bis zu ± 6 BPM */
const CB_DANCE   = { verschiebung: 0.1, min: 0.2, max: 0.95, gewicht: 0.5 };
const CB_VALENZ  = { verschiebung: 0.1, min: 0.3, max: 0.9 };
const CB_AROUSAL = { zeilen: 1, bpm: 6 };

/* Charakter als Spektren (links ↔ rechts). vintage ↔ futuristic ist zugleich
   die Modernitätsachse, auf der der Genre-Mix liegt */
const CB_SPEKTREN = [
  ['organic', 'polished'],
  ['natural', 'urban'],
  ['playful', 'elegant'],
  ['vintage', 'futuristic'],
];
const CB_MODERN = 3;   // Index von vintage ↔ futuristic
const CB_CHARAKTER_SCHWELLE = 0.3;   // ab 30 % Ausschlag zur Seite zählt ein Pol
const CB_CHARAKTER_MAX = 3;          // die stärksten drei werden Charakter-Moods

/* Genres: Position auf der Modernitätsachse (0 klassisch bis 1 jung), grobe
   Danceability (Annahme) und Freigabe je Branche */
const CB_GENRES = [
  { name: 'Riviera Jazz',               pos: 0.05, dance: 0.35, in: ['gastro', 'hotel'] },
  { name: 'Jahrzehnte / Oldies',        pos: 0.10, dance: 0.6,  in: ['retail', 'gastro'] },
  { name: 'Retro Soul',                 pos: 0.20, dance: 0.6,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Pop-Schlager',               pos: 0.28, dance: 0.65, in: ['retail', 'gastro'] },
  { name: 'Acoustic Singer-Songwriter', pos: 0.32, dance: 0.3,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Sunny Soft Rock',            pos: 0.38, dance: 0.45, in: ['retail', 'gastro'] },
  { name: 'Ambient Lounge',             pos: 0.42, dance: 0.25, in: ['gastro', 'hotel'] },
  { name: 'Uplift Folk Pop',            pos: 0.46, dance: 0.5,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Breakfast R&B',              pos: 0.50, dance: 0.55, in: ['gastro', 'hotel'] },
  { name: 'Balearic House Chillout',    pos: 0.56, dance: 0.6,  in: ['gastro', 'hotel'] },
  { name: 'Ibiza Electronic Lounge',    pos: 0.62, dance: 0.65, in: ['gastro', 'hotel'] },
  { name: 'Nu-Disco',                   pos: 0.64, dance: 0.75, in: ['retail', 'gastro'] },
  { name: 'Indie Funk',                 pos: 0.66, dance: 0.8,  in: ['retail', 'gastro'] },
  { name: 'Evening House',              pos: 0.72, dance: 0.8,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Upbeat Mainstream Pop',      pos: 0.78, dance: 0.75, in: ['retail', 'gastro'] },
  { name: 'Upbeat Afrobeats',           pos: 0.86, dance: 0.85, in: ['retail', 'gastro'] },
  { name: 'Reggaeton',                  pos: 0.95, dance: 0.9,  in: ['retail'] },
];

/* sichtbar bis 0,22 Abstand zum Reglerwert – daraus wird der Mix gebildet */
const CB_FENSTER = 0.22;

/* Genre-Mix aus den nächstgelegenen sichtbaren Genres; die Gewichte für
   weniger als drei sichtbare Genres sind eine Annahme */
const CB_MIX = { 3: [40, 30, 30], 2: [60, 40], 1: [100] };

/* Ergebnis-Channel, PROVISORISCH: Dummy-Tracks aus Genre-Mix und BPM-Korridor */
const CB_TRACKS = 10;
const CB_TITEL = [
  ['Velvet', 'Golden', 'Slow', 'Silver', 'Late', 'Soft', 'Bright', 'Paper', 'Coastal', 'Midnight', 'Morning', 'Copper'],
  ['Hours', 'Avenue', 'Light', 'Motion', 'Garden', 'Window', 'Tide', 'Echoes', 'Summer', 'Lines', 'Bloom', 'Drive'],
];

/* ---- Zustand ---- */
const cb = {
  branche: null, teil: null, flaeche: null,
  energie: 50, dance: 50, valenz: 50, arousal: 50,
  spektren: CB_SPEKTREN.map(() => 50),   // 50 = neutral
  name: '',                              // leer: der Name ergibt sich von selbst
};

/* ---- Helfer ---- */
const cbClamp = (v, a, b) => Math.min(Math.max(v, a), b);
const cbKomma = v => v.toFixed(2).replace('.', ',');
const cbVonBis = ([a, b]) => `${cbKomma(a)}–${cbKomma(b)}`;
const cbGross = s => s.charAt(0).toUpperCase() + s.slice(1);

/* stabiler Hash (FNV-1a mit Durchmischung) – gleiche Eingabe, gleicher Dummy-Track */
function cbHash(s) {
  let h = 2166136261;
  for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507);
  h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/* ---- Ableitungen ---- */
const cbStufe = () => Math.round(cb.energie / CB_STUFE_ABSTAND);   // 0 … 4

/* Lage einer Stufe zwischen den drei Grundlevels: 0, 0,5, 1, 1,5, 2 */
const cbLage = i => i * (CB_LEVELS.length - 1) / (CB_STUFEN.length - 1);

/* Range einer Stufe aus den drei Grundlevels, Zwischenstufen gemittelt */
function cbZwischen(ranges, i) {
  const p = cbLage(i), lo = Math.floor(p), hi = Math.ceil(p), k = p - lo;
  return ranges[lo].map((v, j) => v + (ranges[hi][j] - v) * k);
}

/* Lage 0 … 2 → eine Zeile oder Spalte, dazwischen die beiden Nachbarn */
function cbBand(p) {
  const lo = Math.floor(p), rest = p - lo;
  if (rest < 0.25) return [lo];
  if (rest > 0.75) return [lo + 1];
  return [lo, lo + 1];
}

/* Raster-Zeilen einer Stufe: Arousal rückt sie um bis zu eine nach unten
   oder oben; Zwischenstufen liegen wie bisher auf den beiden Nachbarn */
const cbZeilen = i => cbBand(cbClamp(cbLage(i) + (cb.arousal / 50 - 1) * CB_AROUSAL.zeilen, 0, CB_LEVELS.length - 1));

/* Valenz 0 … 100 → Spalte links / mitte / rechts, dazwischen „mitte bis rechts“ */
const cbSpalten = () => cbBand(cb.valenz / 50);

/* zwei Affekt-Moods: aus einer Zelle die ersten beiden, über zwei Zellen je
   der erste, über vier Zellen die Diagonale */
function cbMoods(i) {
  const zeilen = cbZeilen(i), spalten = cbSpalten();
  if (zeilen.length === 1 && spalten.length === 1) return CB_RASTER[zeilen[0]][spalten[0]].slice(0, 2);
  if (zeilen.length === 1) return spalten.map(s => CB_RASTER[zeilen[0]][s][0]);
  if (spalten.length === 1) return zeilen.map(z => CB_RASTER[z][spalten[0]][0]);
  return zeilen.map((z, k) => CB_RASTER[z][spalten[k]][0]);
}

function cbDance(i) {
  const shift = (cb.dance / 50 - 1) * CB_DANCE.verschiebung;
  return cbZwischen(CB_LEVELS.map(l => l.dance), i)
    .map(v => cbClamp(v + shift, CB_DANCE.min, CB_DANCE.max));
}

function cbValence(i) {
  const shift = (cb.valenz / 50 - 1) * CB_VALENZ.verschiebung;
  return cbZwischen(CB_LEVELS.map(l => l.valence), i)
    .map(v => cbClamp(v + shift, CB_VALENZ.min, CB_VALENZ.max));
}

function cbBpm(i) {
  const shift = Math.round((cb.arousal / 50 - 1) * CB_AROUSAL.bpm);
  return cbZwischen(CB_BPM[cb.teil?.bpm || 'standard'], i).map(v => Math.round(v) + shift);
}

/* Charakter-Moods: die stärksten Ausschläge aus den Spektren */
function cbCharakter() {
  const kandidaten = [];
  cb.spektren.forEach((wert, i) => {
    const [links, rechts] = CB_SPEKTREN[i];
    const a = (wert - 50) / 50;
    if (a < 0) kandidaten.push({ tag: links, staerke: -a });
    if (a > 0) kandidaten.push({ tag: rechts, staerke: a });
  });
  return kandidaten
    .filter(k => k.staerke >= CB_CHARAKTER_SCHWELLE - 1e-9)
    .sort((a, b) => b.staerke - a.staerke)
    .slice(0, CB_CHARAKTER_MAX)
    .map(k => k.tag);
}

/* Genre-Mix: Freigabe durch die Branche, sichtbar im Fenster der Modernität
   (vintage ↔ futuristic); davon die drei nächsten, wobei Danceability mit
   halbem Gewicht zu tanzbareren oder freieren Genres lenkt */
function cbMix() {
  if (!cb.branche) return [];
  const m = cb.spektren[CB_MODERN] / 100;
  const ziel = CB_DANCE.min + (CB_DANCE.max - CB_DANCE.min) * cb.dance / 100;
  const nah = CB_GENRES
    .filter(g => g.in.includes(cb.branche.value))
    .map(g => {
      const d = Math.abs(g.pos - m) - 1e-9;   // 0,64 − 0,42 zählt als genau 0,22
      return { name: g.name, d, rang: d + CB_DANCE.gewicht * Math.abs(g.dance - ziel) };
    })
    .filter(g => g.d <= CB_FENSTER)
    .sort((a, b) => a.rang - b.rang)
    .slice(0, 3);
  const gewichte = CB_MIX[nah.length] || [];
  return nah.map((g, i) => ({ name: g.name, anteil: gewichte[i] }));
}

/* Dummy-Tracks: Genres nach Gewicht verzahnt, BPM im Korridor der Stufe */
function cbTracks(mix, bpm) {
  const anzahl = mix.map(m => Math.round(m.anteil / 100 * CB_TRACKS));
  const folge = [];
  for (let runde = 0; folge.length < CB_TRACKS && mix.length; runde++) {
    mix.forEach((m, i) => { if (runde < anzahl[i] && folge.length < CB_TRACKS) folge.push(m.name); });
    if (runde > CB_TRACKS) break;
  }
  return folge.map((genre, i) => {
    const h = cbHash(`${genre}${i}`);
    return {
      titel: `${CB_TITEL[0][h % CB_TITEL[0].length]} ${CB_TITEL[1][(h >>> 4) % CB_TITEL[1].length]}`,
      genre,
      bpm: bpm[0] + (h >>> 8) % (bpm[1] - bpm[0] + 1),
      dauer: 170 + (h >>> 12) % 80,   // 2:50 bis 4:09
    };
  });
}

/* ---- Ansicht ---- */
const $cb = id => document.getElementById(id);
const cbBranchenEl   = $cb('cb-branchen');
const cbOrtMore      = $cb('cb-ort-more');
const cbMore         = $cb('cb-more');
const cbTeileEl      = $cb('cb-teilbereiche');
const cbFlaecheWrap  = $cb('cb-flaeche');
const cbFlaechenEl   = $cb('cb-flaechen');
const cbEnergie      = $cb('cb-energie');
const cbEnergiePill  = $cb('cb-energie-pill');
const cbStufenEl     = $cb('cb-stufen');
const cbDanceEl      = $cb('cb-dance');
const cbValenzEl     = $cb('cb-valenz');
const cbArousalEl    = $cb('cb-arousal');
const cbNameEl       = $cb('cb-channel-name');
const cbCharakterEl  = $cb('cb-charakter');
const cbView         = document.querySelector('.cb-view');
const cbChannel      = $cb('cb-channel');

/* Pill-Regler: --p (0 … 1) steuert Füllung und Griff */
const cbSetzePill = (input, wert) => input.closest('.cb-pill').style.setProperty('--p', wert / 100);

function cbButton(cls, html, onClick) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = cls;
  el.innerHTML = html;
  el.addEventListener('click', onClick);
  return el;
}

const cbMarkiere = (wrap, aktiv) => wrap.querySelectorAll('button').forEach(b => {
  const on = b.dataset.value === aktiv;
  b.classList.toggle('is-active', on);
  b.setAttribute('aria-pressed', String(on));
});

/* Branche */
CB_BRANCHEN.forEach(b => {
  const el = cbButton('tile', `${icon(b.icon)}<span class="tile__text"><span class="tile__label">${b.label}</span></span>`, () => cbWaehleBranche(b));
  el.dataset.value = b.value;
  el.setAttribute('aria-pressed', 'false');
  cbBranchenEl.appendChild(el);
});

function cbWaehleBranche(b) {
  if (cb.branche === b) return;
  const erste = !cb.branche;
  cb.branche = b;
  cb.teil = null;
  cb.flaeche = null;
  cbMarkiere(cbBranchenEl, b.value);

  /* Teilbereich (+ Fläche bei Retail): kleine Kacheln mit Icon */
  cbTeileEl.innerHTML = '';
  b.teile.forEach(t => {
    const el = cbButton('cb-option', `${icon(t.icon)}<span>${escapeHtml(t.label)}</span>`, () => {
      cb.teil = t;
      cbMarkiere(cbTeileEl, t.value);
      cbUpdate();
    });
    el.dataset.value = t.value;
    cbTeileEl.appendChild(el);
  });

  cbFlaecheWrap.hidden = !b.flaechen;
  cbFlaechenEl.innerHTML = '';
  (b.flaechen || []).forEach(f => {
    const el = cbButton('cb-option', `${icon(CB_FLAECHEN_ICON[f])}<span>${escapeHtml(f)}</span>`, () => {
      cb.flaeche = cb.flaeche === f ? null : f;   // optional: erneut klicken nimmt sie raus
      cbMarkiere(cbFlaechenEl, cb.flaeche);
      cbUpdate();
    });
    el.dataset.value = f;
    cbFlaechenEl.appendChild(el);
  });

  if (erste) { setCollapse(cbOrtMore, true); setCollapse(cbMore, true); }
  cbUpdate();
}

/* Energie rastet beim Loslassen auf eine der fünf Stufen ein; unter der
   Bahn die Stufen-Namen zum Anklicken */
CB_STUFEN.forEach((s, i) => {
  const x = i / (CB_STUFEN.length - 1);
  const name = cbButton('cb-stufe', s.label, () => cbFahreEnergie(i * CB_STUFE_ABSTAND));
  name.tabIndex = -1;   /* per Tastatur geht es über den Regler selbst */
  name.style.setProperty('--x', x);
  cbStufenEl.appendChild(name);
});

let cbEnergieAnim = null;

function cbFahreEnergie(ziel) {
  cancelAnimationFrame(cbEnergieAnim);
  const von = +cbEnergie.value, t0 = performance.now(), dauer = 220;
  const schritt = jetzt => {
    const k = Math.min((jetzt - t0) / dauer, 1);
    cbEnergie.value = von + (ziel - von) * (1 - (1 - k) ** 3);
    cb.energie = +cbEnergie.value;
    cbUpdate();
    if (k < 1) cbEnergieAnim = requestAnimationFrame(schritt);
  };
  cbEnergieAnim = requestAnimationFrame(schritt);
}

cbEnergie.addEventListener('input', () => {
  cancelAnimationFrame(cbEnergieAnim);
  cb.energie = +cbEnergie.value;
  cbUpdate();
});
cbEnergie.addEventListener('change', () => cbFahreEnergie(cbStufe() * CB_STUFE_ABSTAND));

/* Tastatur springt direkt von Stufe zu Stufe */
cbEnergie.addEventListener('keydown', e => {
  const letzte = CB_STUFEN.length - 1;
  const schritt = { ArrowLeft: -1, ArrowDown: -1, PageDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1, Home: -letzte, End: letzte }[e.key];
  if (schritt === undefined) return;
  e.preventDefault();
  cbFahreEnergie(cbClamp(cbStufe() + schritt, 0, letzte) * CB_STUFE_ABSTAND);
});

cbDanceEl.addEventListener('input', () => { cb.dance = +cbDanceEl.value; cbUpdate(); });
cbValenzEl.addEventListener('input', () => { cb.valenz = +cbValenzEl.value; cbUpdate(); });
cbArousalEl.addEventListener('input', () => { cb.arousal = +cbArousalEl.value; cbUpdate(); });

/* Name des Channels: frei überschreibbar; wird das Feld geleert, gilt wieder
   der automatische Name (Ort · Mood). Enter übernimmt, Escape verwirft */
let cbNameVorher = '';
cbNameEl.addEventListener('focus', () => { cbNameVorher = cb.name; });
cbNameEl.addEventListener('input', () => { cb.name = cbNameEl.value.trim(); cbUpdate(); });
cbNameEl.addEventListener('keydown', e => {
  if (e.key !== 'Escape' && e.key !== 'Enter') return;
  if (e.key === 'Escape') cb.name = cbNameVorher;
  cbNameEl.blur();
  cbUpdate();
});
cbNameEl.addEventListener('blur', () => cbUpdate());

/* Charakter-Spektren: Gegensatzpaare als Pill-Regler, die Pole stehen im Feld */
CB_SPEKTREN.forEach(([links, rechts], i) => {
  const row = document.createElement('div');
  row.className = 'cb-pill cb-pill--bipolar';
  row.innerHTML = `
    <span class="cb-pill__fill"></span>
    <span class="cb-pill__pol" data-tag="${links}">${links}</span>
    <span class="cb-pill__pol cb-pill__pol--rechts" data-tag="${rechts}">${rechts}</span>
    <span class="cb-pill__thumb"></span>
    <input class="cb-pill__input" type="range" min="0" max="100" step="any" value="50" aria-label="${links} bis ${rechts}">`;
  row.querySelector('input').addEventListener('input', e => { cb.spektren[i] = +e.target.value; cbUpdate(); });
  cbCharakterEl.appendChild(row);
});

/* Gegensatzpaare: die Bahn endet vor der Schrift. Die breiteste Beschriftung
   einer Karte gibt als --pol-w den Abstand vor, links und rechts gleich.
   Gemessen wird, sobald die Beschriftungen sichtbar sind oder die Schrift lädt */
const cbPolBreite = new ResizeObserver(() => {
  document.querySelectorAll('.cb-card').forEach(card => {
    const breite = Math.max(0, ...[...card.querySelectorAll('.cb-pill__pol')]
      .map(p => Math.ceil(p.getBoundingClientRect().width)));
    if (breite) card.style.setProperty('--pol-w', `${breite}px`);
  });
});
document.querySelectorAll('.cb-pill__pol').forEach(p => cbPolBreite.observe(p));

/* rechts: der Channel – Dummy-Vorhören, Details aufklappbar */
const cbPlayer = createPlayer({ playBtn: $cb('cb-play'), slider: $cb('cb-slider'), timeEl: $cb('cb-time'), duration: 30 });

const cbDetailsToggle = $cb('cb-details-toggle');
cbDetailsToggle.addEventListener('click', () => {
  const open = cbDetailsToggle.getAttribute('aria-expanded') !== 'true';
  cbDetailsToggle.setAttribute('aria-expanded', String(open));
  setCollapse($cb('cb-details'), open);
});

/* Steckbrief (ausgeblendet): Level-Zeilen einmal aufbauen, danach nur Werte setzen */
const CB_WERTE = [
  { label: 'Danceability', wert: i => cbVonBis(cbDance(i)) },
  { label: 'Valence',      wert: i => cbVonBis(cbValence(i)) },
  { label: 'BPM',          wert: i => cbBpm(i).join('–') },
];

$cb('cb-levels').innerHTML =
  `<div class="cb-lvl cb-lvl--head"><span></span>${CB_WERTE.map(w => `<span>${w.label}</span>`).join('')}</div>` +
  CB_STUFEN.map((s, i) => `
    <div class="cb-lvl" data-level="${i}">
      <span class="cb-lvl__name"><span class="cb-dot" style="background:${s.farbe}"></span>${s.label}</span>
      ${CB_WERTE.map((_, k) => `<span data-wert="${k}"></span>`).join('')}
      <span class="cb-lvl__moods"></span>
    </div>`).join('');

const cbTag = t => `<span class="cb-tag">${escapeHtml(t)}</span>`;
const cbLeer = '<span class="cb-empty">–</span>';
const cbDauer = s => `${Math.floor(s / 60)}:${pad2(s % 60)}`;

function cbUpdate() {
  const stufe = cbStufe();
  const s = CB_STUFEN[stufe];
  const mix = cbMix();
  const charakter = cbCharakter();
  const bpm = cbBpm(stufe);

  /* Regler: Füllung und Griff aus dem Zustand, Energie in der Farbe der Stufe */
  cbSetzePill(cbEnergie, cb.energie);
  cbSetzePill(cbDanceEl, cb.dance);
  cbSetzePill(cbValenzEl, cb.valenz);
  cbSetzePill(cbArousalEl, cb.arousal);
  cbCharakterEl.querySelectorAll('.cb-pill__input').forEach((el, i) => cbSetzePill(el, cb.spektren[i]));
  cbEnergiePill.style.setProperty('--stufe', s.farbe);
  cbStufenEl.querySelectorAll('.cb-stufe').forEach((el, i) => el.classList.toggle('is-active', i === stufe));
  cbEnergie.setAttribute('aria-valuetext', s.label);

  /* Pole leuchten, wenn sie einen Charakter-Mood liefern */
  cbView.querySelectorAll('[data-tag]').forEach(p => p.classList.toggle('is-on', charakter.includes(p.dataset.tag)));

  /* Name und Herkunft (für Channel und Steckbrief); ohne eigenen Namen
     Ort · stärkster Mood */
  const ort = cb.teil?.label || cb.branche?.label;
  const tag = charakter[0] || cbMoods(stufe)[0];
  const autoName = ort ? `${ort} · ${cbGross(tag)}` : '–';
  const name = cb.name || autoName;
  const herkunft = [cb.branche?.label, cb.teil?.label, cb.flaeche].filter(Boolean).join(' · ');
  const genresHtml = mix.length ? mix.map(m => cbTag(`${m.anteil} % ${m.name}`)).join('') : cbLeer;
  const charakterHtml = charakter.length ? charakter.map(cbTag).join('') : cbLeer;

  /* Channel */
  cbChannel.classList.toggle('is-empty', !cb.branche);
  cbNameEl.placeholder = autoName;
  if (document.activeElement !== cbNameEl) cbNameEl.value = name;   /* beim Tippen nicht dazwischenfunken */
  $cb('cb-channel-meta').textContent = herkunft;
  $cb('cb-cover').style.setProperty('--cover', s.farbe);
  $cb('cb-channel-genres').innerHTML = genresHtml;
  $cb('cb-channel-moods').innerHTML = charakterHtml;
  $cb('cb-channel-energie').innerHTML = `<span class="cb-dot" style="background:${s.farbe}"></span>${s.label}`;
  $cb('cb-channel-bpm').textContent = bpm.join('–');
  $cb('cb-tracks').innerHTML = cbTracks(mix, bpm).map((t, i) => `
    <li class="cb-track">
      <span class="cb-track__nr">${pad2(i + 1)}</span>
      <span class="cb-track__title">${escapeHtml(t.titel)}<span class="cb-track__genre">${escapeHtml(t.genre)}</span></span>
      <span class="cb-track__bpm">${t.bpm} BPM</span>
      <span class="cb-track__dauer">${cbDauer(t.dauer)}</span>
    </li>`).join('');

  /* Steckbrief */
  $cb('cb-name').textContent = name;
  $cb('cb-where').textContent = herkunft;
  $cb('cb-where').hidden = !cb.branche;
  $cb('cb-mix').innerHTML = mix.length
    ? mix.map(m => `<div class="cb-mix__row"><span class="cb-mix__pct">${m.anteil} %</span><span>${escapeHtml(m.name)}</span></div>`).join('')
    : cbLeer;
  $cb('cb-moods').innerHTML = charakterHtml;
  $cb('cb-spalte').textContent = cbSpalten().map(sp => CB_SPALTEN[sp]).join(' bis ');
  $cb('cb-levels').querySelectorAll('.cb-lvl[data-level]').forEach(row => {
    const i = +row.dataset.level;
    row.classList.toggle('is-active', i === stufe);
    row.querySelectorAll('[data-wert]').forEach(c => { c.textContent = CB_WERTE[+c.dataset.wert].wert(i); });
    row.querySelector('.cb-lvl__moods').textContent = cbMoods(i).join(', ');
  });

  cbSyncSave();
}

/* ---- Speichern: der Channel bleibt im Browser und ist beim nächsten Öffnen
        wieder da. Bis zur nächsten Änderung steht am Knopf „Gespeichert“;
        Ungespeichertes zeigt der Menüpunkt mit einem Punkt ---- */
const CB_KEY = 'sounddna-channel';
const cbSaveBtn = $cb('cb-save');
const cbStand = () => JSON.stringify({
  branche: cb.branche?.value ?? null, teil: cb.teil?.value ?? null, flaeche: cb.flaeche, name: cb.name,
  energie: cbStufe(), dance: Math.round(cb.dance), valenz: Math.round(cb.valenz), arousal: Math.round(cb.arousal),
  spektren: cb.spektren.map(Math.round),   /* die Regler laufen stufenlos, gespeichert wird ganzzahlig */
});
let cbGespeichert = null;
try { cbGespeichert = localStorage.getItem(CB_KEY); } catch { /* privat – dann ohne */ }

function cbSyncSave() {
  const offen = Boolean(cb.branche) && cbStand() !== cbGespeichert;
  const gespeichert = Boolean(cb.branche) && !offen;
  cbSaveBtn.classList.toggle('is-saved', gespeichert);
  cbSaveBtn.disabled = !offen;
  cbSaveBtn.querySelector('span').textContent = gespeichert ? 'Gespeichert' : 'Channel speichern';
  setDraftDot('channel', offen);
}

cbSaveBtn.addEventListener('click', () => {
  cbGespeichert = cbStand();
  try { localStorage.setItem(CB_KEY, cbGespeichert); } catch { /* privat – dann nur bis zum Neuladen */ }
  cbSyncSave();
  showToast('success', 'Channel gespeichert.');
});

/* gespeicherten Channel beim Laden wieder einstellen */
function cbLade() {
  let s = null;
  try { s = JSON.parse(cbGespeichert); } catch { /* kaputt – dann leer */ }
  const b = s && CB_BRANCHEN.find(x => x.value === s.branche);
  if (!b) return;
  cbWaehleBranche(b);
  const t = b.teile.find(x => x.value === s.teil);
  if (t) { cb.teil = t; cbMarkiere(cbTeileEl, t.value); }
  if ((b.flaechen || []).includes(s.flaeche)) { cb.flaeche = s.flaeche; cbMarkiere(cbFlaechenEl, s.flaeche); }
  cb.energie = cbClamp(s.energie ?? 2, 0, CB_STUFEN.length - 1) * CB_STUFE_ABSTAND;
  cb.dance = s.dance ?? 50;
  cb.valenz = s.valenz ?? s.stimmung ?? 50;   /* ältere Stände: Stimmung */
  cb.arousal = s.arousal ?? 50;
  cb.name = typeof s.name === 'string' ? s.name.slice(0, 40) : '';
  cbEnergie.value = cb.energie;
  cbDanceEl.value = cb.dance;
  cbValenzEl.value = cb.valenz;
  cbArousalEl.value = cb.arousal;
  /* ältere Stände: Modernität war ein eigener Regler, jetzt vintage ↔ futuristic */
  cbCharakterEl.querySelectorAll('.cb-pill__input').forEach((el, i) => {
    cb.spektren[i] = s.spektren?.[i] ?? (i === CB_MODERN ? s.modern : undefined) ?? 50;
    el.value = cb.spektren[i];
  });
  cbGespeichert = cbStand();   /* in der aktuellen Form, sonst gälte ein älterer Stand als ungespeichert */
}

cbLade();
cbUpdate();

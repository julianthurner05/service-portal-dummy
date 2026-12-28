/* ================================================================
   CHANNEL BUILDER – Branche, Teilbereich und sechs Regler ergeben live
   einen Channel (und den Steckbrief, vorerst ausgeblendet)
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
/* Trennstellen für lange Namen in den schmalen Kacheln (weiches Trennzeichen,
   unsichtbar, solange das Wort in die Zeile passt) */
const CB_TRENNUNG = { 'Frühstücksbereich': 'Frühstücks\u00ADbereich', 'Hotelrestaurant': 'Hotel\u00ADrestaurant', 'Lebensmittel': 'Lebens\u00ADmittel' };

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

/* Mood-Raster: Zeile = Level (Danceability niedrig / mittel / hoch),
   Spalte = Valence niedrig / mittel / hoch */
const CB_RASTER = [
  [['melancholic', 'wistful', 'somber'], ['calm', 'serene', 'contemplative'], ['peaceful', 'tender', 'hopeful']],
  [['moody', 'brooding', 'tense'],       ['steady', 'focused', 'smooth'],    ['upbeat', 'cheerful', 'sunny']],
  [['intense', 'urgent', 'dark-energetic'], ['driving', 'confident', 'groovy'], ['euphoric', 'exuberant', 'celebratory']],
];
const CB_SPALTEN = ['links', 'mitte', 'rechts'];

/* Die sechs Regler, je fünf Stufen (0, 25, 50, 75, 100 auf der Skala).
   Energie füllt sich von links, die anderen sind Gegensatzpaare mit der
   Mitte als neutral. Was sie bewirken (das Briefing nennt keine Formeln –
   alles Annahmen): Energie wählt Raster-Zeile, Ranges und BPM-Korridor;
   Beat verschiebt die Danceability-Ranges um bis zu ± 0,1 und lenkt den
   Genre-Mix zu tanzbareren oder freieren Genres; Stimmung verschiebt die
   Valence-Ranges um bis zu ± 0,1 und wählt die Raster-Spalte; Klangbild
   lenkt den Mix zu akustischen oder elektronischen Genres; Zielgruppe ist
   die Achse, auf der die Genres liegen; Klangbild und Positionierung liefern die
   Charakter-Moods */
const CB_REGLER = [
  { key: 'energie',    label: 'Energie',    pole: ['Low Tempo', 'High Tempo'] },
  { key: 'beat',       label: 'Beat',       pole: ['Atmosphärisch', 'Rhythmisch'], bipolar: true },
  { key: 'stimmung',   label: 'Stimmung',   pole: ['Ernst', 'Heiter'],             bipolar: true },
  { key: 'klangbild',  label: 'Klangbild',  pole: ['Akustisch', 'Elektronisch'],   bipolar: true, charakter: true },
  { key: 'zielgruppe', label: 'Zielgruppe', pole: ['Erwachsen', 'Jugendlich'],     bipolar: true },
  { key: 'positionierung', label: 'Positionierung', pole: ['Exklusiv', 'Zugänglich'], bipolar: true, charakter: true },
];
const CB_RAST = 25;                 // Abstand der Stufen
const CB_LETZTE = 100 / CB_RAST;    // Stufen 0 … 4
const CB_MAGNET = 0.35;             // so viel vom halben Abstand hält eine Stufe den Griff fest
const CB_LINEAL = 32;               // Striche-Abstände auf der Bahn, jeder achte ist eine Stufe
const CB_STRICH = { von: 0.07, bis: 1, kurve: 3, stufe: 0.14 };   // Helligkeit der Striche: weit weg … am Griff; Kurve des Abfalls; Stufen-Striche nie blasser als
const CB_POL    = { von: 0.25, bis: 0.9, kurve: 2 };                // Helligkeit der Pole: Griff am anderen Ende … am Pol

const CB_DANCE  = { verschiebung: 0.1, min: 0.2, max: 0.95, gewicht: 0.5 };
const CB_VALENZ = { verschiebung: 0.1, min: 0.3, max: 0.9 };
const CB_KLANG  = { gewicht: 0.5 };
const CB_CHARAKTER_SCHWELLE = 0.3;   // ab 30 % Ausschlag zur Seite zählt ein Pol

/* Genres: Position auf der Zielgruppen-Achse (0 erwachsen bis 1 jugendlich),
   grobe Danceability und Elektronik-Anteil (Annahmen) und Freigabe je Branche */
const CB_GENRES = [
  { name: 'Riviera Jazz',               pos: 0.05, dance: 0.35, elektro: 0.05, in: ['gastro', 'hotel'] },
  { name: 'Jahrzehnte / Oldies',        pos: 0.10, dance: 0.6,  elektro: 0.15, in: ['retail', 'gastro'] },
  { name: 'Retro Soul',                 pos: 0.20, dance: 0.6,  elektro: 0.2,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Pop-Schlager',               pos: 0.28, dance: 0.65, elektro: 0.55, in: ['retail', 'gastro'] },
  { name: 'Acoustic Singer-Songwriter', pos: 0.32, dance: 0.3,  elektro: 0.0,  in: ['retail', 'gastro', 'hotel'] },
  { name: 'Sunny Soft Rock',            pos: 0.38, dance: 0.45, elektro: 0.15, in: ['retail', 'gastro'] },
  { name: 'Ambient Lounge',             pos: 0.42, dance: 0.25, elektro: 0.7,  in: ['gastro', 'hotel'] },
  { name: 'Uplift Folk Pop',            pos: 0.46, dance: 0.5,  elektro: 0.25, in: ['retail', 'gastro', 'hotel'] },
  { name: 'Breakfast R&B',              pos: 0.50, dance: 0.55, elektro: 0.45, in: ['gastro', 'hotel'] },
  { name: 'Balearic House Chillout',    pos: 0.56, dance: 0.6,  elektro: 0.85, in: ['gastro', 'hotel'] },
  { name: 'Ibiza Electronic Lounge',    pos: 0.62, dance: 0.65, elektro: 0.9,  in: ['gastro', 'hotel'] },
  { name: 'Nu-Disco',                   pos: 0.64, dance: 0.75, elektro: 0.8,  in: ['retail', 'gastro'] },
  { name: 'Indie Funk',                 pos: 0.66, dance: 0.8,  elektro: 0.35, in: ['retail', 'gastro'] },
  { name: 'Evening House',              pos: 0.72, dance: 0.8,  elektro: 0.95, in: ['retail', 'gastro', 'hotel'] },
  { name: 'Upbeat Mainstream Pop',      pos: 0.78, dance: 0.75, elektro: 0.7,  in: ['retail', 'gastro'] },
  { name: 'Upbeat Afrobeats',           pos: 0.86, dance: 0.85, elektro: 0.6,  in: ['retail', 'gastro'] },
  { name: 'Reggaeton',                  pos: 0.95, dance: 0.9,  elektro: 0.75, in: ['retail'] },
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
  energie: 50, beat: 50, stimmung: 50, klangbild: 50, zielgruppe: 50, positionierung: 50,   // 0 … 100, 50 = Mitte
  name: '',                              // leer: der Name ergibt sich von selbst
  id: null,                              // der geöffnete gespeicherte Channel, null: neu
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
/* Stufe eines Reglers (0 … 4) und ihr Wert (0, 25 … 100); beim Ziehen gilt
   die nächste Stufe */
const cbStufeVon = v => Math.round(v / CB_RAST);
const cbWert = key => cbStufeVon(cb[key]) * CB_RAST;
const cbStufe = () => cbStufeVon(cb.energie);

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

/* Raster-Zeilen einer Energiestufe; Zwischenstufen liegen auf den beiden Nachbarn */
const cbZeilen = i => cbBand(cbLage(i));

/* Stimmung → Spalte links / mitte / rechts, dazwischen „mitte bis rechts“ */
const cbSpalten = () => cbBand(cbWert('stimmung') / 50);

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
  const shift = (cbWert('beat') / 50 - 1) * CB_DANCE.verschiebung;
  return cbZwischen(CB_LEVELS.map(l => l.dance), i)
    .map(v => cbClamp(v + shift, CB_DANCE.min, CB_DANCE.max));
}

function cbValence(i) {
  const shift = (cbWert('stimmung') / 50 - 1) * CB_VALENZ.verschiebung;
  return cbZwischen(CB_LEVELS.map(l => l.valence), i)
    .map(v => cbClamp(v + shift, CB_VALENZ.min, CB_VALENZ.max));
}

const cbBpm = i => cbZwischen(CB_BPM[cb.teil?.bpm || 'standard'], i).map(Math.round);

/* Charakter-Moods: die Pole von Klangbild und Positionierung, wenn sie zur Seite
   ausschlagen; der stärkere zuerst */
function cbCharakter() {
  return CB_REGLER
    .filter(r => r.charakter)
    .map(r => {
      const a = (cbWert(r.key) - 50) / 50;
      return { tag: r.pole[a < 0 ? 0 : 1], staerke: Math.abs(a) };
    })
    .filter(k => k.staerke >= CB_CHARAKTER_SCHWELLE)
    .sort((a, b) => b.staerke - a.staerke)
    .map(k => k.tag);
}

/* Genre-Mix: Freigabe durch die Branche, sichtbar im Fenster der Zielgruppe;
   davon die drei nächsten, wobei Beat und Klangbild mit halbem Gewicht zu
   tanzbareren oder freieren und zu akustischen oder elektronischen Genres
   lenken */
function cbMix() {
  if (!cb.branche) return [];
  const m = cbWert('zielgruppe') / 100;
  const tanz = CB_DANCE.min + (CB_DANCE.max - CB_DANCE.min) * cbWert('beat') / 100;
  const elektro = cbWert('klangbild') / 100;
  const nah = CB_GENRES
    .filter(g => g.in.includes(cb.branche.value))
    .map(g => {
      const d = Math.abs(g.pos - m) - 1e-9;   // 0,64 − 0,42 zählt als genau 0,22
      const rang = d + CB_DANCE.gewicht * Math.abs(g.dance - tanz) + CB_KLANG.gewicht * Math.abs(g.elektro - elektro);
      return { name: g.name, d, rang };
    })
    .filter(g => g.d <= CB_FENSTER)
    .sort((a, b) => a.rang - b.rang)
    .slice(0, 3);
  const gewichte = CB_MIX[nah.length] || [];
  return nah.map((g, i) => ({ name: g.name, anteil: gewichte[i] }));
}

/* der Channel entsteht erst, wenn beim Ort alles gewählt ist: Branche,
   Teilbereich und bei Retail die Fläche */
const cbOrtFertig = () => Boolean(cb.branche && cb.teil && (!cb.branche.flaechen || cb.flaeche));

/* automatischer Name: Ort · stärkster Mood, leer bis der Ort vollständig ist */
function cbAutoName() {
  if (!cbOrtFertig()) return '';
  const ort = cb.teil.label;
  const tag = cbCharakter()[0] || cbMoods(cbStufe())[0];
  return `${ort} · ${cbGross(tag)}`;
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
const cbTeileEl      = $cb('cb-teilbereiche');
const cbOrtMore      = $cb('cb-ort-more');  // klappt mit der ersten Branche auf
const cbFlaecheWrap  = $cb('cb-flaeche');   // klappt bei Retail auf
const cbFlaechenEl   = $cb('cb-flaechen');
const cbReglerEl     = $cb('cb-regler');
const cbNameEl       = $cb('cb-channel-name');
const cbChannel      = $cb('cb-channel');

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
  cb.branche = b;
  cb.teil = null;
  cb.flaeche = null;
  cbMarkiere(cbBranchenEl, b.value);

  /* Teilbereich (+ Fläche bei Retail): kleine Kacheln mit Icon */
  cbTeileEl.innerHTML = '';
  b.teile.forEach(t => {
    const el = cbButton('cb-option', `${icon(t.icon)}<span>${escapeHtml(CB_TRENNUNG[t.label] || t.label)}</span>`, () => {
      cb.teil = t;
      cbMarkiere(cbTeileEl, t.value);
      cbUpdate();
    });
    el.dataset.value = t.value;
    cbTeileEl.appendChild(el);
  });

  setCollapse(cbOrtMore, true);
  setCollapse(cbFlaecheWrap, Boolean(b.flaechen));
  if (b.flaechen) {
    cbFlaechenEl.innerHTML = '';
    b.flaechen.forEach(f => {
      const el = cbButton('cb-option', `${icon(CB_FLAECHEN_ICON[f])}<span>${escapeHtml(f)}</span>`, () => {
        cb.flaeche = f;
        cbMarkiere(cbFlaechenEl, f);
        cbUpdate();
      });
      el.dataset.value = f;
      cbFlaechenEl.appendChild(el);
    });
  } else {
    /* die alten Kacheln bleiben stehen, bis die Zeile zugeklappt ist –
       geleert fiele sie schlagartig zusammen */
    cbMarkiere(cbFlaechenEl, null);
  }

  cbUpdate();
}

/* Die sechs Regler untereinander in einer Karte: links der Name, rechts das
   Feld mit den Polen links und rechts darin und fünf Rastmarken dazwischen. Beim Ziehen sind die Stufen etwas magnetisch, beim Loslassen
   setzt sich der Griff auf die nächste; die Tastatur springt von Stufe zu
   Stufe */
const cbInputs = {};
const cbStriche = {};   // je Regler die Striche mit ihrer Lage 0 … 1
const cbPole = {};      // je Regler der linke und der rechte Pol
const cbAnim = {};

/* Magnet: nah an einer Stufe bleibt der Griff auf ihr stehen, dazwischen holt
   er den Zeiger wieder ein – ohne Sprung und ohne Verzögerung */
function cbMagnet(v) {
  const stufe = Math.round(v / CB_RAST) * CB_RAST;
  const d = v - stufe, halb = CB_RAST / 2, zone = halb * CB_MAGNET;
  if (Math.abs(d) <= zone) return stufe;
  return stufe + Math.sign(d) * (Math.abs(d) - zone) * halb / (halb - zone);
}

/* auf eine Stufe setzen: das letzte Stück kurz nachgezogen */
function cbFahre(key, ziel) {
  cancelAnimationFrame(cbAnim[key]);
  cbInputs[key].value = ziel;
  const von = cb[key], t0 = performance.now(), dauer = 160;
  const schritt = jetzt => {
    const k = Math.min((jetzt - t0) / dauer, 1);
    cb[key] = von + (ziel - von) * (1 - (1 - k) ** 3);
    cbUpdate();
    if (k < 1) cbAnim[key] = requestAnimationFrame(schritt);
  };
  cbAnim[key] = requestAnimationFrame(schritt);
}

/* für Screenreader: die Stufe in Worten (die Pole hier klein: „eher heiter“) */
const cbStufenText = (r, i) => {
  if (!r.bipolar) return CB_STUFEN[i].label;
  const [links, rechts] = r.pole.map(p => p.toLowerCase());
  return [`deutlich ${links}`, `eher ${links}`, 'ausgewogen', `eher ${rechts}`, `deutlich ${rechts}`][i];
};

const CB_TASTEN = { ArrowLeft: -1, ArrowDown: -1, PageDown: -1, ArrowRight: 1, ArrowUp: 1, PageUp: 1, Home: -CB_LETZTE, End: CB_LETZTE };

CB_REGLER.forEach(r => {
  const regel = document.createElement('div');
  regel.className = 'cb-regel';
  const raster = Array.from({ length: CB_LINEAL + 1 }, (_, i) =>
    `<span class="cb-pill__rast${i % (CB_LINEAL / CB_LETZTE) ? '' : ' cb-pill__rast--stufe'}" style="--x:${i / CB_LINEAL}"></span>`).join('');
  regel.innerHTML = `
    <div class="cb-pill${r.bipolar ? ' cb-pill--bipolar' : ''}">
      ${raster}
      <span class="cb-pill__pol" aria-hidden="true">${r.pole[0]}</span>
      <span class="cb-pill__pol cb-pill__pol--rechts" aria-hidden="true">${r.pole[1]}</span>
      <span class="cb-pill__thumb"></span>
      <input class="cb-pill__input" id="cb-${r.key}" type="range" min="0" max="100" step="any" value="50" aria-label="${r.label}">
    </div>`;

  const input = regel.querySelector('input');
  cbInputs[r.key] = input;
  cbStriche[r.key] = [...regel.querySelectorAll('.cb-pill__rast')]
    .map((el, i) => ({ el, x: i / CB_LINEAL, stufe: el.classList.contains('cb-pill__rast--stufe') }));
  cbPole[r.key] = [...regel.querySelectorAll('.cb-pill__pol')];
  input.addEventListener('input', () => {
    cancelAnimationFrame(cbAnim[r.key]);
    cb[r.key] = cbMagnet(+input.value);
    cbUpdate();
  });
  input.addEventListener('change', () => cbFahre(r.key, cbWert(r.key)));
  input.addEventListener('keydown', e => {
    const schritt = CB_TASTEN[e.key];
    if (schritt === undefined) return;
    e.preventDefault();
    cbFahre(r.key, cbClamp(cbStufeVon(cb[r.key]) + schritt, 0, CB_LETZTE) * CB_RAST);
  });
  cbReglerEl.appendChild(regel);
});

/* Die Bahn endet vor der Schrift: der breiteste Pol aller Regler gibt als
   --pol-w den Abstand vor, links und rechts gleich. Gemessen wird, sobald
   die Pole sichtbar sind oder die Schrift lädt */
const cbPolBreite = new ResizeObserver(() => {
  const breite = Math.max(0, ...[...cbReglerEl.querySelectorAll('.cb-pill__pol')]
    .map(p => Math.ceil(cssRect(p).width)));
  if (breite) cbReglerEl.style.setProperty('--pol-w', `${breite}px`);
});
cbReglerEl.querySelectorAll('.cb-pill__pol').forEach(p => cbPolBreite.observe(p));

/* Name des Channels oben über dem Builder: frei überschreibbar; wird das
   Feld geleert, gilt wieder der automatische Name (Ort · Mood). Enter
   übernimmt, Escape verwirft */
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

/* darunter: der Channel – Dummy-Vorhören des ersten Tracks */
const cbPlayer = createPlayer({ playBtn: $cb('cb-play'), slider: $cb('cb-slider'), duration: 30 });

/* Skip: der nächste Track der Liste (nach dem letzten wieder der erste),
   von vorn; lief es, läuft es weiter */
let cbTrackNr = 0;
let cbWarFertig = false;   // fällt der Channel wieder weg, hört das Vorhören auf
$cb('cb-skip').addEventListener('click', () => {
  const lief = cbPlayer.playing;
  cbTrackNr++;
  cbPlayer.load(30);
  cbUpdate();
  if (lief) $cb('cb-play').click();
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

function cbUpdate() {
  const fertig = cbOrtFertig();
  const stufe = cbStufe();
  const mix = cbMix();
  const charakter = cbCharakter();
  const bpm = cbBpm(stufe);

  /* Regler: Griff, Striche und Pole aus dem Zustand (--p 0 … 1) */
  CB_REGLER.forEach(r => {
    const input = cbInputs[r.key], pill = input.parentElement, st = cbStufeVon(cb[r.key]);
    const p = cb[r.key] / 100;
    pill.style.setProperty('--p', p);
    /* alle Striche: je näher am Griff, desto heller */
    cbStriche[r.key].forEach(({ el, x, stufe }) => {
      const nah = (1 - Math.abs(x - p)) ** CB_STRICH.kurve;
      const a = CB_STRICH.von + (CB_STRICH.bis - CB_STRICH.von) * nah;
      el.style.setProperty('--a', (stufe ? Math.max(a, CB_STRICH.stufe) : a).toFixed(3));
    });
    /* Pole: Stufe für Stufe heller, je näher der Griff ihnen kommt */
    [(CB_LETZTE - st) / CB_LETZTE, st / CB_LETZTE].forEach((nah, i) => {
      cbPole[r.key][i].style.setProperty('--a', (CB_POL.von + (CB_POL.bis - CB_POL.von) * nah ** CB_POL.kurve).toFixed(3));
    });
    input.setAttribute('aria-valuetext', cbStufenText(r, st));
  });

  /* Name und Herkunft (für Titel, Channel und Steckbrief); ohne eigenen
     Namen Ort · stärkster Mood */
  const autoName = cbAutoName();
  const name = cb.name || autoName;
  const herkunft = [cb.branche?.label, cb.teil?.label, cb.flaeche].filter(Boolean).join(' · ');
  const charakterHtml = charakter.length ? charakter.map(cbTag).join('') : cbLeer;

  /* Channel – erst mit vollständigem Ort */
  if (cbWarFertig && !fertig) { cbTrackNr = 0; cbPlayer.load(30); }
  cbWarFertig = fertig;
  cbChannel.classList.toggle('is-empty', !fertig);
  cbReglerEl.closest('.cb-regler-karte').classList.toggle('is-empty', !cb.branche);
  cbNameEl.placeholder = autoName || 'Neuer Channel';
  if (document.activeElement !== cbNameEl) cbNameEl.value = name;   /* beim Tippen nicht dazwischenfunken */
  $cb('cb-channel-titel').textContent = name || '–';
  /* unten wie bei Now playing: der Track, der läuft, daneben gedämpft das Genre */
  const tracks = fertig ? cbTracks(mix, bpm) : [];
  const track = tracks.length ? tracks[cbTrackNr % tracks.length] : null;
  $cb('cb-np-track').innerHTML = track
    ? `${escapeHtml(track.titel)} <span class="cb-np__of">${escapeHtml(track.genre)}</span>`
    : '–';

  /* Details */
  const s = CB_STUFEN[stufe];
  $cb('cb-channel-genres').innerHTML = fertig && mix.length ? mix.map(m => cbTag(`${m.anteil} % ${m.name}`)).join('') : cbLeer;
  $cb('cb-channel-moods').innerHTML = fertig ? charakterHtml : cbLeer;
  $cb('cb-channel-energie').innerHTML = fertig ? `<span class="cb-dot" style="background:${s.farbe}"></span>${s.label}` : cbLeer;
  $cb('cb-channel-bpm').innerHTML = fertig ? bpm.join('–') : cbLeer;

  /* Steckbrief */
  $cb('cb-name').textContent = name || '–';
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

/* ---- Speichern: beliebig viele Channels bleiben im Browser (CB_LISTE_KEY,
        der zuletzt gespeicherte zuerst). „Channel speichern“ aktualisiert
        den geöffneten oder legt einen neuen an; der zuletzt gespeicherte
        steht außerdem unter CB_KEY fürs Dashboard. Bis zur nächsten Änderung
        steht am Knopf „Gespeichert“; Ungespeichertes zeigt der Menüpunkt
        mit einem Punkt ---- */
const CB_KEY = 'sounddna-channel';
const CB_LISTE_KEY = 'sounddna-channels';
const CB_OFFEN_KEY = 'sounddna-channel-offen';   // id des geöffneten Channels, „neu“ nach Clear
const cbSaveBtn = $cb('cb-save');
const cbClearBtn = $cb('cb-clear');
const cbListeToggle = $cb('cb-liste-toggle');
const cbListeMenu = $cb('cb-liste-menu');
const cbStand = () => JSON.stringify({
  branche: cb.branche?.value ?? null, teil: cb.teil?.value ?? null, flaeche: cb.flaeche, name: cb.name,
  regler: Object.fromEntries(CB_REGLER.map(r => [r.key, cbStufeVon(cb[r.key])])),   /* je Regler die Stufe 0 … 4 */
});
let cbGespeichert = null;   // Stand des geöffneten Channels, wie er gespeichert ist

const cbLies = key => { try { return localStorage.getItem(key); } catch { return null; } };
const cbSchreib = (key, wert) => { try { localStorage.setItem(key, wert); } catch { /* privat – dann nur bis zum Neuladen */ } };
const cbEntferne = key => { try { localStorage.removeItem(key); } catch { /* privat */ } };

/* [{ id, zeit, titel, stand }] – stand ist der JSON-Text von cbStand() */
let cbListe = [];
try { cbListe = JSON.parse(cbLies(CB_LISTE_KEY)) || []; } catch { cbListe = []; }
if (!Array.isArray(cbListe)) cbListe = [];

/* ältere Stände: nur der eine Channel unter CB_KEY – er wird der erste der Liste */
if (!cbListe.length) {
  const alt = cbLies(CB_KEY);
  let s = null;
  try { s = JSON.parse(alt); } catch { /* kaputt – dann ohne */ }
  if (s && CB_BRANCHEN.some(b => b.value === s.branche)) {
    cbListe = [{ id: `c${Date.now()}`, zeit: Date.now(), titel: '', stand: alt }];
    cbSchreib(CB_LISTE_KEY, JSON.stringify(cbListe));
  }
}

/* ungespeichert – nur solange man speichern kann (der Knopf ist vorerst
   ausgeblendet, dann gibt es weder Punkt noch Rückfrage) */
const cbOffen = () => !cbSaveBtn.hidden && cbOrtFertig() && cbStand() !== cbGespeichert;

function cbSyncSave() {
  const offen = cbOffen();
  const gespeichert = cbOrtFertig() && !offen;
  cbSaveBtn.classList.toggle('is-saved', gespeichert);
  cbSaveBtn.disabled = !offen;
  cbSaveBtn.querySelector('span').textContent = gespeichert ? 'Gespeichert' : 'Channel speichern';
  cbClearBtn.disabled = !cb.branche && !cb.name && cb.id === null;
  setDraftDot('channel', offen);
}

cbSaveBtn.addEventListener('click', () => {
  const stand = cbStand();
  let eintrag = cbListe.find(e => e.id === cb.id);
  if (eintrag) cbListe = cbListe.filter(e => e !== eintrag);
  else eintrag = { id: `c${Date.now()}` };
  Object.assign(eintrag, { zeit: Date.now(), titel: cb.name || cbAutoName(), stand });
  cbListe.unshift(eintrag);   /* der zuletzt gespeicherte zuerst */
  cb.id = eintrag.id;
  cbGespeichert = stand;
  cbSchreib(CB_LISTE_KEY, JSON.stringify(cbListe));
  cbSchreib(CB_KEY, stand);
  cbSchreib(CB_OFFEN_KEY, cb.id);
  cbSyncSave();
  cbRenderListe();
  showToast('success', 'Channel gespeichert.');
});

/* Builder leeren: keine Branche, Regler in der Mitte, Teilbereich und
   Fläche wieder zugeklappt */
function cbLeere() {
  cb.branche = null;
  cb.teil = null;
  cb.flaeche = null;
  cb.name = '';
  CB_REGLER.forEach(r => {
    cancelAnimationFrame(cbAnim[r.key]);
    cb[r.key] = 50;
    cbInputs[r.key].value = 50;
  });
  /* Teilbereiche und Flächen bleiben stehen, bis die Zeilen zugeklappt sind */
  cbMarkiere(cbBranchenEl, null);
  cbMarkiere(cbTeileEl, null);
  cbMarkiere(cbFlaechenEl, null);
  setCollapse(cbOrtMore, false);
  setCollapse(cbFlaecheWrap, false);
  cbTrackNr = 0;   /* ein anderer Channel beginnt wieder beim ersten Track */
  cbPlayer.load(30);
}

/* bei ungespeicherten Änderungen erst nachfragen */
const cbDarfVerwerfen = async () => !cbOffen() || confirmDialog({
  title: 'Ungespeicherte Änderungen verwerfen?',
  confirmLabel: 'Verwerfen',
  cancelLabel: 'Abbrechen',
  danger: true,
});

cbClearBtn.addEventListener('click', async () => {
  if (!(await cbDarfVerwerfen())) return;
  cbLeere();
  cb.id = null;
  cbGespeichert = null;
  cbSchreib(CB_OFFEN_KEY, 'neu');
  cbUpdate();
  cbRenderListe();
});

/* Name eines Eintrags in der Liste */
function cbListenName(e) {
  let s = null;
  try { s = JSON.parse(e.stand); } catch { /* kaputt – dann ohne */ }
  return e.titel || s?.name || CB_BRANCHEN.find(x => x.value === s?.branche)?.label || 'Channel';
}

/* Liste der gespeicherten Channels: Name und Ort, der geöffnete weiß; rechts
   in der Zeile der Papierkorb */
function cbRenderListe() {
  cbListeToggle.disabled = !cbListe.length;
  cbListeMenu.innerHTML = cbListe.map(e => {
    let s = null;
    try { s = JSON.parse(e.stand); } catch { /* kaputt – dann ohne Ort */ }
    const b = CB_BRANCHEN.find(x => x.value === s?.branche);
    const t = b?.teile.find(x => x.value === s?.teil);
    const ort = [b?.label, t?.label, s?.flaeche].filter(Boolean).join(' · ');
    const name = cbListenName(e);
    const id = escapeHtml(e.id);
    return `
      <div class="cb-liste__zeile" role="none">
        <button class="cb-liste__item${e.id === cb.id ? ' is-active' : ''}" type="button" role="menuitem" data-id="${id}">
          <span class="cb-liste__name">${escapeHtml(name)}</span>
          <span class="cb-liste__meta">${escapeHtml(ort)}</span>
        </button>
        <button class="cb-liste__loeschen" type="button" role="menuitem" data-loeschen="${id}" aria-label="${escapeHtml(`„${name}“ löschen`)}">${icon('trash')}</button>
      </div>`;
  }).join('');
}

/* einen gespeicherten Channel löschen (nach Rückfrage). Ist er gerade offen,
   wird der Builder leer; fürs Dashboard gilt dann der zuletzt gespeicherte,
   der noch da ist. Die Liste bleibt offen, solange etwas drin ist */
async function cbLoesche(id) {
  const eintrag = cbListe.find(x => x.id === id);
  if (!eintrag) return;
  const name = cbListenName(eintrag);
  const ok = await confirmDialog({ title: `„${name}“ löschen?`, confirmLabel: 'Löschen', cancelLabel: 'Abbrechen', danger: true });
  if (ok) {
    cbListe = cbListe.filter(x => x !== eintrag);
    cbSchreib(CB_LISTE_KEY, JSON.stringify(cbListe));
    if (cbListe.length) cbSchreib(CB_KEY, cbListe[0].stand);
    else cbEntferne(CB_KEY);
    if (id === cb.id) {
      cbLeere();
      cb.id = null;
      cbGespeichert = null;
      cbSchreib(CB_OFFEN_KEY, 'neu');
      cbUpdate();
    }
    showToast('success', `„${name}“ gelöscht.`);
  }
  cbRenderListe();
  cbListeOeffnen(cbListe.length > 0);
  if (!cbListe.length || !ok) cbListeToggle.focus();
}

function cbListeOeffnen(auf) {
  cbListeMenu.hidden = !auf;
  cbListeToggle.setAttribute('aria-expanded', String(auf));
}

cbListeToggle.addEventListener('click', () => cbListeOeffnen(cbListeMenu.hidden));
/* Klicks in der Rückfrage (Löschen) schließen die Liste nicht */
document.addEventListener('click', e => { if (!e.target.closest('#cb-liste, #modal')) cbListeOeffnen(false); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !cbListeMenu.hidden) { cbListeOeffnen(false); cbListeToggle.focus(); }
});

cbListeMenu.addEventListener('click', async e => {
  const weg = e.target.closest('.cb-liste__loeschen');
  if (weg) { cbLoesche(weg.dataset.loeschen); return; }
  const item = e.target.closest('.cb-liste__item');
  if (!item) return;
  cbListeOeffnen(false);
  const eintrag = cbListe.find(x => x.id === item.dataset.id);
  if (!eintrag || (eintrag.id === cb.id && !cbOffen())) return;
  if (!(await cbDarfVerwerfen())) return;
  cbOeffne(eintrag);
  cbUpdate();
  cbRenderListe();
});

/* je Regler die Stufe 0 … 4 aus einem gespeicherten Stand (auch fürs Dashboard);
   ältere Stände hatten andere Regler (0 … 100), so gut es geht übernommen */
function cbStufenAus(s) {
  const alt = v => (typeof v === 'number' ? v / CB_RAST : undefined);
  const stufen = s.regler ? { ...s.regler, positionierung: s.regler.positionierung ?? s.regler.anmutung } : {
    energie:    s.energie,
    beat:       alt(s.dance),
    stimmung:   alt(s.valenz ?? s.stimmung),
    klangbild:  alt(s.spektren?.[0]),                                          // organic ↔ polished
    zielgruppe: alt(s.spektren?.[3] ?? s.modern),                              // vintage ↔ futuristic
    positionierung: alt(typeof s.spektren?.[2] === 'number' ? 100 - s.spektren[2] : undefined),   // playful ↔ elegant, umgedreht
  };
  return Object.fromEntries(CB_REGLER.map(r => {
    const st = Number.isFinite(stufen[r.key]) ? Math.round(stufen[r.key]) : CB_LETZTE / 2;
    return [r.key, cbClamp(st, 0, CB_LETZTE)];
  }));
}

/* einen gespeicherten Channel im Builder öffnen */
function cbOeffne(eintrag) {
  let s = null;
  try { s = JSON.parse(eintrag.stand); } catch { /* kaputt – dann leer */ }
  cbLeere();
  const b = s && CB_BRANCHEN.find(x => x.value === s.branche);
  if (b) {
    cbWaehleBranche(b);
    const t = b.teile.find(x => x.value === s.teil);
    if (t) { cb.teil = t; cbMarkiere(cbTeileEl, t.value); }
    if ((b.flaechen || []).includes(s.flaeche)) { cb.flaeche = s.flaeche; cbMarkiere(cbFlaechenEl, s.flaeche); }
    cb.name = typeof s.name === 'string' ? s.name.slice(0, 40) : '';
    const stufen = cbStufenAus(s);
    CB_REGLER.forEach(r => {
      cb[r.key] = stufen[r.key] * CB_RAST;
      cbInputs[r.key].value = cb[r.key];
    });
  }
  cb.id = eintrag.id;
  cbGespeichert = cbStand();   /* in der aktuellen Form, sonst gälte ein älterer Stand als ungespeichert */
  if (!eintrag.titel) {   /* übernommene ältere Stände hatten noch keinen */
    eintrag.titel = cb.name || cbAutoName();
    cbSchreib(CB_LISTE_KEY, JSON.stringify(cbListe));
  }
  cbSchreib(CB_OFFEN_KEY, cb.id);
}

/* beim Laden: der zuletzt geöffnete Channel, nach Clear ein leerer */
function cbLade() {
  const offen = cbLies(CB_OFFEN_KEY);
  if (offen === 'neu') return;
  const eintrag = cbListe.find(e => e.id === offen) || cbListe[0];
  if (eintrag) cbOeffne(eintrag);
}

cbLade();
cbUpdate();
cbRenderListe();

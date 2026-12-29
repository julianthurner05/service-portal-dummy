/* ================================================================
   MUSIC SERVICE UND AKM-RECHNER – Schritt 1: AKM-Kosten pro Jahr,
   Schritt 2: Vergleich mit den beiden sounddna-Varianten.
   Richtwert, netto, keine verbindliche Tarifauskunft.
   ================================================================ */

/* ---- Tarifsätze: Gesamtvertrag AKM/VVAT. Sie ändern sich jedes Jahr am
        1. November mit dem Verbraucherpreisindex – nur hier anpassen. ---- */
const AKM_TARIF = {
  stand: '1.11.2026',          // steht so im Pflichttext beim Ergebnis

  lsg: 0.23,                   // LSG-Zuschlag, Musik von Tonträger/Streaming (Anhang III)
  vvat: 0.05,                  // VVAT-Beitrag
  vorauszahlungsRabatt: 0.20,  // jährliche Vorauszahlung, wirkt nur im Handel

  handel: {                    // § 29, Monatssätze nach bespielter Fläche
    bis50: 11.67,
    bis100: 23.34,
    schritt: 100,              // je angefangene 100 m² …
    staffel: [                 // … mit diesem Satz bis zur Obergrenze der Stufe
      { ab: 100,   bis: 1000,     satz: 11.67 },
      { ab: 1000,  bis: 5000,     satz: 4.92 },
      { ab: 5000,  bis: 10000,    satz: 3.03 },
      { ab: 10000, bis: Infinity, satz: 1.74 },
    ],
  },

  gastro: {                    // § 17, Tarifgruppe B (auch Hotel-Restaurant, Bar, Frühstücksraum)
    tageProWoche: 6,
    wochenfaktor: 4.33,
    gaesteProPlatz: 2,         // Belegung pro Platz und Tag
    satzProGast: 0.0417,
    mindestMonat: 7.08,
  },

  garage: {                    // § 61 B, Jahressatz pro Stellplatz
    satz: 1.55,
    max: 5000,                 // bis hier rechnen wir, auch in Summe über alle Garagen
  },

  buero: {                     // § 61 A, Gänge, Stiegenhäuser, Aufzüge
    proAngefangene: 50,        // m² Bürofläche
    satzMonat: 0.43,
  },
};

/* ---- Unsere Preise: Fixpreise mit Standard-Repertoire, netto ---- */
const SDNA_MONAT    = 50;    // € pro Standort und Monat, sounddna music (AKM entfällt)
const KOMM_MONAT    = 55;    // € pro Standort und Monat, kommerzielle Musik inkl. Soundtrack (AKM bleibt)
const PLAYER_EINMAL = 400;   // € pro Standort, einmalig – nie in den Jahressummen
const MAX_STANDORTE = 10;    // ab dem elften kein Preis mehr, sondern ein persönliches Angebot

/* ---- Bisherige Musikquelle: Vorbelegung in € pro Monat ---- */
const DIENST_DEFAULT = { streaming: 0, radio: 0, musikdienst: 35 };

/* ---- Beim Ziehen und Tippen zeigen die Beträge ein Skeleton, gerechnet wird
        erst, wenn so viele ms lang keine Eingabe mehr kommt ---- */
const AKM_PAUSE = 400;

/* erst 23 % LSG, dann 5 % VVAT = 1,2915 */
const AKM_ZUSCHLAG = (1 + AKM_TARIF.lsg) * (1 + AKM_TARIF.vvat);

function akmHandelMonat(m2) {
  const t = AKM_TARIF.handel;
  if (m2 <= 50)  return t.bis50;
  if (m2 <= 100) return t.bis100;
  return t.staffel.reduce((m, s) =>
    m2 > s.ab ? m + Math.ceil((Math.min(m2, s.bis) - s.ab) / t.schritt) * s.satz : m, t.bis100);
}

function akmGastroMonat(plaetze) {
  const t = AKM_TARIF.gastro;
  const frequenz = t.tageProWoche * t.wochenfaktor * plaetze * t.gaesteProPlatz;
  return Math.max(frequenz * t.satzProGast, t.mindestMonat);
}

/* AKM-Entgelt pro Jahr, noch ohne Zuschläge */
const AKM_ENTGELT = {
  handel: a => akmHandelMonat(a) * 12 * (1 - AKM_TARIF.vorauszahlungsRabatt),
  gastro: p => akmGastroMonat(p) * 12,
  garage: s => s * AKM_TARIF.garage.satz,
  buero:  b => Math.ceil(b / AKM_TARIF.buero.proAngefangene) * AKM_TARIF.buero.satzMonat * 12,
};

/* Ergebnis in ganzen Euro – gerundet wird erst hier, ganz am Ende */
function akmJahr(tarif, n) {
  const exakt = AKM_ENTGELT[tarif](n) * AKM_ZUSCHLAG;
  return Math.round(+exakt.toFixed(6));
}

/* ---- Branchen: genau ein Eingabefeld je Branche ----
   zusatz:  steht klein unter dem Namen auf der Kachel
   einheit: hinter der Größe in der Übersicht (Einzahl, Mehrzahl)
   regler:  Spanne des Reglers (logarithmisch) und Startwert; tippen geht
   auch darüber hinaus, außer bei Garagen (AKM_TARIF.garage.max) */
const AKM_BRANCHEN = [
  { value: 'handel', label: 'Handel', icon: 'bag', tarif: 'handel',
    eingabe: 'Bespielte Fläche in m²', einheit: ['m²', 'm²'],
    hinweis: 'Gemeint ist die Fläche von Wand zu Wand in allen Räumen, in denen die Musik hörbar ist.',
    regler: { von: 20, bis: 20000, start: 300 } },
  { value: 'gastro', label: 'Gastronomie', icon: 'utensils', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze', einheit: ['Platz', 'Plätze'],
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'hotel', label: 'Hotel', zusatz: 'Restaurant, Bar, Frühstücksraum', icon: 'bed', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze', einheit: ['Platz', 'Plätze'],
    hinweis: 'Zimmer-TV und -Radio sind nicht eingerechnet.',
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'garage', label: 'Garage, Parkhaus', icon: 'parking', tarif: 'garage',
    eingabe: 'Stellplätze', einheit: ['Stellplatz', 'Stellplätze'],
    hinweis: 'Stellplätze dieser Garage. Weitere Garagen legst du als eigenen Standort an.',
    regler: { von: 10, bis: AKM_TARIF.garage.max, start: 400 } },
  { value: 'buero', label: 'Bürogebäude', zusatz: 'Gänge, Stiegenhäuser, Aufzüge', icon: 'building', tarif: 'buero',
    eingabe: 'Bürofläche des Hauses in m²', einheit: ['m²', 'm²'],
    hinweis: 'Es zählt die Bürofläche, nicht die Fläche der Gänge und Lifte.',
    regler: { von: 100, bis: 100000, start: 2000 } },
];

/* ---- Bisherige Musikquellen (Texte wörtlich aus dem Briefing) ----
   eurofeld: Kosten pro Monat änderbar; ohne kostet die Quelle nichts
   hinweis:  unter dem Titel, solange die Quelle gewählt ist
   teurer:   statt der Ersparnis, wenn sounddna music mehr kostet als heute */
const AKM_QUELLEN = [
  { value: 'streaming', label: 'Privates Streaming', eurofeld: true,
    hinweis: 'Musik-Streaming wie Spotify: nur private Nutzung',
    teurer: 'Privates Streaming kostet weniger, ist im Betrieb aber nicht erlaubt.' },
  { value: 'radio', label: 'Radio', eurofeld: false,
    teurer: 'Radio mit AKM kostet bei deiner Größe weniger. Es spielt aber Werbung und Sprache ab und lenkt deine Kunden oder Gäste von ihrem Erlebnis bei dir ab. Mit sounddna bestimmst du selbst, was läuft.' },
  { value: 'musikdienst', label: 'Legaler Musikdienst', eurofeld: true,
    teurer: 'Preislich liegt dein heutiger Dienst darunter. Wir laden dich ein, sounddna kennenzulernen.' },
];

/* ---- Ansicht ---- */
const akmStandorteEl = document.getElementById('akm-standorte');
const akmAdd      = document.getElementById('akm-add');
const akmName     = document.getElementById('akm-name');
const akmBranchenEl = document.getElementById('akm-branche');
const akmInput    = document.getElementById('akm-input');
const akmRegler   = document.getElementById('akm-regler');
const akmLabel    = document.getElementById('akm-input-label');
const akmInfo     = document.getElementById('akm-info');
const akmGrenze   = document.getElementById('akm-grenze');
const akmQuellenEl = document.getElementById('akm-quelle');
const akmQuelleHinweis = document.getElementById('akm-quelle-hinweis');
const akmEurofeld = document.getElementById('akm-eurofeld');
const akmDienst   = document.getElementById('akm-dienst');
const akmResult   = document.getElementById('akm-result');
const akmAmount   = document.getElementById('akm-amount');
const akmMore     = document.getElementById('akm-more');
const akmAnnahmen = document.getElementById('akm-annahmen');
const akmCompare  = document.getElementById('akm-compare');
const akmHeute    = document.getElementById('akm-heute');
const akmHeuteAkm = document.getElementById('akm-heute-akm');
const akmHeuteDienst = document.getElementById('akm-heute-dienst');
const akmMusic    = document.getElementById('akm-music');
const akmErsparnis = document.getElementById('akm-ersparnis');
const akmDiffLabel = document.getElementById('akm-diff-label');
const akmDiff     = document.getElementById('akm-diff');
const akmTeurer   = document.getElementById('akm-teurer');
const akmTeurerDiff = document.getElementById('akm-teurer-diff');
const akmTeurerText = document.getElementById('akm-teurer-text');
const akmKomm     = document.getElementById('akm-komm');
const akmKommDiff = document.getElementById('akm-komm-diff');
const akmAnzahl   = document.getElementById('akm-anzahl');
const akmZeilen   = document.getElementById('akm-zeilen');
const akmSummen   = document.getElementById('akm-summen');
const akmSpalten  = [...document.querySelectorAll('.akm-tabelle thead th')].map(th => th.textContent);
const akmZahl     = new Intl.NumberFormat('de-DE');   // 1.592
const akmEuro     = n => `${n === null ? '–' : akmZahl.format(n)} €`;
const akmAnzahlText = n => `${n} ${n === 1 ? 'Standort' : 'Standorte'}`;

const AKM_MAX_STELLEN = 7;
const AKM_DIENST_STELLEN = 5;            // vor dem Komma
const AKM_REGLER_MAX = +akmRegler.max;   // Reglerpositionen 0 … 1000

const akmZahlAus = s => Number(s.replace(/\D/g, ''));                      // 1.592 → 1592
const akmEuroAus = s => Number(s.replace(/\./g, '').replace(',', '.'));    // 1.012,99 → 1012.99

/* ---- Standorte: jeder mit Name, Branche, bisheriger Musikquelle und seinen
        Eingaben dazu (je Branche und je Quelle, sie bleiben beim Wechseln
        erhalten). Der erste beginnt mit „Legaler Musikdienst“ ---- */
const akmStandorte = [{ name: '', branche: AKM_BRANCHEN[0], werte: {}, quelle: AKM_QUELLEN[2], dienst: {} }];
let akmAktiv = akmStandorte[0];   // der Standort im Feld

/* ohne Namen heißt er nach seinem Platz in der Reihe */
const akmNameVon = s => s.name.trim() || `Standort ${akmStandorte.indexOf(s) + 1}`;

/* seine Eingaben, bis zum ersten Tippen Startwert und Vorbelegung */
const akmWert = s => s.werte[s.branche.value] ?? akmZahl.format(s.branche.regler.start);
const akmDienstWert = s => s.dienst[s.quelle.value] ?? akmZahl.format(DIENST_DEFAULT[s.quelle.value]);

/* größte erlaubte Eingabe: bei Garagen, was die anderen Garagen-Standorte
   von der Grenze übrig lassen */
function akmMax(s) {
  if (s.branche.tarif !== 'garage') return Infinity;
  const andere = akmStandorte.filter(a => a !== s && a.branche.tarif === 'garage');
  return Math.max(0, andere.reduce((frei, a) => frei - akmZahlAus(akmWert(a)), AKM_TARIF.garage.max));
}

/* kürzt eine zu große Eingabe auf das Erlaubte; true, wenn sie zu groß war */
function akmBegrenze(s) {
  const max = akmMax(s);
  const zuViel = akmZahlAus(akmWert(s)) > max;
  if (zuViel) s.werte[s.branche.value] = max ? akmZahl.format(max) : '';
  return zuViel;
}

/* Hinweis auf ein Angebot am Feld: der Standort steht an der Grenze, und es
   waren mehr Stellplätze gewollt (s.mehr) oder es ist nichts mehr frei –
   genau 5.000 rechnen wir noch ohne Hinweis */
function akmUeberGrenze(s) {
  const max = akmMax(s);
  return akmZahlAus(akmWert(s)) >= max && (s.mehr || !max);
}

/* jeder Standort für sich, in € pro Jahr; null, solange die Größe fehlt.
   diff…: Unterschied zu heute, positiv = günstiger, negativ = teurer */
function akmRechne(s) {
  const n = akmZahlAus(akmWert(s));
  if (!n) return null;
  const akm         = akmJahr(s.branche.tarif, n);
  const dienstMonat = s.quelle.eurofeld ? akmEuroAus(akmDienstWert(s)) : 0;
  const dienst      = Math.round(dienstMonat * 12);   // ganze Euro, auch bei 12,99 im Monat
  const heute       = akm + dienst;
  const sdnaMusic   = SDNA_MONAT * 12;                // AKM entfällt
  const kommerziell = akm + KOMM_MONAT * 12;          // AKM bleibt
  return { quelle: s.quelle, akm, dienst, heute, sdnaMusic, kommerziell,
    diffMusic: heute - sdnaMusic, diffKomm: heute - kommerziell };
}

/* die Beträge daraus – und welche sich ändern, wenn jemand die Größe (oder
   Branche) bzw. die Musikquelle ändert. Der Fixpreis ändert sich nie */
const AKM_BETRAEGE = ['akm', 'dienst', 'heute', 'sdnaMusic', 'kommerziell', 'diffMusic', 'diffKomm'];
const AKM_BETROFFEN = {
  groesse: ['akm', 'heute', 'kommerziell', 'diffMusic'],
  quelle:  ['dienst', 'heute', 'diffMusic', 'diffKomm'],
};

/* die Summen: die einzeln gerechneten Standorte zusammengezählt (ohne die,
   denen die Größe fehlt) */
function akmSumme(ergebnisse) {
  const da = ergebnisse.filter(Boolean);
  if (!da.length) return null;
  return Object.fromEntries(AKM_BETRAEGE.map(k => [k, da.reduce((t, e) => t + e[k], 0)]));
}

/* kostet sounddna music in Summe mehr, spricht der Hinweis die Quelle an, von
   der der größte Teil des Mehrpreises kommt (bei einem Standort seine) */
function akmTeurerQuelle(ergebnisse) {
  const mehr = new Map();
  ergebnisse.forEach(r => {
    if (r && r.diffMusic < 0) mehr.set(r.quelle, (mehr.get(r.quelle) || 0) - r.diffMusic);
  });
  return [...mehr].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

/* ---- Rechnen mit Pause: akmErgebnisse hält die letzte Rechnung, je Standort.
        Eine Eingabe rechnet nicht selbst, sie legt das Skeleton auf die
        Beträge, die sich dadurch ändern (akmLaedt), und startet die Pause ---- */
let akmErgebnisse = [];
const akmLaedt = new Set();
let akmUhr = 0;

function akmWarte(was, geaendert = true) {
  if (geaendert || akmLaedt.size) {   // läuft die Pause schon, zählt jede Bewegung
    /* kommt die Größe erst dazu oder fällt sie weg, ändern sich alle Beträge */
    const vorher = !!akmErgebnisse[akmStandorte.indexOf(akmAktiv)];
    const jetzt = !!akmZahlAus(akmWert(akmAktiv));
    const betroffen = vorher !== jetzt ? AKM_BETRAEGE : jetzt ? AKM_BETROFFEN[was] : [];
    betroffen.forEach(k => akmLaedt.add(k));
    clearTimeout(akmUhr);
    akmUhr = setTimeout(akmRechneNeu, AKM_PAUSE);
  }
  akmRender();
}

/* nach der Pause, im echten Portal geht hier die Anfrage raus. Ohne Pause, wenn
   ein Standort gewählt, hinzugefügt oder entfernt wird: der ist schon gerechnet */
function akmRechneNeu() {
  clearTimeout(akmUhr);
  akmLaedt.clear();
  akmErgebnisse = akmStandorte.map(akmRechne);
  akmRender();
  akmPasseEin(akmAmount);
  akmPasseEin(akmDiff);
}

/* Regler ↔ Wert auf logarithmischer Skala; bei Garagen endet er an der Grenze */
function akmSpanne() {
  const { von, bis } = akmAktiv.branche.regler;
  return { von, bis: Math.max(von + 1, Math.min(bis, akmMax(akmAktiv))) };
}

function akmWertAus(pos) {
  const { von, bis } = akmSpanne();
  return pos >= AKM_REGLER_MAX ? bis : akmRund(von * (bis / von) ** (pos / AKM_REGLER_MAX));
}

function akmPosAus(n) {
  const { von, bis } = akmSpanne();
  return Math.log(Math.min(Math.max(n, von), bis) / von) / Math.log(bis / von) * AKM_REGLER_MAX;
}

/* runde Werte beim Ziehen: zwei gültige Stellen (347 → 350, 12.345 → 12.000) */
function akmRund(v) {
  if (v < 10) return Math.max(1, Math.round(v));
  const stelle = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / stelle) * stelle;
}

function akmSetRegler(pos) {
  akmRegler.value = pos;
  akmRegler.style.setProperty('--fill', `${(pos / AKM_REGLER_MAX) * 100}%`);
}

/* geschätzter Betrag, die Schätzwelle davor setzt das CSS */
function akmCa(n) {
  const el = document.createElement('span');
  el.className = 'akm-ca';
  el.textContent = akmEuro(n);
  return el;
}

/* „~399 € günstiger“, „~455 € teurer als heute“ */
function akmDiffText(diff, zuHeute = false) {
  if (!diff) return [zuHeute ? 'Gleich viel wie heute' : 'Gleich viel'];
  return [akmCa(Math.abs(diff)), ` ${diff < 0 ? 'teurer' : 'günstiger'}${zuHeute ? ' als heute' : ''}`];
}

/* Betrag in sein Feld (.akm-wert). Lädt er, bleibt der alte darunter stehen und
   gibt dem Skeleton seine Breite */
function akmSetze(el, laedt, ...inhalt) {
  el.classList.toggle('is-laden', laedt);
  if (!laedt) el.replaceChildren(...inhalt);
}

/* zeigt die letzte Rechnung und sofort alles, was nur Eingabe ist: Namen,
   Branche und Größe in der Übersicht, Hinweis an der Garagen-Grenze */
function akmRender() {
  const laedt = k => akmLaedt.has(k);
  /* ab dem elften Standort bleiben die AKM-Kosten, unser Preis und alles, was
     mit ihm gerechnet ist, weicht dem Hinweis auf ein persönliches Angebot */
  const mitPreis = akmStandorte.length <= MAX_STANDORTE;

  /* Schritt 1: der gewählte Standort */
  const e = akmErgebnisse[akmStandorte.indexOf(akmAktiv)];
  akmResult.classList.toggle('is-empty', !e);
  akmSetze(akmAmount, laedt('akm'), akmEuro(e && e.akm));
  setCollapse(akmGrenze, akmUeberGrenze(akmAktiv));

  /* jede Pille: Name und Unterschied zu heute mit sounddna music */
  akmStandorteEl.querySelectorAll('.akm-standort').forEach((pille, i) => {
    const s = akmStandorte[i], r = akmErgebnisse[i];
    pille.querySelector('.akm-standort__name').textContent = akmNameVon(s);
    pille.querySelector('.akm-standort__remove')?.setAttribute('aria-label', `${akmNameVon(s)} entfernen`);
    akmSetze(pille.querySelector('.akm-standort__sum'),
      s === akmAktiv && laedt(mitPreis ? 'diffMusic' : 'akm'),
      ...(!r ? ['– €'] : mitPreis ? akmDiffText(r.diffMusic) : ['AKM ', akmCa(r.akm)]));
  });

  /* Schritt 2: heute gegen die beiden Varianten, alle Standorte zusammen */
  const g = akmSumme(akmErgebnisse);
  const teurer = !!g && g.diffMusic < 0;
  akmCompare.classList.toggle('is-empty', !g);
  akmCompare.classList.toggle('is-angebot', !mitPreis);
  akmSetze(akmHeute, laedt('heute'), akmEuro(g && g.heute));
  akmSetze(akmHeuteAkm, laedt('akm'), akmEuro(g && g.akm));
  akmSetze(akmHeuteDienst, laedt('dienst'), akmEuro(g && g.dienst));

  akmSetze(akmMusic, laedt('sdnaMusic'), akmEuro(g && g.sdnaMusic));
  akmErsparnis.classList.toggle('is-aus', teurer);
  akmTeurer.classList.toggle('is-aus', !teurer);
  if (teurer) {
    akmSetze(akmTeurerDiff, laedt('diffMusic'), ...akmDiffText(g.diffMusic, true));
    akmTeurerText.textContent = akmTeurerQuelle(akmErgebnisse).teurer;
  } else {
    akmDiffLabel.textContent = akmStandorte.length > 1 ? 'Ersparnis gesamt' : 'Ersparnis';
    akmSetze(akmDiff, laedt('diffMusic'), akmEuro(g && g.diffMusic));
  }

  akmSetze(akmKomm, laedt('kommerziell'), akmEuro(g && g.kommerziell));
  akmSetze(akmKommDiff, laedt('diffKomm'), ...(g ? akmDiffText(g.diffKomm, true) : ['– €']));

  /* Übersicht: eine Zeile je Standort, zuletzt Anzahl und Summen */
  akmAnzahl.textContent = akmStandorte.length;
  akmStandorte.forEach((s, i) => akmFuelleZeile(akmZeilen.rows[i],
    [akmNameVon(s), s.branche.label, akmGroesse(s)], akmErgebnisse[i], mitPreis, s === akmAktiv));
  akmFuelleZeile(akmSummen.rows[0], [akmAnzahlText(akmStandorte.length), '', ''], g, mitPreis, true);
}

/* „300 m²“, „40 Plätze“ */
function akmGroesse(s) {
  const n = akmZahlAus(akmWert(s));
  return n && `${akmZahl.format(n)} ${s.branche.einheit[n === 1 ? 0 : 1]}`;
}

/* leere Zeile der Übersicht: Name, Branche, Größe, dann die drei Beträge.
   data-label: am Handy steht der Spaltentitel neben dem Wert */
function akmZeile() {
  const tr = document.createElement('tr');
  akmSpalten.forEach((titel, i) => {
    const zelle = document.createElement(i ? 'td' : 'th');
    if (!i) zelle.scope = 'row';
    if (i > 2) zelle.innerHTML = '<span class="akm-wert"></span>';
    zelle.dataset.label = titel;
    tr.append(zelle);
  });
  return tr;
}

/* fehlt ein Wert, steht dort leise „–“; '' bleibt leer. eingabe: die Zeile
   gehört zum gewählten Standort oder ist die Summe, ihre Beträge können laden */
function akmFuelleZeile(tr, texte, r, mitPreis, eingabe) {
  const zeige = (i, text, laedt = false) => {
    const zelle = tr.cells[i];
    if (!laedt) zelle.classList.toggle('is-leer', !text);
    akmSetze(zelle.firstElementChild || zelle, laedt, text || (text === '' ? '' : '–'));
  };
  texte.forEach((text, i) => zeige(i, text));
  ['akm', 'dienst', 'sdnaMusic'].forEach((k, i) =>
    zeige(i + 3, r && (mitPreis || k !== 'sdnaMusic') && akmEuro(r[k]), eingabe && akmLaedt.has(k)));
}

/* ---- „pro Jahr“ bleibt neben dem Betrag: ist die Zeile zu lang, wird nur
        der Betrag so viel kleiner, dass sie passt; unter 24 px darf sie
        lieber umbrechen (.is-eng). Alles in CSS-Pixeln (offset/scroll/client),
        also auch mit dem Zoom der Laptop-Breiten richtig ---- */
const AKM_BETRAG_MIN = 24;

function akmPasseEin(betrag) {
  const zeile = betrag.parentElement;
  betrag.style.fontSize = '';
  zeile.classList.remove('is-eng');
  const zuViel = zeile.scrollWidth - zeile.clientWidth;
  const breite = betrag.offsetWidth;
  if (zuViel <= 0 || !breite) return;   // passt, oder die Ansicht ist versteckt
  const px = Math.floor(parseFloat(getComputedStyle(betrag).fontSize) * (breite - zuViel - 1) / breite);
  if (px < AKM_BETRAG_MIN) zeile.classList.add('is-eng');
  else betrag.style.fontSize = `${px}px`;
}

/* neu einpassen, wenn sich die Breite ändert (Fenster, Ansicht wird
   sichtbar). Beobachtet wird der Titel über dem Betrag: er ist so breit wie
   dessen Zeile, ändert sich beim Einpassen aber nicht – so entsteht keine
   ResizeObserver-Schleife */
const akmBetragUnter = new Map([[akmResult.querySelector('.akm-title'), akmAmount], [akmDiffLabel, akmDiff]]);
const akmBreitenRO = new ResizeObserver(eintraege =>
  eintraege.forEach(e => akmPasseEin(akmBetragUnter.get(e.target))));
akmBetragUnter.forEach((_, titel) => akmBreitenRO.observe(titel));

/* ---- Standort-Pillen vor „Standort hinzufügen“ und ihre Zeilen in der
        Übersicht; entfernen lässt sich ein Standort erst, wenn es mindestens
        zwei gibt ---- */
function akmBaueStandorte() {
  akmStandorteEl.querySelectorAll('.akm-standort').forEach(p => p.remove());
  akmStandorte.forEach(() => {
    const pille = document.createElement('div');
    pille.className = 'akm-standort';
    pille.innerHTML = '<button class="akm-standort__pick" type="button">'
      + '<span class="akm-standort__name"></span><span class="akm-standort__sum akm-wert"></span></button>'
      + (akmStandorte.length > 1 ? `<button class="akm-standort__remove" type="button">${icon('x')}</button>` : '');
    akmStandorteEl.insertBefore(pille, akmAdd);
  });
  akmZeilen.replaceChildren(...akmStandorte.map(akmZeile));
  akmMarkiereStandort();
}

function akmMarkiereStandort() {
  akmStandorteEl.querySelectorAll('.akm-standort').forEach((pille, i) => {
    const on = akmStandorte[i] === akmAktiv;
    pille.classList.toggle('is-active', on);
    pille.querySelector('.akm-standort__pick').setAttribute('aria-pressed', String(on));
  });
}

/* den gewählten Standort ins Feld */
function akmZeigeStandort() {
  akmName.value = akmAktiv.name;
  akmName.placeholder = `Standort ${akmStandorte.indexOf(akmAktiv) + 1}`;
  akmZeigeQuelle();
  akmZeigeBranche();
  akmRechneNeu();
}

function akmZeigeBranche() {
  const b = akmAktiv.branche;
  akmMarkiere(akmBranchenEl, b);
  akmLabel.textContent = b.eingabe;
  /* Hinweis als Tooltip am Info-Icon, ohne Hinweis kein Icon */
  akmInfo.hidden = !b.hinweis;
  if (b.hinweis) {
    akmInfo.dataset.tip = b.hinweis;
    akmInfo.setAttribute('aria-label', b.hinweis);
  }
  if (akmBegrenze(akmAktiv)) akmAktiv.mehr = true;
  akmInput.value = akmWert(akmAktiv);
  akmRegler.disabled = !akmMax(akmAktiv);   // die anderen Garagen haben die Grenze schon erreicht
  akmSetRegler(akmPosAus(akmZahlAus(akmInput.value)));
}

/* Eurofeld und Hinweis blenden weich ein und aus; beim Ausblenden bleibt ihr
   Inhalt stehen, damit nichts springt */
function akmZeigeQuelle() {
  const q = akmAktiv.quelle;
  akmMarkiere(akmQuellenEl, q);
  if (q.hinweis) akmQuelleHinweis.firstElementChild.textContent = q.hinweis;
  setCollapse(akmQuelleHinweis, !!q.hinweis);
  if (q.eurofeld) akmDienst.value = akmDienstWert(akmAktiv);
  akmEurofeld.classList.toggle('is-aus', !q.eurofeld);
}

akmStandorteEl.addEventListener('click', ev => {
  const pille = ev.target.closest('.akm-standort');
  if (!pille) return;
  const s = akmStandorte[[...akmStandorteEl.querySelectorAll('.akm-standort')].indexOf(pille)];
  if (ev.target.closest('.akm-standort__remove')) akmEntferne(s);
  else if (s !== akmAktiv) {
    akmAktiv = s;
    akmMarkiereStandort();
    akmZeigeStandort();
  }
});

/* neuer Standort hinten: Branche, Größe und Musikquelle wie beim gewählten,
   nur ohne Namen – der Name ist gleich zum Tippen bereit */
akmAdd.addEventListener('click', () => {
  akmAktiv = { ...akmAktiv, name: '', werte: { ...akmAktiv.werte }, dienst: { ...akmAktiv.dienst } };
  akmStandorte.push(akmAktiv);
  akmBaueStandorte();
  akmZeigeStandort();
  akmName.focus();
});

/* war er gewählt, rückt der nächste nach (am Ende der vorige); der Fokus
   bleibt in der Reihe */
function akmEntferne(s) {
  const i = akmStandorte.indexOf(s);
  akmStandorte.splice(i, 1);
  if (s === akmAktiv) akmAktiv = akmStandorte[Math.min(i, akmStandorte.length - 1)];
  akmBaueStandorte();
  akmZeigeStandort();
  akmStandorteEl.querySelectorAll('.akm-standort__pick')[akmStandorte.indexOf(akmAktiv)].focus();
}

akmName.addEventListener('input', () => {
  akmAktiv.name = akmName.value;
  akmRender();
});

akmRegler.addEventListener('input', () => {
  const pos = +akmRegler.value;
  const vorher = akmWert(akmAktiv);
  akmSetRegler(pos);
  akmAktiv.werte[akmAktiv.branche.value] = akmZahl.format(akmWertAus(pos));
  akmAktiv.mehr = akmBegrenze(akmAktiv) || pos === AKM_REGLER_MAX;   // ganz rechts: vielleicht auch mehr
  akmInput.value = akmWert(akmAktiv);
  akmWarte('groesse', akmInput.value !== vorher);
});

/* ---- Auswahl als Kacheln wie im Channel Builder: Branche und bisherige
        Musikquelle ---- */
function akmBaueKacheln(el, optionen, waehle) {
  optionen.forEach(o => {
    const kachel = document.createElement('button');
    kachel.type = 'button';
    kachel.className = 'tile';
    kachel.dataset.value = o.value;
    kachel.innerHTML = `${o.icon ? icon(o.icon) : ''}<span class="tile__text"><span class="tile__label"></span></span>`;
    kachel.querySelector('.tile__label').textContent = o.label;
    if (o.zusatz) {
      const sub = document.createElement('span');
      sub.className = 'tile__sub';
      sub.textContent = o.zusatz;
      kachel.querySelector('.tile__text').append(sub);
    }
    kachel.addEventListener('click', () => waehle(o));
    el.append(kachel);
  });
}

function akmMarkiere(el, option) {
  el.querySelectorAll('.tile').forEach(t => {
    const on = t.dataset.value === option.value;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-pressed', String(on));
  });
}

akmBaueKacheln(akmBranchenEl, AKM_BRANCHEN, b => {
  if (b === akmAktiv.branche) return;
  akmAktiv.branche = b;
  akmZeigeBranche();
  akmWarte('groesse');
});

akmBaueKacheln(akmQuellenEl, AKM_QUELLEN, q => {
  if (q === akmAktiv.quelle) return;
  akmAktiv.quelle = q;
  akmZeigeQuelle();
  akmWarte('quelle');
});

/* nur Ziffern, mit Tausenderpunkten – im Eurofeld auch ein Komma mit zwei
   Stellen dahinter; der Cursor bleibt hinter demselben Zeichen */
function akmFormatiere(el, maxStellen, mitKomma = false) {
  const fremd = mitKomma ? /[^\d,]/g : /\D/g;
  let vorCursor = el.value.slice(0, el.selectionStart).replace(fremd, '').length;
  const [ganz, ...cent] = el.value.replace(fremd, '').split(',');
  const ziffern = ganz.replace(/^0+(?=\d)/, '').slice(0, maxStellen);
  let text = ziffern ? akmZahl.format(+ziffern) : '';
  if (cent.length) {
    if (!text) { text = '0'; vorCursor++; }   // „,5“ wird „0,5“
    text += `,${cent.join('').slice(0, 2)}`;
  }
  el.value = text;

  let pos = 0;
  for (let gesehen = 0; pos < text.length && gesehen < vorCursor; pos++) {
    if (/[\d,]/.test(text[pos])) gesehen++;
  }
  el.setSelectionRange(pos, pos);
}

akmInput.addEventListener('input', () => {
  const vorher = akmWert(akmAktiv);
  akmFormatiere(akmInput, AKM_MAX_STELLEN);
  akmAktiv.werte[akmAktiv.branche.value] = akmInput.value;
  akmAktiv.mehr = akmBegrenze(akmAktiv);
  if (akmAktiv.mehr) akmInput.value = akmWert(akmAktiv);
  if (akmInput.value) akmSetRegler(akmPosAus(akmZahlAus(akmInput.value)));
  akmWarte('groesse', akmInput.value !== vorher);
});

akmDienst.addEventListener('input', ev => {
  const vorher = akmDienstWert(akmAktiv);
  /* ein getippter Punkt ist ein Komma (12.99), die übrigen sind unsere Tausenderpunkte */
  if (ev.data === '.') akmDienst.setRangeText(',', akmDienst.selectionStart - 1, akmDienst.selectionStart, 'end');
  akmFormatiere(akmDienst, AKM_DIENST_STELLEN, true);
  akmAktiv.dienst[akmAktiv.quelle.value] = akmDienst.value;
  akmWarte('quelle', akmDienst.value !== vorher);
});

akmMore.addEventListener('click', () => {
  const open = akmMore.getAttribute('aria-expanded') !== 'true';
  akmMore.setAttribute('aria-expanded', String(open));
  setCollapse(akmAnnahmen, open);
});

document.getElementById('akm-angebot-btn').addEventListener('click', () => showToast('success', 'Angebot angefragt.'));
document.getElementById('akm-kontakt').addEventListener('click', () => showToast('success', 'Erstgespräch angefragt.'));

/* ---- Name im Browser-Tab, solange der Rechner offen ist; beim Verlassen
        nach oben, damit die nächste Ansicht nicht mitten in der Seite
        beginnt ---- */
const akmTabTitel = document.title;
new MutationObserver(([m]) => {
  document.title = akmView.hidden ? akmTabTitel : 'Music Service und AKM-Rechner – sounddna';
  if (akmView.hidden && m.oldValue === null) {
    akmView.parentElement.scrollTop = 0;   // schmal scrollt statt .main das Fenster
    window.scrollTo(0, 0);
  }
}).observe(akmView, { attributes: true, attributeFilter: ['hidden'], attributeOldValue: true });

/* Texte, in denen ein Wert von oben steht */
document.getElementById('akm-stand').textContent = AKM_TARIF.stand;
document.getElementById('akm-player').textContent = akmEuro(PLAYER_EINMAL);
document.getElementById('akm-angebot-text').textContent =
  `Ab ${MAX_STANDORTE + 1} Standorten erstellen wir dir ein persönliches Angebot.`;
akmGrenze.firstElementChild.textContent =
  `Ab ${akmZahl.format(AKM_TARIF.garage.max + 1)} Stellplätzen erstellen wir dir ein persönliches Angebot.`;

akmSummen.append(akmZeile());
akmBaueStandorte();
akmZeigeStandort();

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
   einheit: hinter der Größe in der Übersicht (Einzahl, Mehrzahl)
   hinweis: hinter dem i neben dem Feld, je Eintrag ein Absatz
   regler:  Spanne des Reglers (logarithmisch) und Startwert; tippen geht
   auch darüber hinaus, außer bei Garagen (AKM_TARIF.garage.max) */
const AKM_BRANCHEN = [
  { value: 'handel', label: 'Handel', icon: 'bag', tarif: 'handel',
    eingabe: 'Bespielte Fläche in m²', einheit: ['m²', 'm²'],
    hinweis: ['Gemeint ist die Fläche von Wand zu Wand in allen Räumen, in denen die Musik hörbar ist.'],
    regler: { von: 20, bis: 20000, start: 300 } },
  { value: 'gastro', label: 'Gastronomie', icon: 'utensils', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze', einheit: ['Platz', 'Plätze'],
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'hotel', label: 'Hotel', icon: 'bed', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze', einheit: ['Platz', 'Plätze'],
    hinweis: ['Restaurant, Bar, Frühstücksraum', 'Zimmer-TV und -Radio sind nicht eingerechnet.'],
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'garage', label: 'Garage, Parkhaus', icon: 'parking', tarif: 'garage',
    eingabe: 'Stellplätze', einheit: ['Stellplatz', 'Stellplätze'],
    hinweis: ['Stellplätze dieser Garage. Weitere Garagen legst du als eigenen Standort an.'],
    regler: { von: 10, bis: AKM_TARIF.garage.max, start: 400 } },
  { value: 'buero', label: 'Bürogebäude', icon: 'building', tarif: 'buero',
    eingabe: 'Bürofläche des Hauses in m²', einheit: ['m²', 'm²'],
    hinweis: ['Gänge, Stiegenhäuser, Aufzüge', 'Es zählt die Bürofläche, nicht die Fläche der Gänge und Lifte.'],
    regler: { von: 100, bis: 100000, start: 2000 } },
];

/* ---- Bisherige Musikquellen (Texte wörtlich aus dem Briefing) ----
   eurofeld: Kosten pro Monat änderbar; ohne kostet die Quelle nichts
   hinweis:  hinter dem i in ihrer Kachel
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
const akmKacheln  = () => [...akmStandorteEl.querySelectorAll('.akm-standort:not(.akm-geist)')];
const akmNamensfeld = () => akmStandorteEl.querySelector('.is-active:not(.akm-geist) .akm-standort__input');
const akmEingaben = document.getElementById('akm-eingaben');
const akmBranchenEl = document.getElementById('akm-branche');
const akmInput    = document.getElementById('akm-input');
const akmRegler   = document.getElementById('akm-regler');
const akmLabel    = document.getElementById('akm-input-label');
const akmInfo     = document.getElementById('akm-info');
const akmGrenze   = document.getElementById('akm-grenze');
const akmQuellenEl = document.getElementById('akm-quelle');
const akmEurofeld = document.getElementById('akm-eurofeld');
const akmDienst   = document.getElementById('akm-dienst');
const akmKosten   = document.getElementById('akm-kosten');
const akmKostenName = document.getElementById('akm-kosten-name');
const akmAmount   = document.getElementById('akm-amount');
const akmGesamt   = document.getElementById('akm-gesamt');
const akmDiffTitel = document.getElementById('akm-diff-titel');
const akmDiffInfo = document.getElementById('akm-diff-info');
const akmDiff     = document.getElementById('akm-diff');
const akmTeurer   = document.getElementById('akm-teurer');
const akmBetraegeEl = akmGesamt.querySelectorAll('[data-betrag]');
const akmZeilen   = document.getElementById('akm-zeilen');
const akmSummen   = document.getElementById('akm-summen');
const akmSpalten  = [...document.querySelectorAll('.akm-tabelle thead th')].map(th => th.textContent);
const akmZahl     = new Intl.NumberFormat('de-DE');   // 1.592
const akmEuro     = n => (n == null ? '–' : `${akmZahl.format(n)} €`);

const AKM_MAX_STELLEN = 7;
const AKM_DIENST_STELLEN = 5;            // vor dem Komma
const AKM_REGLER_MAX = +akmRegler.max;   // Reglerpositionen 0 … 1000

const akmZahlAus = s => Number(s.replace(/\D/g, ''));                      // 1.592 → 1592
const akmEuroAus = s => Number(s.replace(/\./g, '').replace(',', '.'));    // 1.012,99 → 1012.99

/* ---- Standorte: jeder mit Name, Branche, bisheriger Musikquelle und seinen
        Eingaben dazu (je Branche und je Quelle, sie bleiben beim Wechseln
        erhalten). Anfangs gibt es keinen, der erste beginnt als Handel mit
        „Legaler Musikdienst“ ---- */
const AKM_ERSTER = { branche: AKM_BRANCHEN[0], quelle: AKM_QUELLEN[2] };
const akmStandorte = [];
let akmAktiv = null;   // der Standort im Feld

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
   diffMusic: Unterschied zu heute, positiv = günstiger, negativ = teurer */
function akmRechne(s) {
  const n = akmZahlAus(akmWert(s));
  if (!n) return null;
  const akm         = akmJahr(s.branche.tarif, n);
  const dienstMonat = s.quelle.eurofeld ? akmEuroAus(akmDienstWert(s)) : 0;
  const dienst      = Math.round(dienstMonat * 12);   // ganze Euro, auch bei 12,99 im Monat
  const heute       = akm + dienst;
  const sdnaAkm     = 0;                              // AKM entfällt
  const sdnaMusic   = sdnaAkm + SDNA_MONAT * 12;
  const sdnaKomm    = KOMM_MONAT * 12;
  const kommerziell = akm + sdnaKomm;                 // AKM bleibt
  return { quelle: s.quelle, akm, dienst, heute, sdnaAkm, sdnaMusic, sdnaKomm, kommerziell,
    diffMusic: heute - sdnaMusic };
}

/* die Beträge daraus – und welche sich ändern, wenn jemand die Größe (oder
   Branche) bzw. die Musikquelle ändert. Die Fixpreise ändern sich nie */
const AKM_BETRAEGE = ['akm', 'dienst', 'heute', 'sdnaAkm', 'sdnaMusic', 'sdnaKomm', 'kommerziell', 'diffMusic'];
const AKM_BETROFFEN = {
  groesse: ['akm', 'heute', 'kommerziell', 'diffMusic'],
  quelle:  ['dienst', 'heute', 'diffMusic'],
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

  /* der gewählte Standort */
  if (akmAktiv) {
    const e = akmErgebnisse[akmStandorte.indexOf(akmAktiv)];
    akmKosten.classList.toggle('is-empty', !e);
    akmKostenName.textContent = akmNameVon(akmAktiv);
    akmSetze(akmAmount, laedt('akm'), akmEuro(e && e.akm));
    setCollapse(akmGrenze, akmUeberGrenze(akmAktiv));
  }

  /* die Namen in den Kacheln */
  akmKacheln().forEach((kachel, i) => {
    const name = akmNameVon(akmStandorte[i]);
    kachel.querySelector('.akm-standort__name').textContent = name;
    kachel.querySelector('.akm-standort__input').placeholder = `Standort ${i + 1}`;
    kachel.querySelector('.akm-standort__remove').setAttribute('aria-label', `${name} entfernen`);
  });

  /* alle Standorte zusammen: die Ersparnis mit sounddna music oder, wenn es
     teurer ist, der Mehrpreis und der Hinweis zur Musikquelle */
  const g = akmSumme(akmErgebnisse);
  const teurer = !!g && g.diffMusic < 0;
  akmGesamt.classList.toggle('is-empty', !g);
  akmGesamt.classList.toggle('is-angebot', !mitPreis);
  akmDiffTitel.textContent = `${teurer ? 'Teurer als heute' : 'Gesamtersparnis'} mit sounddna music`;
  akmDiffInfo.classList.toggle('is-aus', teurer);
  akmSetze(akmDiff, laedt('diffMusic'), akmEuro(g && Math.abs(g.diffMusic)));
  const quelle = teurer && akmTeurerQuelle(akmErgebnisse).value;
  [...akmTeurer.children].forEach(p => p.classList.toggle('is-aus', p.dataset.quelle !== quelle));

  /* Vergleich: heute gegen die beiden Varianten */
  akmBetraegeEl.forEach(el => akmSetze(el, laedt(el.dataset.betrag), akmEuro(g && g[el.dataset.betrag])));

  /* Übersicht: eine Zeile je Standort, zuletzt die Summen */
  akmStandorte.forEach((s, i) => akmFuelleZeile(akmZeilen.rows[i],
    [akmNameVon(s), s.branche.label, akmGroesse(s)], akmErgebnisse[i], mitPreis, s === akmAktiv));
  akmFuelleZeile(akmSummen.rows[0], ['Gesamt', '', ''], g, mitPreis, true);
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

/* ---- Kachel eines Standorts vor „Standort hinzufügen“ und seine Zeile in der
        Übersicht ---- */
function akmBaueStandort() {
  const kachel = document.createElement('div');
  kachel.className = 'akm-standort';
  kachel.innerHTML = '<button class="akm-standort__pick" type="button"><span class="akm-standort__name"></span></button>'
    + '<input class="akm-standort__input" type="text" autocomplete="off" spellcheck="false" maxlength="40" aria-label="Name des Standorts">'
    + `<button class="akm-standort__remove" type="button">${icon('x')}</button>`;
  akmAdd.before(kachel);
  akmZeilen.append(akmZeile());
}

/* Kacheln dazu oder weg: die übrigen gleiten an ihren neuen Platz, die neue
   wächst dabei in die Lücke dazwischen, die entfernte schließt sich genauso.
   Was die Reihe wechselt, blendet ein, das Feld wächst oder schrumpft mit.
   left, width und --sicht statt translate und opacity: die legt Safari auf
   eigene Ebenen mit eigenem Takt, dann ragen Kacheln kurz aus dem Feld oder
   sind falsch beschnitten */
let akmBewegung = [];

function akmMiss() {
  const feld = cssRect(akmStandorteEl);
  return new Map([...akmStandorteEl.children].map(el => {
    const r = cssRect(el);
    return [el, { x: r.left - feld.left, y: Math.round(r.top - feld.top), breite: r.width, sicht: getComputedStyle(el).opacity }];
  }));
}

function akmGleite(aendere) {
  /* läuft noch eine, geht es von dort weiter, wo die Kacheln gerade sind */
  akmStandorteEl.querySelectorAll('.akm-geist').forEach(g => g.remove());
  const vorher = akmMiss();
  const hoehe = cssRect(akmStandorteEl).height;
  const zeilen = new Set(akmZeilen.rows);
  akmBewegung.forEach(a => a.cancel());
  akmBewegung = [];
  akmStandorteEl.classList.remove('is-bewegt');
  aendere();
  if (reducedMotion.matches) return;

  const nachher = akmMiss();
  const feld = cssRect(akmStandorteEl);
  const kacheln = [...nachher.keys()];
  const stil = getComputedStyle(akmView);
  const zeit = { duration: parseFloat(stil.getPropertyValue('--dur')), easing: stil.getPropertyValue('--ease').trim(), fill: 'both' };
  const bewege = (el, von, bis, versatz) => akmBewegung.push(el.animate({
    left: [`${von.x - versatz}px`, `${bis.x - versatz}px`],
    width: [`${von.breite}px`, `${bis.breite}px`],
    ...(von.breite ? {} : { paddingInline: ['0px', getComputedStyle(el).paddingInlineStart] }),   // sonst nie schmaler als sein Polster
    '--sicht': [von.sicht, bis.sicht],
  }, zeit));
  /* in derselben Reihe geblieben? */
  const blieb = (el, y) => vorher.get(el)?.y === y && nachher.get(el)?.y === y;

  kacheln.forEach((el, i) => {
    const neu = nachher.get(el);
    let von = vorher.get(el);
    if (!blieb(el, neu.y)) {
      const davor = vorher.get(kacheln[i - 1]);
      von = { ...neu, sicht: 0 };
      if (blieb(kacheln[i + 1], neu.y)) Object.assign(von, { x: vorher.get(kacheln[i + 1]).x, breite: 0 });
      else if (blieb(kacheln[i - 1], neu.y) && davor.x + davor.breite > feld.width - 1) Object.assign(von, { x: feld.width, breite: 0 });
    }
    bewege(el, von, neu, neu.x);
  });

  const geister = [...vorher.keys()].filter(el => !nachher.has(el));
  geister.forEach(el => {
    const alt = vorher.get(el);
    const danach = kacheln.find(k => blieb(k, alt.y) && vorher.get(k).x > alt.x);
    el.classList.add('akm-geist');
    el.inert = true;
    el.style.top = `${alt.y}px`;
    akmStandorteEl.append(el);
    bewege(el, alt, danach ? { x: nachher.get(danach).x, breite: 0, sicht: 0 } : { ...alt, sicht: 0 }, 0);
  });

  if (hoehe !== feld.height) akmBewegung.push(akmStandorteEl.animate({ height: [`${hoehe}px`, `${feld.height}px`] }, zeit));
  [...akmZeilen.rows].filter(z => !zeilen.has(z)).forEach(z => akmBewegung.push(z.animate({ opacity: [0, 1] }, zeit)));

  akmStandorteEl.classList.add('is-bewegt');
  const diese = akmBewegung;
  Promise.all(diese.map(a => a.finished)).then(() => {
    geister.forEach(el => el.remove());
    akmStandorteEl.classList.remove('is-bewegt');
    diese.forEach(a => a.cancel());
  }, () => {});   // abgebrochen: die nächste hat schon übernommen
}

function akmMarkiereStandort() {
  akmKacheln().forEach((kachel, i) => {
    const on = akmStandorte[i] === akmAktiv;
    kachel.classList.toggle('is-active', on);
    kachel.querySelector('.akm-standort__pick').setAttribute('aria-pressed', String(on));
  });
}

/* Cursor in den Namen – beim Antippen am Touchscreen nicht, dort ginge jedes
   Mal die Tastatur auf */
function akmFokus(ev) {
  const name = akmNamensfeld();
  if (!ev.detail) (name || akmAdd).focus();   // mit der Tastatur
  else if (name && matchMedia('(hover: hover)').matches) name.focus();
}

/* den gewählten Standort ins Feld, ohne Standort bleibt es leer */
function akmZeigeStandort() {
  akmEingaben.hidden = !akmAktiv;
  if (akmAktiv) {
    akmZeigeQuelle();
    akmZeigeBranche();
  }
  akmRechneNeu();
}

function akmZeigeBranche() {
  const b = akmAktiv.branche;
  akmMarkiere(akmBranchenEl, b);
  akmLabel.textContent = b.eingabe;
  akmZeigeHinweis(akmInfo, b.hinweis);
  if (akmBegrenze(akmAktiv)) akmAktiv.mehr = true;
  akmInput.value = akmWert(akmAktiv);
  akmRegler.disabled = !akmMax(akmAktiv);   // die anderen Garagen haben die Grenze schon erreicht
  akmSetRegler(akmPosAus(akmZahlAus(akmInput.value)));
}

/* das Eurofeld blendet weich ein und aus; beim Ausblenden bleibt sein Inhalt
   stehen, damit nichts springt */
function akmZeigeQuelle() {
  const q = akmAktiv.quelle;
  akmMarkiere(akmQuellenEl, q);
  if (q.eurofeld) akmDienst.value = akmDienstWert(akmAktiv);
  akmEurofeld.classList.toggle('is-aus', !q.eurofeld);
}

/* Hinweis hinter dem i neben einem Titel, je Satz ein Absatz; ohne Hinweis
   kein i */
function akmZeigeHinweis(info, saetze) {
  info.classList.toggle('is-aus', !saetze);
  if (saetze) info.nextElementSibling.replaceChildren(...saetze.map(akmAbsatz));
}

function akmAbsatz(text) {
  const p = document.createElement('p');
  p.textContent = text;
  return p;
}

/* er erscheint über dem Titel (bzw. der Kachel) oder darunter, wenn er oben
   nicht ganz ins Bild passt und unten mehr Platz ist (body-Polster: die mobile
   Kopfleiste) */
function akmRichteHinweis(info) {
  const tip = info.nextElementSibling;
  const richte = () => {
    const r = cssRect(info);
    const oben = r.top - parseFloat(getComputedStyle(document.body).paddingTop);
    const unten = innerHeight / uiZoom() - r.bottom;
    tip.classList.toggle('akm-tip--unten', oben < tip.offsetHeight + 28 && unten > oben);
  };
  info.addEventListener('pointerenter', richte);
  info.closest('button').addEventListener('focus', richte);
}

akmView.querySelectorAll('.akm-info').forEach(akmRichteHinweis);

akmStandorteEl.addEventListener('click', ev => {
  const i = akmKacheln().indexOf(ev.target.closest('.akm-standort'));
  if (i < 0) return;
  if (ev.target.closest('.akm-standort__remove')) akmEntferne(i);
  else if (akmStandorte[i] !== akmAktiv) {
    akmAktiv = akmStandorte[i];
    akmMarkiereStandort();
    akmZeigeStandort();
  } else return;
  akmFokus(ev);
});

/* neuer Standort hinten: Branche, Größe und Musikquelle wie beim gewählten,
   nur ohne Namen – der Name ist gleich zum Tippen bereit */
akmAdd.addEventListener('click', () => {
  const vorlage = akmAktiv || AKM_ERSTER;
  akmAktiv = { ...vorlage, name: '', werte: { ...vorlage.werte }, dienst: { ...vorlage.dienst } };
  akmStandorte.push(akmAktiv);
  akmGleite(() => {
    akmBaueStandort();
    akmMarkiereStandort();
    akmZeigeStandort();
  });
  akmNamensfeld().focus();
});

/* war er gewählt, rückt der nächste nach (am Ende der vorige, nach dem letzten
   keiner) */
function akmEntferne(i) {
  const [s] = akmStandorte.splice(i, 1);
  if (s === akmAktiv) akmAktiv = akmStandorte[Math.min(i, akmStandorte.length - 1)] || null;
  akmGleite(() => {
    akmKacheln()[i].remove();
    akmZeilen.deleteRow(i);
    akmMarkiereStandort();
    akmZeigeStandort();
  });
}

akmStandorteEl.addEventListener('input', ev => {
  akmAktiv.name = ev.target.value;
  akmRender();
});

akmStandorteEl.addEventListener('keydown', ev => {
  if (ev.key === 'Enter' && ev.target.matches('.akm-standort__input')) ev.target.blur();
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
    kachel.innerHTML = `${o.icon ? icon(o.icon) : ''}<span class="tile__label"></span>`;
    kachel.querySelector('.tile__label').textContent = o.label;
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

/* das i in der Kachel: am Touchscreen zeigt Tippen nur den Hinweis, sonst
   gehört es zur Kachel. Mit der Tastatur erscheint er, sobald sie dran ist */
AKM_QUELLEN.filter(q => q.hinweis).forEach(q => {
  const kachel = akmQuellenEl.querySelector(`[data-value="${q.value}"]`);
  const tipId = `akm-tip-${q.value}`;
  kachel.insertAdjacentHTML('beforeend',
    `<span class="akm-info" aria-hidden="true">${icon('info')}</span><span class="akm-tip" id="${tipId}" role="tooltip"></span>`);
  kachel.setAttribute('aria-label', q.label);
  kachel.setAttribute('aria-describedby', tipId);
  kachel.lastElementChild.textContent = q.hinweis;
  const info = kachel.querySelector('.akm-info');
  info.addEventListener('click', ev => { if (matchMedia('(hover: none)').matches) ev.stopPropagation(); });
  akmRichteHinweis(info);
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

document.getElementById('akm-angebot-btn').addEventListener('click', () => showToast('success', 'Angebot angefragt.'));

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
akmGesamt.querySelectorAll('.akm-player').forEach(el => { el.textContent = akmEuro(PLAYER_EINMAL); });
document.getElementById('akm-angebot-text').textContent =
  `Ab ${MAX_STANDORTE + 1} Standorten erstellen wir dir ein persönliches Angebot.`;
akmGrenze.firstElementChild.textContent =
  `Ab ${akmZahl.format(AKM_TARIF.garage.max + 1)} Stellplätzen erstellen wir dir ein persönliches Angebot.`;

/* die Hinweise, wenn sounddna music mehr kostet, liegen übereinander: ihr
   Platz bleibt immer gleich groß, der passende blendet ein */
akmTeurer.append(...AKM_QUELLEN.map(q => {
  const p = akmAbsatz(q.teurer);
  p.className = 'akm-text is-aus';
  p.dataset.quelle = q.value;
  return p;
}));

akmSummen.append(akmZeile());
akmZeigeStandort();

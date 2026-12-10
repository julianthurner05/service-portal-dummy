/* ================================================================
   AKM-ERSPARNISRECHNER – Schritt 1: AKM-Kosten pro Jahr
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

  garage: {                    // § 61 B, Jahressätze pro Stellplatz
    grenze: 5000,
    satzBis: 1.55,
    satzDarueber: 1.42,
    /* offen, der Vertrag sagt es nicht: 'alle' = ab 5.001 gilt der niedrigere
       Satz für alle Stellplätze (wie im Briefing), 'darueber' = nur für die
       Stellplätze über 5.000 */
    staffel: 'alle',
  },

  buero: {                     // § 61 A, Gänge, Stiegenhäuser, Aufzüge
    proAngefangene: 50,        // m² Bürofläche
    satzMonat: 0.43,
  },
};

/* ---- Unser Preis: ERFUNDEN, ein Platzhalter, bis die echten Preise
        feststehen. Netto pro Standort und Jahr, als Spanne: ein Anteil an den
        AKM-Kosten des Standorts je nach Branche, der mit der Größe sinkt
        (Mengenrabatt); die Spanne reicht 20 % unter und über die Mitte. So
        wächst der Preis mit Branche und Größe und bleibt immer weit unter dem
        bisherigen Betrag (höchstens 0,32 × 1,2 ≈ 38 % der AKM-Kosten) ---- */
const SDNA_PREIS = {
  anteil: { handel: 0.30, gastro: 0.32, hotel: 0.30, garage: 0.26, buero: 0.24 },
  mengenrabatt: 0.3,   // am oberen Ende des Reglers 30 % weniger Anteil
  spanne: 0.2,
};

function sdnaJahr(branche, n, akm) {
  const mitte = akm * SDNA_PREIS.anteil[branche.value]
    * (1 - SDNA_PREIS.mengenrabatt * akmGroesse(branche, n));
  return {
    von: akmRund(mitte * (1 - SDNA_PREIS.spanne)),
    bis: akmRund(mitte * (1 + SDNA_PREIS.spanne)),
  };
}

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
  garage: s => {
    const g = AKM_TARIF.garage;
    if (s <= g.grenze) return s * g.satzBis;
    return g.staffel === 'alle' ? s * g.satzDarueber : g.grenze * g.satzBis + (s - g.grenze) * g.satzDarueber;
  },
  buero:  b => Math.ceil(b / AKM_TARIF.buero.proAngefangene) * AKM_TARIF.buero.satzMonat * 12,
};

/* Ergebnis in ganzen Euro – gerundet wird erst hier, ganz am Ende */
function akmJahr(tarif, n) {
  const exakt = AKM_ENTGELT[tarif](n) * AKM_ZUSCHLAG;
  return Math.round(+exakt.toFixed(6));
}

/* ---- Branchen: genau ein Eingabefeld je Branche ----
   zusatz: steht klein unter dem Namen auf der Kachel
   regler: Spanne des Reglers (logarithmisch) und Startwert; tippen geht
   auch darüber hinaus */
const AKM_BRANCHEN = [
  { value: 'handel', label: 'Handel', icon: 'bag', tarif: 'handel',
    eingabe: 'Bespielte Fläche in m²',
    hinweis: 'Gemeint ist die Fläche von Wand zu Wand in allen Räumen, in denen die Musik hörbar ist.',
    regler: { von: 20, bis: 20000, start: 300 } },
  { value: 'gastro', label: 'Gastronomie', icon: 'utensils', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze',
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'hotel', label: 'Hotel', zusatz: 'Restaurant, Bar, Frühstücksraum', icon: 'bed', tarif: 'gastro',
    eingabe: 'Verabreichungsplätze',
    regler: { von: 1, bis: 500, start: 40 } },
  { value: 'garage', label: 'Garage, Parkhaus', icon: 'parking', tarif: 'garage',
    eingabe: 'Stellplätze des Betreibers gesamt',
    hinweis: 'Es zählen alle Stellplätze des Betreibers über alle Standorte.',
    regler: { von: 10, bis: 10000, start: 400 } },
  { value: 'buero', label: 'Bürogebäude', zusatz: 'Gänge, Stiegenhäuser, Aufzüge', icon: 'building', tarif: 'buero',
    eingabe: 'Bürofläche des Hauses in m²',
    hinweis: 'Es zählt die Bürofläche, nicht die Fläche der Gänge und Lifte.',
    regler: { von: 100, bis: 100000, start: 2000 } },
];

/* ---- Ansicht ---- */
const akmStandorteEl = document.getElementById('akm-standorte');
const akmAdd      = document.getElementById('akm-add');
const akmName     = document.getElementById('akm-name');
const akmInput    = document.getElementById('akm-input');
const akmRegler   = document.getElementById('akm-regler');
const akmLabel    = document.getElementById('akm-input-label');
const akmInfo     = document.getElementById('akm-info');
const akmResult   = document.getElementById('akm-result');
const akmAmount   = document.getElementById('akm-amount');
const akmMore     = document.getElementById('akm-more');
const akmAnnahmen = document.getElementById('akm-annahmen');
const akmDienst   = document.getElementById('akm-dienst');
const akmCompare  = document.getElementById('akm-compare');
const akmBisher   = document.getElementById('akm-bisher');
const akmBisherTeile = document.getElementById('akm-bisher-parts');
const akmSdna     = document.getElementById('akm-sdna');
const akmDiffLabel = document.getElementById('akm-diff-label');
const akmDiff     = document.getElementById('akm-diff');
const akmZahl     = new Intl.NumberFormat('de-DE');   // 1.592
const akmEuro     = n => `${n === null ? '–' : akmZahl.format(n)} €`;
/* Spanne mit Bis-Strich: umbrechen darf sie nur hinter dem Strich */
const akmSpanne   = r => r.von === r.bis ? akmEuro(r.von)
  : `${akmZahl.format(r.von)} – ${akmZahl.format(r.bis)} €`;

const AKM_MAX_STELLEN = 7;
const AKM_DIENST_STELLEN = 5;
const AKM_REGLER_MAX = +akmRegler.max;   // Reglerpositionen 0 … 1000

const akmZahlAus = s => Number(s.replace(/\D/g, ''));

/* ---- Standorte: jeder mit Name, Branche, seiner Eingabe je Branche (bleibt
        beim Wechseln der Branche erhalten) und seinem Musikdienst ---- */
const akmStandorte = [{ name: '', branche: AKM_BRANCHEN[0], werte: {}, dienst: '' }];
let akmAktiv = akmStandorte[0];   // der Standort im Feld

/* ohne Namen heißt er nach seinem Platz in der Reihe */
const akmNameVon = s => s.name.trim() || `Standort ${akmStandorte.indexOf(s) + 1}`;

/* seine Eingabe in der gewählten Branche, bis zum ersten Tippen der Startwert */
const akmWert = s => s.werte[s.branche.value] ?? akmZahl.format(s.branche.regler.start);

/* jeder Standort für sich, pro Jahr: AKM, bisher (AKM + Musikdienst),
   sounddna und Ersparnis als Spanne; null, solange die Größe fehlt */
function akmRechne(s) {
  const n = akmZahlAus(akmWert(s));
  if (!n) return null;
  const akm = akmJahr(s.branche.tarif, n);
  const dienst = akmZahlAus(s.dienst) * 12;
  const bisher = akm + dienst;
  const sdna = sdnaJahr(s.branche, n, akm);
  return { akm, dienst, bisher, sdna, ersparnis: { von: bisher - sdna.bis, bis: bisher - sdna.von } };
}

/* die Summen: die einzeln gerechneten Standorte zusammengezählt (ohne die,
   denen die Größe fehlt) */
function akmSumme(ergebnisse) {
  const da = ergebnisse.filter(Boolean);
  if (!da.length) return null;
  const summe = f => da.reduce((t, e) => t + f(e), 0);
  return {
    akm: summe(e => e.akm),
    dienst: summe(e => e.dienst),
    bisher: summe(e => e.bisher),
    sdna: { von: summe(e => e.sdna.von), bis: summe(e => e.sdna.bis) },
    ersparnis: { von: summe(e => e.ersparnis.von), bis: summe(e => e.ersparnis.bis) },
  };
}

/* wo n in der Spanne des Reglers liegt: 0 … 1 auf logarithmischer Skala */
function akmGroesse(branche, n) {
  const { von, bis } = branche.regler;
  return Math.log(Math.min(Math.max(n, von), bis) / von) / Math.log(bis / von);
}

/* Regler ↔ Wert auf logarithmischer Skala */
function akmWertAus(pos) {
  const { von, bis } = akmAktiv.branche.regler;
  return von * (bis / von) ** (pos / AKM_REGLER_MAX);
}

const akmPosAus = n => akmGroesse(akmAktiv.branche, n) * AKM_REGLER_MAX;

/* runde Werte beim Ziehen und für unseren Preis: zwei gültige Stellen
   (347 → 350, 12.345 → 12.000) */
function akmRund(v) {
  if (v < 10) return Math.max(1, Math.round(v));
  const stelle = 10 ** (Math.floor(Math.log10(v)) - 1);
  return Math.round(v / stelle) * stelle;
}

function akmSetRegler(pos) {
  akmRegler.value = pos;
  akmRegler.style.setProperty('--fill', `${(pos / AKM_REGLER_MAX) * 100}%`);
}

function akmRender() {
  const ergebnisse = akmStandorte.map(akmRechne);

  /* Schritt 1: der gewählte Standort */
  const e = ergebnisse[akmStandorte.indexOf(akmAktiv)];
  akmResult.classList.toggle('is-empty', !e);
  akmAmount.textContent = akmEuro(e ? e.akm : null);

  /* jede Pille: Name und Ersparnis ihres Standorts */
  akmStandorteEl.querySelectorAll('.akm-standort').forEach((pille, i) => {
    const s = akmStandorte[i], r = ergebnisse[i];
    pille.classList.toggle('is-empty', !r);
    pille.querySelector('.akm-standort__name').textContent = akmNameVon(s);
    pille.querySelector('.akm-standort__amount').textContent = r ? akmSpanne(r.ersparnis) : '– €';
    pille.querySelector('.akm-standort__remove')?.setAttribute('aria-label', `${akmNameVon(s)} entfernen`);
  });

  /* Schritt 2: bisher (AKM + Musikdienst) gegen sounddna, alle Standorte
     zusammen */
  const g = akmSumme(ergebnisse);
  akmCompare.classList.toggle('is-empty', !g);
  akmBisher.textContent = akmEuro(g ? g.bisher : null);
  /* Aufschlüsselung nur mit Musikdienst – sonst wäre es nur der AKM-Betrag noch einmal */
  akmBisherTeile.textContent = g && g.dienst
    ? `AKM ${akmEuro(g.akm)} + Musikdienst ${akmEuro(g.dienst)}` : '';
  akmBisherTeile.hidden = !akmBisherTeile.textContent;
  akmSdna.textContent = g ? akmSpanne(g.sdna) : '– €';
  akmDiffLabel.textContent = akmStandorte.length > 1 ? 'Ersparnis gesamt' : 'Ersparnis';
  akmDiff.textContent = g ? akmSpanne(g.ersparnis) : '– €';

  akmPasseEin(akmAmount);
  akmPasseEin(akmDiff);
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
const akmBetragUnter = new Map([akmAmount, akmDiff].map(b =>
  [b.closest('.akm-result, .akm-compare__cell').querySelector('.akm-title'), b]));
const akmBreitenRO = new ResizeObserver(eintraege =>
  eintraege.forEach(e => akmPasseEin(akmBetragUnter.get(e.target))));
akmBetragUnter.forEach((_, titel) => akmBreitenRO.observe(titel));

/* ---- Standort-Pillen vor „Standort hinzufügen“; entfernen lässt sich ein
        Standort erst, wenn es mindestens zwei gibt ---- */
function akmBaueStandorte() {
  akmStandorteEl.querySelectorAll('.akm-standort').forEach(p => p.remove());
  akmStandorte.forEach(() => {
    const pille = document.createElement('div');
    pille.className = 'akm-standort';
    pille.innerHTML = '<button class="akm-standort__pick" type="button">'
      + '<span class="akm-standort__name"></span>'
      + '<span class="akm-standort__sum"><span class="akm-standort__amount"></span> Ersparnis</span>'
      + '</button>'
      + (akmStandorte.length > 1 ? `<button class="akm-standort__remove" type="button">${icon('x')}</button>` : '');
    akmStandorteEl.insertBefore(pille, akmAdd);
  });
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
  akmDienst.value = akmAktiv.dienst;
  akmMarkiere();
  akmZeigeBranche();
}

function akmZeigeBranche() {
  const b = akmAktiv.branche;
  akmLabel.textContent = b.eingabe;
  /* Hinweis als Tooltip am Info-Icon, ohne Hinweis kein Icon */
  akmInfo.hidden = !b.hinweis;
  if (b.hinweis) {
    akmInfo.dataset.tip = b.hinweis;
    akmInfo.setAttribute('aria-label', b.hinweis);
  }
  akmInput.value = akmWert(akmAktiv);
  akmSetRegler(akmPosAus(akmZahlAus(akmInput.value) || b.regler.von));
  akmRender();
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

/* neuer Standort hinten: Branche, Größe und Musikdienst wie beim gewählten,
   nur ohne Namen – der Name ist gleich zum Tippen bereit */
akmAdd.addEventListener('click', () => {
  akmAktiv = { name: '', branche: akmAktiv.branche, werte: { ...akmAktiv.werte }, dienst: akmAktiv.dienst };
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
  const n = akmRund(akmWertAus(+akmRegler.value));
  akmSetRegler(+akmRegler.value);
  akmInput.value = akmZahl.format(n);
  akmAktiv.werte[akmAktiv.branche.value] = akmInput.value;
  akmRender();
});

/* Branche als Kacheln wie im Channel Builder */
const akmBranchenEl = document.getElementById('akm-branche');

AKM_BRANCHEN.forEach(b => {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'tile';
  el.dataset.value = b.value;
  el.innerHTML = `${icon(b.icon)}<span class="tile__text"><span class="tile__label"></span><span class="tile__sub"></span></span>`;
  el.querySelector('.tile__label').textContent = b.label;
  el.querySelector('.tile__sub').textContent = b.zusatz || '';
  el.querySelector('.tile__sub').hidden = !b.zusatz;
  el.addEventListener('click', () => {
    if (b === akmAktiv.branche) return;
    akmAktiv.branche = b;
    akmMarkiere();
    akmZeigeBranche();
  });
  akmBranchenEl.appendChild(el);
});

function akmMarkiere() {
  akmBranchenEl.querySelectorAll('.tile').forEach(t => {
    const on = t.dataset.value === akmAktiv.branche.value;
    t.classList.toggle('is-active', on);
    t.setAttribute('aria-pressed', String(on));
  });
}

/* nur Ziffern, mit Tausenderpunkten; der Cursor bleibt hinter derselben Ziffer.
   Liefert die Zahl (0 bei leerem Feld) */
function akmFormatiere(el, maxStellen) {
  const vorCursor = el.value.slice(0, el.selectionStart).replace(/\D/g, '').length;
  const ziffern = el.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, maxStellen);
  const text = ziffern ? akmZahl.format(+ziffern) : '';
  el.value = text;

  let pos = 0;
  for (let gesehen = 0; pos < text.length && gesehen < vorCursor; pos++) {
    if (/\d/.test(text[pos])) gesehen++;
  }
  el.setSelectionRange(pos, pos);
  return +ziffern;
}

akmInput.addEventListener('input', () => {
  const n = akmFormatiere(akmInput, AKM_MAX_STELLEN);
  if (n) akmSetRegler(akmPosAus(n));
  akmAktiv.werte[akmAktiv.branche.value] = akmInput.value;
  akmRender();
});

akmDienst.addEventListener('input', () => {
  akmFormatiere(akmDienst, AKM_DIENST_STELLEN);
  akmAktiv.dienst = akmDienst.value;
  akmRender();
});

akmMore.addEventListener('click', () => {
  const open = akmMore.getAttribute('aria-expanded') !== 'true';
  akmMore.setAttribute('aria-expanded', String(open));
  setCollapse(akmAnnahmen, open);
});

document.getElementById('akm-stand').textContent = AKM_TARIF.stand;
akmBaueStandorte();
akmZeigeStandort();

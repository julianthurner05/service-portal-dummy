/* ================================================================
   SPOT CREATION – Formular, Karten, Zustände, Suche
   Eingeplant wird nur im Calendar („Add spots“ holt Spots von hier in die
   Liste). Die Karten zeigen den Stand nur an: Ready – steht in der Liste,
   Scheduled – steckt in einer Schedule, die läuft oder noch kommt.
   ================================================================ */

const cardTemplate   = document.getElementById('card-template');
const titleInput     = document.getElementById('spot-title');
const textFirst      = document.getElementById('text-first');
const textSecond     = document.getElementById('text-second');
const searchInput    = document.getElementById('history-search');
const showDeletedBtn = document.getElementById('history-show-deleted');
const langToggle    = document.getElementById('lang-toggle');
const langToggleIcon = document.getElementById('lang-toggle-icon');
const firstLangLabel = document.getElementById('first-lang-label');
const secondLangArea = document.getElementById('second-lang-area');
const createBtn      = document.getElementById('create-btn'); /* EXTRA: Create */
const composerWords    = document.getElementById('composer-words');
const composerDuration = document.getElementById('composer-duration');
const creationBlock    = document.getElementById('creation-block');

/* ---- Second Language ---- */
let secondLangOpen = true;

function setSecondLang(open) {
  secondLangOpen = open;
  setCollapse(secondLangArea, open);
  langToggle.setAttribute('aria-expanded', String(open));
  langToggleIcon.innerHTML = open ? ICON_MINUS : ICON_PLUS;
  firstLangLabel.textContent = open ? 'First Language' : 'Announcement Text';
  if (open) {
    autosize(textSecond);
    textSecond.focus({ preventScroll: true });
  }
  updateComposerStats();
}

langToggle.addEventListener('click', () => setSecondLang(!secondLangOpen));

/* ---- Wortzahl & geschätzte Sprechdauer (~2,3 Wörter pro Sekunde) ----
   Das SpotTool zeigt die Dauer kurz (0:31) und daneben die Höchstlänge
   eines Spots; die lange Form (00:31) gehört zum archivierten SpotTool (alt)
   und ist in css/spottool2.css ausgeblendet */
const countWords = t => (t.trim().match(/\S+/g) || []).length;
const SPOT_MAX_SEC = 50;
const shortTime = sec => `${Math.floor(sec / 60)}:${pad2(sec % 60)}`;

function updateComposerStats() {
  const w1 = countWords(textFirst.value);
  const w2 = secondLangOpen ? countWords(textSecond.value) : 0;
  const total = w1 + w2;
  const sec = Math.round(total / 2.3);
  composerWords.innerHTML = `<strong>${total}</strong> words${w2 ? ` · ${w1} / ${w2}` : ''}`;
  composerDuration.innerHTML = `~ <strong class="composer__time">${formatTime(sec)}</strong>`
    + `<strong class="composer__time-short">${shortTime(sec)}</strong>`
    + `<span class="composer__max"> / ${shortTime(SPOT_MAX_SEC)}</span> spoken`;
}

/* ---- Entwurf: Punkt am Menüpunkt, sobald sich etwas seit dem letzten
        Reset (Laden, Create, Clear all) geändert hat ---- */
const composerSnapshot = () => JSON.stringify([titleInput.value, textFirst.value, textSecond.value]);
let creationInitial = composerSnapshot();

function updateCreationDraft() {
  setDraftDot('spot-creation', composerSnapshot() !== creationInitial);
}

function onComposerInput() {
  autosize(textFirst);
  autosize(textSecond);
  updateComposerStats();
  updateCreationDraft();
}

/* ---- Fehler direkt am Feld: Linie und Label rot, die Meldung darunter;
        verschwindet, sobald man in dem Feld schreibt ---- */
const titleField = titleInput.closest('.title-field');
const firstBlock = textFirst.closest('.lang-block');

/* am Handy ist das Feld höher als seine Texte: ein Tipp auf die freie Fläche
   schreibt im Text darüber (bzw. im zweiten) weiter */
const composerFields = document.querySelector('.composer__fields');
let pressedText = false;               /* im Text gedrückt (Markieren) und erst daneben losgelassen: nichts tun */
composerFields.addEventListener('pointerdown', e => { pressedText = Boolean(e.target.closest('textarea, button')); });
composerFields.addEventListener('click', e => {
  if (pressedText || e.target.closest('textarea, button')) return;
  (e.target.closest('.lang-collapse') ? textSecond : textFirst).focus();
});

function setFieldError(field, holder, message) {
  let note = holder.querySelector('.field-error');
  holder.classList.toggle('has-error', Boolean(message));
  if (!message) {
    note?.remove();
    field.removeAttribute('aria-invalid');
    field.removeAttribute('aria-describedby');
    return;
  }
  if (!note) {
    note = document.createElement('p');
    note.className = 'field-error';
    note.id = `${field.id}-error`;
    holder.appendChild(note);
  }
  note.textContent = message;
  field.setAttribute('aria-invalid', 'true');
  field.setAttribute('aria-describedby', note.id);
}

const clearFieldErrors = () => {
  setFieldError(titleInput, titleField, null);
  setFieldError(textFirst, firstBlock, null);
};

/* „Clear all“ lässt sich zurücknehmen – bis man wieder schreibt */
let dismissClearUndo = null;
const dropClearUndo = () => { dismissClearUndo?.(); dismissClearUndo = null; };

[textFirst, textSecond].forEach(el => el.addEventListener('input', () => {
  dropClearUndo();
  onComposerInput();
}));
textFirst.addEventListener('input', () => setFieldError(textFirst, firstBlock, null));
titleInput.addEventListener('input', () => {
  dropClearUndo();
  setFieldError(titleInput, titleField, null);
  updateCreationDraft();
});

/* Felder leeren und den Leerzustand als neue Basis merken */
function resetComposer() {
  titleInput.value = '';
  textFirst.value = '';
  textSecond.value = '';
  creationInitial = composerSnapshot();
  clearFieldErrors();
  onComposerInput();
}

document.getElementById('composer-clear').addEventListener('click', () => {
  const before = { title: titleInput.value, first: textFirst.value, second: textSecond.value, initial: creationInitial };
  const hadText = before.title || before.first || before.second;
  resetComposer();
  titleInput.focus({ preventScroll: true });
  if (!hadText) return;
  dropClearUndo();
  dismissClearUndo = showToast('success', 'Fields cleared.', {
    label: 'Undo',
    run: () => {
      dismissClearUndo = null;
      titleInput.value = before.title;
      textFirst.value = before.first;
      textSecond.value = before.second;
      creationInitial = before.initial;
      onComposerInput();
      titleInput.focus({ preventScroll: true });
    },
  });
});

/* Geöffnete Höhe des Blocks als min-height merken (oben verankert) */
function freezeCreationHeight() {
  if (creationView.hidden) return;
  creationBlock.style.minHeight = '';
  creationBlock.style.minHeight = creationBlock.offsetHeight + 'px';
}

document.fonts.ready.then(() => {
  [textFirst, textSecond].forEach(autosize);
  freezeCreationHeight();
});
window.addEventListener('resize', () => { if (secondLangOpen) freezeCreationHeight(); });

/* Höhe neu messen, sobald sich die Breite eines Felds ändert – auch beim
   Sichtbarwerden: in einer versteckten View misst ein Textfeld 0 */
const fieldWidths = new WeakMap();
const fieldObserver = new ResizeObserver(entries => {
  let grew = false;
  entries.forEach(({ target, contentRect }) => {
    if (fieldWidths.get(target) === contentRect.width) return;
    fieldWidths.set(target, contentRect.width);
    if (contentRect.width) { autosize(target); grew = true; }
  });
  if (grew && secondLangOpen) freezeCreationHeight();
});
[textFirst, textSecond].forEach(el => fieldObserver.observe(el));

onComposerInput();

/* ---------------------------------------------------------------
   Karten
   --------------------------------------------------------------- */

/** Zustand: null | 'pending' | 'new' | 'error' | 'deleted' */
function setCardState(card, state) {
  card.classList.remove('card--pending', 'card--new', 'card--error', 'card--deleted');
  if (state) card.classList.add(`card--${state}`);
  card._state.status = state;

  card.querySelector('.badge--pending').hidden = state !== 'pending';
  card.querySelector('.badge--new').hidden = state !== 'new';
  card.querySelector('.badge--failed').hidden = state !== 'error';

  if (state === 'deleted' || state === 'error' || state === 'pending') card._player.stop();
  if (state === 'deleted') {
    card.querySelector('.badge--scheduled').hidden = true;
    card.querySelector('.badge--received').hidden = true;
    card.querySelector('.badge--ready').hidden = true;
  }
}

/** options: { title, date, duration, received, texts, status, isNew } */
function createCard(options) {
  const frag = cardTemplate.content.cloneNode(true);
  const card = frag.querySelector('.card');

  card.querySelector('.card__date').textContent = options.date;
  card.querySelector('.card__title').textContent = options.title;
  card.querySelector('.badge--received').hidden = !options.received;
  if (options.isNew) card.classList.add('card--new-anim');

  card._state = {
    duration: options.duration,
    status: null,
    texts: options.texts ?? { first: '', second: '' },
    title: options.title,
  };

  card._player = createPlayer({
    playBtn: card.querySelector('.play-btn'),
    slider: card.querySelector('.slider'),
    timeEl: card.querySelector('.card__time'),
    duration: options.duration,
  });

  wireCardMenu(card);
  if (options.status) setCardState(card, options.status);
  return card;
}

function wireCardMenu(card) {
  const kebab = card.querySelector('.kebab');
  const menu  = card.querySelector('.context-menu');

  kebab.addEventListener('click', e => {
    e.stopPropagation();
    const willOpen = menu.hidden;
    closeAllMenus();
    if (willOpen) {
      menu.hidden = false;
      kebab.classList.add('is-open');
    }
  });

  menu.addEventListener('click', e => {
    const item = e.target.closest('.context-menu__item');
    if (!item) return;
    e.stopPropagation();

    switch (item.dataset.action) {
      case 'receive':
        card.querySelector('.badge--received').hidden = false;
        break;
      case 'reuse':
        dropClearUndo();
        clearFieldErrors();
        titleInput.value = card._state.title;
        textFirst.value = card._state.texts.first;
        textSecond.value = card._state.texts.second;
        setSecondLang(Boolean(card._state.texts.second.trim()));
        onComposerInput();
        titleInput.focus({ preventScroll: true });
        break;
      case 'delete':
        closeAllMenus();
        deleteSpot(card);
        return;
    }
    closeAllMenus();
  });
}

/* ---- Löschen: steckt der Spot in Schedules der Liste, erst nachfragen –
        die bleiben dann leer stehen bzw. fallen aus der Liste (plan.js).
        Danach lässt es sich über die Meldung zurücknehmen ---- */
async function deleteSpot(card) {
  const title = card._state.title;
  const listed = spots.filter(s => !s.retired && s.ready && entrySpot(s) === title);
  if (listed.length) {
    const placed = listed.filter(entryPlaced);
    const text = !placed.length ? 'It will leave the Scheduling Spots list.'
      : placed.length === 1 ? `“${entryName(placed[0])}” keeps its slots, but without audio.`
      : `${placed.length} schedules keep their slots, but without audio.`;
    const ok = await confirmDialog({ title: `Delete “${title}”?`, text, confirmLabel: 'Delete', danger: true });
    if (!ok || card._state.status === 'deleted') return;
  }

  /* nur die Schedules, die das Löschen ändert – alles andere bleibt, wie es ist */
  const hit = s => !s.retired && entrySpot(s) === title;
  const before = {
    status: card._state.status,
    received: !card.querySelector('.badge--received').hidden,
    spots: spots.filter(hit).map(s => ({ ...s })),
    saved: savedSnap ? savedSnap.spots.filter(hit).map(s => ({ ...s })) : null,
  };
  setCardState(card, 'deleted');
  applySearch();                       /* ohne „Show deleted“ verschwindet die Karte */
  const emptied = retireSpot(title);
  clearPlanHistory();
  showToast('success', emptied ? `“${title}” deleted – ${emptied} schedule${emptied === 1 ? ' is' : 's are'} empty now.` : `“${title}” deleted.`, {
    label: 'Undo',
    run: () => undoDelete(card, before),
  });
}

/* die Schedules so zurückstellen, wie sie vor dem Löschen waren – im
   Entwurf und im gespeicherten Stand (der bekommt das Löschen ja sofort mit) */
function restoreSpotFields(list, beforeList) {
  const byId = new Map(beforeList.map(s => [s.id, s]));
  list.forEach(s => {
    const b = byId.get(s.id);
    if (!b) return;
    Object.keys(s).forEach(k => { if (!(k in b)) delete s[k]; });
    Object.assign(s, b);
  });
}

function undoDelete(card, before) {
  restoreSpotFields(spots, before.spots);
  if (savedSnap && before.saved) {
    restoreSpotFields(savedSnap.spots, before.saved);
    writeLocal(savedKey(currentStore.id), savedSnap);
    dirtyMemo = null;
  }
  setCardState(card, before.status);
  applySearch();
  card.querySelector('.badge--received').hidden = !before.received;
  emitPlanChange('spots');
  emitPlanChange('week');
}

/* ---------------------------------------------------------------
   Verbindung zum Calendar – nur lesend
   --------------------------------------------------------------- */
/* fertige Aufnahmen – Auswahl bei „Add spots“ und „Change audio“ im Calendar */
const spotToolAudios = () => [...historyList.querySelectorAll('.card')]
  .filter(card => !['pending', 'error', 'deleted'].includes(card._state.status))
  .map(card => ({ title: card._state.title, date: card.querySelector('.card__date').textContent, duration: card._state.duration }));

/* Ready / Scheduled an allen Karten nach dem Plan ausrichten – nach jeder
   Änderung dort (einmal pro Frame) */
function syncSpotBadges() {
  historyList.querySelectorAll('.card').forEach(card => {
    const st = card._state.status === 'deleted' ? null : spotStatus(card._state.title);
    card.querySelector('.badge--ready').hidden = st !== 'ready';
    card.querySelector('.badge--scheduled').hidden = st !== 'scheduled';
  });
}

let badgeFrame = 0;
onPlanChange(() => {
  cancelAnimationFrame(badgeFrame);
  badgeFrame = requestAnimationFrame(syncSpotBadges);
});

/* ---------------------------------------------------------------
   EXTRA: Create – Validierung, Generier-Zustand, Meldungen
   --------------------------------------------------------------- */
createBtn.addEventListener('click', () => {
  const title = titleInput.value.trim();
  const noText = !textFirst.value.trim();
  setFieldError(titleInput, titleField, title ? null : 'Please enter a title first.');
  setFieldError(textFirst, firstBlock, noText ? 'Announcement text is missing.' : null);
  if (!title || noText) {
    (title ? textFirst : titleInput).focus({ preventScroll: true });
    return;
  }

  const card = createCard({
    title,
    date: nowLabel(),
    duration: 6 + Math.floor(Math.random() * 7),
    received: false,
    texts: {
      first: textFirst.value,
      second: secondLangOpen ? textSecond.value : '',
    },
    status: 'pending',
    isNew: true,
  });
  historyList.prepend(card);
  applySearch();
  resetComposer();

  setTimeout(() => {
    if (card._state.status !== 'pending') return;
    setCardState(card, 'new');
    showToast('success', 'Spot generated successfully.');

    /* New-State nach einer Minute wieder zurücknehmen */
    setTimeout(() => {
      if (card._state.status === 'new') setCardState(card, null);
    }, 60000);
  }, 2400);
});
/* ---- /EXTRA ---- */

/* ---- EXTRA: Suche ---- */
function setEmptyState(total, filtered) {
  historyEmpty.classList.toggle('history__empty--intro', total === 0);
  document.querySelector('.history').classList.toggle('is-empty', total === 0);
  if (total === 0) {
    historyEmpty.innerHTML = `${icon('wave')}<p><strong>No spots yet</strong>Enter a title and your announcement text, then create your first spot.</p>`;
  } else {
    historyEmpty.textContent = 'No spots match your search.';
  }
  historyEmpty.hidden = filtered > 0;
}

/* Gelöschte Spots stehen nur mit Häkchen bei „Show deleted“ in der Liste;
   ohne zählen sie auch nicht mit (sind nur Gelöschte da, gilt sie als leer) */
function applySearch() {
  const q = searchInput.value.trim().toLowerCase();
  const showDeleted = showDeletedBtn.getAttribute('aria-checked') === 'true';
  const cards = [...historyList.querySelectorAll('.card')];
  let listed = 0, visible = 0;
  cards.forEach(card => {
    const inList = showDeleted || card._state.status !== 'deleted';
    const show = inList && card._state.title.toLowerCase().includes(q);
    card.style.display = show ? '' : 'none';
    if (inList) listed++;
    if (show) visible++;
  });
  setEmptyState(listed, visible);
}

searchInput.addEventListener('input', applySearch);

showDeletedBtn.addEventListener('click', () => {
  const on = showDeletedBtn.getAttribute('aria-checked') !== 'true';
  showDeletedBtn.setAttribute('aria-checked', String(on));
  applySearch();
});
/* ---- /EXTRA ---- */

/* ---------------------------------------------------------------
   Beispieldaten (alle Zustände, Player bei 0)
   --------------------------------------------------------------- */
const demoAnnouncement =
  'Liebe IKEA Kundin, lieber IKEA Kunde!\nEntdecke jede Woche ein neues Angebot für IKEA Family Mitglieder. RIAN, Beistelltisch um nur € 9,99 statt um € 29,99. Das und viele weitere Angebote findest du unter ikea.at/Innsbruck.\nLebe Smart!';

const demoSpots = [
  { title: 'IKEA FOOD Vösendorf Schlussdurchsage Café Bar_2', date: 'Today, 10:21',     duration: 9,  received: true },
  { title: 'IKEA FOOD Mittagsangebot Köttbullar',             date: 'Today, 10:02',     duration: 12, received: true },
  { title: 'IKEA Family Angebot RIAN Beistelltisch',          date: 'Today, 09:48',     duration: 14 },
  { title: 'Smaland Abholung Durchsage_1',                    date: 'Yesterday, 17:40', duration: 8 },
  { title: 'Öffnungszeiten Feiertag Westbahnhof',             date: 'Yesterday, 11:12', duration: 11, status: 'error' },
  { title: 'Schlussdurchsage Restaurant_3',                   date: 'Yesterday, 09:31', duration: 10, received: true },
  { title: 'IKEA Family Punkte Aktion September',             date: 'Mon, 10:02',       duration: 15 },
  { title: 'Parkdeck Hinweis Wochenende',                     date: 'Mon, 08:24',       duration: 7,  status: 'deleted' },
  { title: 'Fundbüro Durchsage Kassenbereich',                date: 'Sun, 14:47',       duration: 9 },
  { title: 'IKEA Vösendorf Aktion TISDAG Frühstück',          date: 'Sun, 09:15',       duration: 13, received: true },
];

/* die Spots des Basisplans – jede Aufnahme im Calendar hat ihre Karte */
const planSpots = SPOT_LIBRARY.map(s => ({ ...s, at: recordedAt(s.title) }))
  .sort((a, b) => b.at - a.at)
  .map(s => ({ title: s.title, date: `${MONTH_SHORT[s.at.getMonth()]} ${s.at.getDate()}, ${clockOf(s.at)}`, duration: s.duration }));

[...demoSpots, ...planSpots].forEach(spot => {
  historyList.appendChild(
    createCard({
      received: false,
      ...spot,
      texts: { first: demoAnnouncement, second: '' },
    })
  );
});
syncSpotBadges();                        /* gespeicherter Plan: Tags wie zuletzt */

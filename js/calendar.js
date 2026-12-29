/* ================================================================
   CALENDAR – die Schedule-Oberfläche
   - Woche Mo–Sa im 15-Minuten-Raster, Daten aus plan.js
   - jeder Slot lebt für sich: per Drag & Drop verschieben, über das ✕
     oder durch Ablegen in der Palette entfernen
   - rechts die Liste „Scheduling Spots“: die Schedules (Name + höchstens ein
     Spot), beliebig oft einplanbar, nach Kategorien gruppiert – Ziehen in
     eine andere Gruppe ändert die Kategorie. „+“ klappt das Feld nach links
     auf: die Creation History aus dem SpotTool, ihre Spots in eine
     Kategorie der Liste ziehen
   - ein Slot einer Serie verschoben oder gelöscht: Ausnahme in dieser Woche,
     die Serie bleibt (auch ohne Ende) – im Bearbeitungsfeld unter
     „Exceptions“, dort auch zurückzunehmen
   - Gespieltes bleibt, wie es gespielt hat (Name, Spot, Farbe, Uhrzeit)
   - ✕ an einem Slot: Menü – nur dieser Slot, alle an dem Tag, alle in der
     Woche oder alle ab jetzt
   - ✕ an einer Schedule der Liste: nachfragen, dann raus aus der Liste –
     mit allem, was von ihr noch kommt
   - im Bearbeitungsfeld: Name der Schedule zum Umbenennen, darunter der Spot
     als kleine Karte – „Change audio“ tauscht ihn, ✕ nimmt ihn heraus (die
     Schedule bleibt leer stehen, gestrichelt)
   - Klick auf einen Slot: seine Serie bearbeiten (Tage, Laufzeit, Uhrzeiten)
     bzw. einen einzelnen Slot wiederholen; Audio anhören; belegte Slots
     werden in der Vorschau rot markiert und lassen sich ersetzen
   - geschlossene Tage (Feiertage und unter „Closed days“ gesetzte) als
     Block „Closed“ ohne Slots, Klick auf die Woche unten springt zu einem Datum
   - nach dem Ablegen aus der Liste färbt sich das Ready-Feld ein und zeigt
     die Einstellungen: Tage (dieser Tag / wöchentlich mit Laufzeit bis zu
     Monaten oder ohne Ende) und pro Tag einmal oder Repeat (alle N Minuten)
   - ⌘Z / ⇧⌘Z: letzte Änderung im Calendar rückgängig / wiederherstellen
   - Save (oder ⌘S): erst dann gelten die Änderungen; bis dahin trägt der
     Menüpunkt Calendar einen Punkt
   - Rollen (plan.js): Viewer und Master Viewer sehen keine Liste – ein
     Klick auf einen Slot öffnet das Feld rechts nur zum Ansehen und
     Anhören; Master: Store-Auswahl in der Leiste unten, Master Editor legt
     neue Serien auch in alle Stores an
   - Handy und iPad hochkant: das Feld steht unten ein Stück herein und lässt
     sich hochziehen; statt zu ziehen tippt man – auf einen freien Slot (Spot
     wählen), auf einen Spot (bearbeiten, Move, Remove), auf eine Karte der
     Creation History (Kategorie wählen)
   - Hover: alle Slots desselben Spots leuchten auf
   - Option (Alt) beim Ziehen eines Slots: kopieren statt verschieben
   - Kopfzeile, Tageszeile und Liste bleiben beim Scrollen stehen
   ================================================================ */

const calGrid      = document.getElementById('cal-grid');
const calDays      = document.getElementById('cal-days');
const calRange     = document.getElementById('cal-range');
const calTray      = document.getElementById('cal-tray');
const calTrayList  = document.getElementById('cal-tray-list');
const calTraySettings = document.getElementById('cal-tray-settings');
const calStore     = document.getElementById('cal-store');
const calStoreName = document.getElementById('cal-store-name');
const calUnsaved   = document.getElementById('cal-unsaved');

/* aus dem Menü geöffnet (app.js) – am Handy auf dem heutigen Tag */
function showCalendar() {
  if (sameDay(calWeekStart, calWeekOf(new Date()))) calDay = calTodayIdx();
  if (!repeat) setSheet(false);
  renderCalendar();
  scrollToNow();
}

/* aktuelle Woche geöffnet (Menü, Today): die Jetzt-Linie ins Bild holen –
   nach dem Layout */
function scrollToNow() {
  requestAnimationFrame(() => {
    const line = calGrid.querySelector('.cal-now');
    if (line && !calendarView.hidden) line.scrollIntoView({ block: 'center', inline: 'center' });
  });
}

/* Woche zu einem Datum – am Sonntag (zu, nicht im Raster) schon die nächste */
function calWeekOf(date) {
  const d = new Date(date);
  if (dayIdx(d) >= CAL_DAYS) d.setDate(d.getDate() + 7 - dayIdx(d));
  return mondayOf(d);
}

/* Woche beim Neuladen behalten – nur in diesem Tab (sessionStorage), ein neuer
   Besuch startet wieder bei der aktuellen Woche */
const WEEK_KEY = 'sounddna-cal-week';
function savedWeek() {
  try {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(sessionStorage.getItem(WEEK_KEY) || '');
    return m ? mondayOf(new Date(+m[1], +m[2] - 1, +m[3])) : null;
  } catch { return null; }
}
function rememberWeek(d) {
  try { sessionStorage.setItem(WEEK_KEY, `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`); } catch { /* gesperrt */ }
}
let calWeekStart = savedWeek() || calWeekOf(new Date());

/* Handy: ein Tag statt der Woche (wie im calendar-iframe) – welcher, 0 = Montag.
   Er bleibt beim Wochenwechsel; Today, Datum wählen und das Menü springen auf
   den Tag. Sonntag ist nicht im Raster: dann der Montag der nächsten Woche */
const calTodayIdx = () => (dayIdx(new Date()) < CAL_DAYS ? dayIdx(new Date()) : 0);
let calDay = calTodayIdx();

/* Zeitspalte: volle Stunde kräftig, halbe Stunde nur im Expanded-Modus */
function timeColumn() {
  let html = '<div class="cal-col cal-col--time"><div class="cal-col__head"></div><div class="cal-col__body">';
  for (let s = 0; s < CAL_SLOTS; s++) {
    const hour = s % SLOTS_PER_HOUR === 0;
    const half = !hour && s % (SLOTS_PER_HOUR / 2) === 0;
    html += `<div class="cal-time${half ? ' cal-time--half' : ''}">${hour || half ? slotTime(s) : ''}</div>`;
  }
  return html + '</div></div>';
}

/* Wochenlabel in der Leiste: der Zeitraum. Das Jahr in eigenem Span – am
   Handy fällt es weg (calendar.css) */
function weekRangeLabel(days) {
  const first = days[0], last = days[days.length - 1];
  const range = first.getMonth() === last.getMonth()
    ? `${MONTH_SHORT[first.getMonth()]} ${first.getDate()} – ${last.getDate()}`
    : `${MONTH_SHORT[first.getMonth()]} ${first.getDate()} – ${MONTH_SHORT[last.getMonth()]} ${last.getDate()}`;
  return `${range}<span class="cal-week__year">, ${last.getFullYear()}</span>`;
}

/* Slots, die schon gespielt haben (playedSlots, plan.js), sind nur noch zum Nachsehen */
let playedMark = '';                   /* Stand beim letzten Aufbau – ändert er sich, neu zeichnen */

function renderCalendar() {
  litSpot = null;
  rememberWeek(calWeekStart);
  calendarView.classList.toggle('is-viewer', !canEdit());
  if (!canEdit()) closeLibrary();
  calClosedWrap.hidden = !canSetClosedDays();
  const days = calWeekDays(calWeekStart);
  calRange.innerHTML = weekRangeLabel(days);

  const items = weekItems(calWeekStart);
  const today = new Date();

  let html = timeColumn();

  playedMark = days.map(d => playedSlots(d, today)).join();
  let dayBtns = '';

  days.forEach((date, di) => {
    /* Gespieltes ist nur noch zum Nachsehen – kein Ziehen, Löschen, Ablegen */
    const played = playedSlots(date, today);
    const pastDay = played === CAL_SLOTS && !sameDay(date, today);
    /* Handy: Knopf in der Tagesleiste; die anderen Tage blendet calendar.css aus (is-off) */
    dayBtns += `<button class="cal-days__btn${di === calDay ? ' is-active' : ''}${sameDay(date, today) ? ' is-today' : ''}${pastDay ? ' is-past' : ''}" type="button" data-day="${di}" aria-pressed="${di === calDay}">
        <span>${DAY_NAMES[di].slice(0, 3)}</span><span class="cal-days__date">${date.getDate()}</span>
      </button>`;
    html += `<div class="cal-col${sameDay(date, today) ? ' cal-col--today' : ''}${pastDay ? ' cal-col--past' : ''}${di === calDay ? '' : ' is-off'}" data-day="${di}">
      <div class="cal-col__head">${DAY_NAMES[di].slice(0, 3)}<span class="cal-col__date">${date.getDate()}</span></div>
      <div class="cal-col__body">`;

    /* geschlossener Tag: keine Slots, ein Block über den ganzen Tag wie die
       Quiet Hour. Von Hand Eingeplantes bleibt dabei verborgen stehen und ist
       wieder da, wenn der Tag aufgeht (plan.js, reflowDay) */
    if (!isOpen(date)) {
      html += `<div class="cal-quiet${played > 0 ? ' is-past' : ''}" data-rows="${CAL_SLOTS}" style="height: calc(${CAL_SLOTS} * var(--slot-h) + ${CAL_SLOTS - 1} * var(--slot-gap))">Closed</div>
        </div></div>`;
      return;
    }

    for (let s = 0; s < CAL_SLOTS; s++) {
      const past = s < played;
      const pastCls = past ? ' is-past' : '';
      const it = items.find(i => i.day === di && i.slot === s);
      if (it) {
        const spot = spotById(it.spotId);
        /* nur ansehen (Viewer): kein Ziehen, kein ✕; leere Schedule gestrichelt.
           Gespieltes mit Name, Spot und Farbe von damals */
        const editable = !past && canEditItem(it);
        const st = past ? entryAt(spot, date, s) : { name: entryName(spot), spot: entrySpot(spot), category: spot.category };
        /* per Tastatur erreichbar wie per Klick (Enter öffnet das Feld) – Gespieltes nicht */
        html += `<div class="cal-slot cal-slot--spot cal-item${pastCls}${st.spot ? '' : ' is-empty'}"${editable ? ' draggable="true"' : ''}${past ? '' : ' tabindex="0" role="button"'} data-id="${it.id}" data-spot="${spot.id}" style="${catStyle(st.category)}">
            <div class="cal-slot__inner"></div>
            <span class="cal-item__label">${escapeHtml(st.name)}</span>
            ${editable ? `<button class="cal-item__x" data-x="${it.id}" aria-label="Remove slot" type="button">${icon('x')}</button>` : ''}
          </div>`;
        continue;
      }

      /* Stille Stunde: gesperrter Block – kein Drop-Ziel */
      if (isQuiet(di, slotTime(s))) {
        let n = 1;
        while (s + n < CAL_SLOTS && isQuiet(di, slotTime(s + n))) n++;
        html += `<div class="cal-quiet${pastCls}" data-rows="${n}" style="height: calc(${n} * var(--slot-h) + ${n - 1} * var(--slot-gap))">Quiet Hour</div>`;
        s += n - 1;
        continue;
      }

      html += `<div class="cal-slot cal-cell${pastCls}" data-day="${di}" data-slot="${s}">
          <div class="cal-slot__inner"></div>
        </div>`;
    }

    html += '</div></div>';
  });

  calGrid.innerHTML = html;
  calDays.innerHTML = dayBtns;

  /* Bearbeitungsmodus übersteht den Wochenwechsel; er endet erst, wenn der
     Slot bzw. die Serie weg ist (Cancel, Undo …). Ziel und Vorschau gleich
     mit aufbauen, bevor irgendetwas gemessen wird – sonst blenden sie ein. */
  if (repeat) {
    if (repeatAlive()) renderRepeat();
    else closeRepeat();
  }

  renderTray();
  renderNowLine();
  syncHeadHeight();
  syncTap();

  closeSlotMenu();
}

/* Tageszeile und Liste docken direkt unter der (sticky) Kopfzeile an. Sticky-
   Abstände zählen ab dem Innenabstand des Scrollbereichs, die Kopfzeile reicht
   aber darüber hinaus bis an die Oberkante – den Teil ziehen wir ab. */
const calHead = calendarView.querySelector('.cal-head');
const mainEl  = document.querySelector('.main');
function syncHeadHeight() {
  const cs = getComputedStyle(mainEl);
  const pad = parseFloat(cs.paddingTop) || 0;
  calendarView.style.setProperty('--main-pad', `${pad}px`);
  calendarView.style.setProperty('--main-pad-b', `${parseFloat(cs.paddingBottom) || 0}px`);
  calendarView.style.setProperty('--head-h', `${calHead.offsetHeight - pad}px`);
}
window.addEventListener('resize', () => { if (!calendarView.hidden) syncHeadHeight(); });

/* ---- Liste „Scheduling Spots“ ----
   Gruppen je Kategorie (Opening/Closing zuletzt) und ganz unten „Expired“
   für zeitlich begrenzte Spots, deren Laufzeit vorbei ist */
const TRAY_CATS = [...CATEGORIES.filter(c => c.value !== 'closing'), catOf('closing')];

/* zeitlich begrenzt: Enddatum rechts, gelb, wenn es in den nächsten Tagen
   ausläuft; leere Schedule: gestrichelt mit „Empty“ statt des Datums */
function trayItem(s, expired) {
  const empty = !entrySpot(s);
  const end = expired || empty ? null : spotEnd(s);
  const tag = empty ? '<span class="cal-tray__end">Empty</span>'
    : end ? `<span class="cal-tray__end${spotEndsSoon(s) ? ' is-soon' : ''}">until ${end.getDate()} ${MONTH_SHORT[end.getMonth()]}</span>` : '';
  return `
  <div class="cal-tray__item${expired ? ' is-expired' : ''}${empty ? ' is-empty' : ''}${tag ? ' has-end' : ''}" draggable="${canPlaceSpot(s) ? 'true' : 'false'}" tabindex="0" role="button" data-spot="${s.id}" style="${catStyle(s.category)}">
    <span class="cal-item__label">${escapeHtml(entryName(s))}</span>
    ${tag}
    ${canEdit() ? `<button class="cal-tray__x" aria-label="Remove" type="button">${icon('x')}</button>` : ''}
  </div>`;
}

function renderTray() {
  const all = paletteSpots();
  const expired = all.filter(isSpotExpired);
  const list = all.filter(s => !expired.includes(s));

  /* Gruppen bleiben auch leer stehen – sie sind Ablageziele */
  let html = TRAY_CATS.map(cat => {
    const group = list.filter(s => s.category === cat.value);
    return `
      <div class="cal-tray__group" data-cat="${cat.value}">
        <p class="cal-tray__cat"><span class="cal-tray__dot" style="background:${cat.color}"></span>${cat.label}<span class="cal-tray__count">${group.length}</span></p>
        ${group.length ? group.map(s => trayItem(s)).join('') : '<p class="cal-tray__none">Drop a spot here</p>'}
      </div>`;
  }).join('');

  /* wieder einplanen holt einen abgelaufenen Spot zurück in seine Gruppe */
  if (expired.length) {
    html += `
      <div class="cal-tray__group cal-tray__group--expired${expiredOpen ? '' : ' is-collapsed'}">
        <button class="cal-tray__cat cal-tray__toggle" type="button" aria-expanded="${expiredOpen}">Expired${icon('chevron-down', 'cal-tray__chev')}<span class="cal-tray__count">${expired.length}</span></button>
        ${expired.map(s => trayItem(s, true)).join('')}
      </div>`;
  }
  calTrayList.innerHTML = html;
}

/* „Expired“ auf- und zuklappen */
let expiredOpen = false;              /* „Expired“ startet zugeklappt */
calTrayList.addEventListener('click', e => {
  if (e.target.closest('.cal-tray__toggle')) {
    expiredOpen = !expiredOpen;
    renderTray();
    return;
  }
  /* Klick auf einen Spot: seine Serie bearbeiten – ohne Serie eine neue anlegen */
  const item = e.target.closest('.cal-tray__item');
  const spot = item && spotById(+item.dataset.spot);
  if (!spot) return;
  if (e.target.closest('.cal-tray__x')) { e.stopPropagation(); askRemoveSchedule(spot); return; }
  /* für einen angetippten freien Slot: dorthin (Handy) */
  if (tapPlace) {
    if (canPlaceSpot(spot)) placeFromList(spot.id, tapPlace.day, tapPlace.slot);
    return;
  }
  const series = spotSeries(spot.id)[0] || null;
  if (!series && !canPlaceSpot(spot)) return;
  setLit(null);
  openSeries(spot, series);
});

/* ✕ an einer Schedule: ist sie eingeplant, erst fragen – ihre kommenden
   Slots gehen mit (removeSchedule, plan.js); sonst gleich weg. ⌘Z holt sie
   zurück, gilt mit Save */
async function askRemoveSchedule(spot) {
  if (!canEdit()) return;
  setLit(null);
  if (entryLive(spot)) {
    const ok = await confirmDialog({
      title: `Remove “${entryName(spot)}”?`,
      text: 'Its upcoming slots will be removed from the calendar.',
      confirmLabel: 'Remove',
      danger: true,
    });
    if (!ok || !spotById(spot.id)) return;
  }
  closeRepeat();
  recordUndo();
  removeSchedule(spot.id);
  renderCalendar();
}

/* ---- Hover: alle Slots desselben Spots leuchten auf – auch beim Zeigen
   auf einen Eintrag der Liste ---- */
let litSpot = null;

function setLit(spotId) {
  if (spotId === litSpot) return;
  litSpot = spotId;
  calGrid.querySelectorAll('.cal-item:not(.is-past)').forEach(el =>
    el.classList.toggle('is-lit', spotId !== null && el.dataset.spot === spotId));
}

calGrid.addEventListener('mousemove', e => {
  if (calDrag) return;
  /* im Bearbeitungsmodus zeigt der Entwurf, was läuft – kein Aufleuchten (auch nicht der weggenommenen) */
  if (repeat) { setLit(null); return; }
  const item = e.target.closest('.cal-item');
  setLit(item ? item.dataset.spot : null);
});
calGrid.addEventListener('mouseleave', () => setLit(null));
calTrayList.addEventListener('mouseover', e => {
  if (calDrag) return;
  const item = e.target.closest('.cal-tray__item');
  setLit(item ? item.dataset.spot : null);
});
calTrayList.addEventListener('mouseleave', () => setLit(null));

/* ---- Jetzt-Linie in der heutigen Spalte ---- */
function renderNowLine() {
  calGrid.querySelectorAll('.cal-now').forEach(n => n.remove());
  const col = calGrid.querySelector('.cal-col--today');
  if (!col) return;
  const now = new Date();
  const s = (now.getHours() * 60 + now.getMinutes() - CAL_HOUR_START * 60) / SLOT_MIN;
  if (s < 0 || s >= CAL_SLOTS) return;
  const body = col.querySelector('.cal-col__body');
  /* Zeilen-Elemente decken die Reihen ab (Quiet-Blöcke mehrere) – Position aus dem DOM */
  let row = 0;
  for (const el of body.querySelectorAll('.cal-slot, .cal-quiet')) {
    const span = parseInt(el.dataset.rows, 10) || 1;
    if (Math.floor(s) < row + span) {
      const line = document.createElement('div');
      line.className = 'cal-now';
      line.style.top = `${el.offsetTop + (s - row) / span * el.offsetHeight}px`;
      body.appendChild(line);
      return;
    }
    row += span;
  }
}

/* jede Minute: Jetzt-Linie nachziehen; hat ein neuer Slot begonnen, graut
   der gerade gespielte aus (nicht mitten im Ziehen) */
setInterval(() => {
  if (calendarView.hidden) return;
  const mark = calWeekDays(calWeekStart).map(d => playedSlots(d)).join();
  if (mark !== playedMark && !calDrag) renderCalendar();
  else renderNowLine();
}, 60000);

/* ---------------------------------------------------------------
   Drag & Drop – Palette → Raster (Kopie), Raster → Raster (Verschieben),
   Raster → Palette (Entfernen), Creation History → Kategorie (neue Schedule)
   --------------------------------------------------------------- */
let calDrag = null;                    /* { from: 'grid', id, spotId, el } | { from: 'palette', spotId } | { from: 'library', title, duration } */

/* Slot aus dem Raster (auch im Bearbeitungsmodus einer Serie): mit Option
   (Alt) kopieren, sonst verschieben – Option darf auch erst während des
   Ziehens gedrückt werden */
const isCopy = e => calDrag && (calDrag.from === 'grid' || calDrag.from === 'draft') && e.altKey;

const dropCell = e => {
  const cell = e.target.closest('.cal-cell');
  return cell && !cell.classList.contains('is-past') ? cell : null;
};

function clearDropMarks() {
  calGrid.querySelectorAll('.is-drop').forEach(c => c.classList.remove('is-drop'));
  calTrayList.querySelectorAll('.is-drop').forEach(g => g.classList.remove('is-drop'));
  calTray.classList.remove('is-drop');
}

/* Spot aus der Creation History: erst in eine Kategorie der Liste ziehen,
   nicht direkt in den Kalender */
const dragIsNew = () => !!calDrag && calDrag.from === 'library';

/* Eigenes Drag-Bild: eine saubere Titel-Pille statt des Browser-Schnappschusses
   (der nahm Überstände wie Tooltips mit und war im Collapsed-Modus nur eine Linie) */
function setDragImage(e, el, spot) {
  const r = el.getBoundingClientRect(), z = uiZoom();
  const ghost = document.createElement('div');
  ghost.className = `cal-ghost${spot.category ? '' : ' is-new'}${entrySpot(spot) ? '' : ' is-empty'}`;
  ghost.style.cssText = `${spot.category ? catStyle(spot.category) : ''}width:${Math.round(Math.min(r.width / z, 320))}px;`;
  ghost.textContent = entryName(spot);
  document.body.appendChild(ghost);
  /* Versatz in Bildschirm-Pixeln – das Bild hat schon die verkleinerte Größe */
  const x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
  const y = Math.min(Math.max(e.clientY - r.top, 0), ghost.offsetHeight * z);
  e.dataTransfer.setDragImage(ghost, x, y);
  setTimeout(() => ghost.remove(), 0);
}

calendarView.addEventListener('dragstart', e => {
  /* Bearbeitungsmodus einer Serie: ihre Slots verschieben bzw. mit Option
     kopieren = wöchentliche Ausnahme im Entwurf */
  const pos = draftEditing() && draftPos(e.target);
  if (pos) {
    calDrag = { from: 'draft', ...pos, spotId: repeat.spot.id, el: pos.el };
    e.dataTransfer.effectAllowed = 'copyMove';
    e.dataTransfer.setData('text/plain', repeat.spot.title);
    setDragImage(e, pos.el, repeat.spot);
    if (!e.altKey) requestAnimationFrame(() => pos.el.classList.add('is-dragging'));
    return;
  }
  /* sonst nichts aus dem Raster ziehen, solange die Serie bearbeitet wird (weggenommene Slots sind Ablageziele) */
  if (draftEditing() && e.target.closest('.cal-grid')) { e.preventDefault(); return; }
  const el = e.target.closest('.cal-item[draggable="true"], .cal-tray__item[draggable="true"]');
  if (!el) return;
  closeRepeat();
  setLit(null);
  let spot;
  if (el.classList.contains('cal-item')) {
    const it = weekItems(calWeekStart).find(i => i.id === +el.dataset.id);
    calDrag = { from: 'grid', id: it.id, spotId: it.spotId, el };
    spot = spotById(it.spotId);
  } else {
    calDrag = { from: 'palette', spotId: +el.dataset.spot };
    spot = spotById(calDrag.spotId);
  }
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData('text/plain', spot ? spot.title : '');
  if (spot) setDragImage(e, el, spot);
  /* beim Verschieben verblasst das Original, beim Kopieren bleibt es stehen */
  if (calDrag.from === 'grid' && !e.altKey) requestAnimationFrame(() => el.classList.add('is-dragging'));
});

/* Rahmen um die Kategorie-Gruppen erst, wenn ein Spot aus der Liste über dem
   Ready-Feld gezogen wird – beim Ziehen in den Kalender bleiben sie weg */
calendarView.addEventListener('dragover', e => {
  if (!calDrag || calDrag.from === 'grid' || calDrag.from === 'draft') return;
  const inTray = !!e.target.closest('.cal-tray');
  if (!inTray && sheetMode.matches && sheetUp) setSheet(false);     /* das Feld macht dem Kalender Platz */
  calTray.classList.toggle('is-sorting', inTray);
  calTray.classList.toggle('is-sorting-new', inTray && dragIsNew());
});

/* keepLift: das Bild aus der Creation History fliegt gleich in seinen neuen
   Eintrag – sonst fliegt es zurück in seine Karte */
function endDrag(keepLift = false) {
  calDrag = null;
  if (!keepLift) settleLift();
  calTray.classList.remove('is-sorting', 'is-sorting-new');
  clearDropMarks();
  calGrid.querySelectorAll('.is-dragging').forEach(el => el.classList.remove('is-dragging'));
}
calendarView.addEventListener('dragend', () => endDrag());

/* freie Zellen nehmen Slots an */
calGrid.addEventListener('dragover', e => {
  if (calDrag && calDrag.from === 'draft') {
    calDrag.el.classList.toggle('is-dragging', !e.altKey);
    const to = draftDrop(e);
    clearDropMarks();
    if (!to) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = isCopy(e) ? 'copy' : 'move';
    to.el.classList.add('is-drop');
    return;
  }
  if (calDrag && calDrag.from === 'grid') calDrag.el.classList.toggle('is-dragging', !e.altKey);
  const cell = dropCell(e);
  if (!cell || !calDrag || dragIsNew()) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = calDrag.from === 'palette' || isCopy(e) ? 'copy' : 'move';
  clearDropMarks();
  cell.classList.add('is-drop');
});

calGrid.addEventListener('drop', e => {
  if (calDrag && calDrag.from === 'draft') {
    const to = draftDrop(e);
    if (to) {
      e.preventDefault();
      const o = calDrag.once;
      const date = fmtDate(calWeekDays(calWeekStart)[to.day]);
      if (o && !isCopy(e)) onceMove(repeat, o, to.slot);
      else {
        /* Kopie: dort zusätzlich. Wo der Slot weggenommen war, hebt beides den Skip auf – Every wie Only */
        if (isCopy(e)) draftAdd(repeat, DAYS[to.day], to.slot);
        else draftMove(repeat, DAYS[calDrag.day], calDrag.slot, DAYS[to.day], to.slot);
        onceFill(repeat, date, to.slot);
      }
    }
    endDrag();
    if (to) renderRepeat();
    return;
  }
  const cell = dropCell(e);
  if (!cell || !calDrag || dragIsNew()) return;
  e.preventDefault();
  const day = +cell.dataset.day;
  const slot = +cell.dataset.slot;
  const { spotId } = calDrag;
  if (calDrag.from === 'palette') {
    calDrag = null;
    placeFromList(spotId, day, slot);
    return;
  }
  recordUndo();
  /* läuft eine Serie des Spots, kommt der Slot in sie (Extra, plan.js dropSpot) */
  if (isCopy(e)) dropSpot(calWeekStart, spotId, day, slot);
  else moveItem(calWeekStart, calDrag.id, day, slot);
  /* einzelne Slots zur selben Uhrzeit an mehreren Tagen: eine Serie für diese Woche */
  mergeSingles(calWeekStart, spotId);
  calDrag = null;
  renderCalendar();
});

/* Spot aus der Liste in einen freien Slot (abgelegt oder am Handy angetippt)
   und gleich bearbeiten. Läuft eine Serie des Spots, kommt der Slot in sie
   (Extra, plan.js dropSpot) */
function placeFromList(spotId, day, slot) {
  recordUndo();
  const { item: placed, series: extraOf } = dropSpot(calWeekStart, spotId, day, slot);
  const merged = mergeSingles(calWeekStart, spotId);
  renderCalendar();
  if (placed && (merged || extraOf)) {
    /* gleich als Serie bearbeiten – Cancel nimmt das Ablegen zurück */
    openSeries(spotById(spotId), merged || extraOf);
    repeat.dropped = true;
    repeat.steps = undoStack.length;
  } else if (placed) openRepeat(placed);
}

/* Liste als Ablage:
   - Slot aus dem Raster → wird aus dem Kalender entfernt
   - Spot aus der Liste in eine andere Kategorie-Gruppe → Kategorie (und
     Farbe überall) ändert sich
   - Spot aus der Creation History → neue Schedule in dieser Gruppe */
const targetGroup = e => {
  if (!canEdit()) return null;
  const g = e.target.closest('.cal-tray__group[data-cat]');
  if (!g) return null;
  return calDrag.from === 'library' || g.dataset.cat !== spotById(calDrag.spotId).category ? g : null;
};

calTray.addEventListener('dragover', e => {
  if (!calDrag || calDrag.from === 'draft') return;
  if (calDrag.from === 'grid') {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    calTray.classList.add('is-drop');
    return;
  }
  const g = targetGroup(e);
  calTrayList.querySelectorAll('.cal-tray__group.is-drop').forEach(x => { if (x !== g) x.classList.remove('is-drop'); });
  if (!g) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = calDrag.from === 'library' ? 'copy' : 'move';
  g.classList.add('is-drop');
});

calTray.addEventListener('dragleave', e => {
  if (!calTray.contains(e.relatedTarget)) clearDropMarks();
});

calTray.addEventListener('drop', e => {
  if (!calDrag) return;
  e.preventDefault();
  let added = null;
  if (calDrag.from === 'grid') {
    recordUndo();
    removeItem(calWeekStart, calDrag.id);
    mergeSingles(calWeekStart, calDrag.spotId);       /* eine Serie nur dieser Woche richtet sich neu aus */
  } else if (calDrag.from === 'library') {
    const g = targetGroup(e);
    if (g && !spotListed(calDrag.title)) {
      recordUndo();
      added = addToList(calDrag, g.dataset.cat);
    }
  } else {
    const g = targetGroup(e);
    if (g) { recordUndo(); setSpotCategory(calDrag.spotId, g.dataset.cat); }
  }
  endDrag(!!added);
  renderCalendar();
  if (added) settleLift(calTrayList.querySelector(`.cal-tray__item[data-spot="${added.id}"]`), added.category);
});

/* ---------------------------------------------------------------
   ✕ an einem Slot: kleines Menü mit den Löschoptionen – nur dieser Slot,
   alle dieses Spots an dem Tag, in der Woche oder ab diesem Slot überall.
   Gespieltes bleibt stehen (plan.js, removeSpotSlots).
   --------------------------------------------------------------- */
const slotMenu = document.createElement('div');
slotMenu.className = 'context-menu cal-slot-menu';
slotMenu.setAttribute('role', 'menu');
slotMenu.hidden = true;
document.body.appendChild(slotMenu);
let slotMenuItem = null;               /* { id, spotId, day } */
const slotItem = id => weekItems(calWeekStart).find(i => i.id === id);

function closeSlotMenu() {
  /* hatte das Menü den Fokus (Tastatur), geht er zurück ans ✕ */
  const back = slotMenu.contains(document.activeElement) && calGrid.querySelector('.cal-item.is-menu .cal-item__x');
  slotMenu.hidden = true;
  slotMenuItem = null;
  calGrid.querySelectorAll('.cal-item.is-menu').forEach(el => el.classList.remove('is-menu'));
  if (back) back.focus();
}

/* dauerhaft raus (ab heute, wie Done im Bearbeitungsfeld): die Uhrzeit an
   diesem Wochentag (every) bzw. an allen Tagen, an denen sie läuft (always) –
   neu geordnet wie beim Anlegen; null, wenn dann nichts mehr liefe */
function seriesWithout(r, dayI, slot) {
  const tmp = { days: new Set(r.days), times: [...r.slots], weekly: (r.weekly || []).map(w => ({ ...w })) };
  draftRemove(tmp, DAYS[dayI], slot);
  const days = DAYS.filter(d => tmp.days.has(d));
  if (!days.length) return null;
  return scheduleOf(new Map(slotsByDay(days, tmp.times, cleanWeekly(tmp.weekly, days, tmp.times))));
}

/* ✕ an einem Slot: was weg soll, nach Reichweite – dieser Slot einmal oder
   für immer (die Uhrzeit an diesem Wochentag), der Tag, die Woche, alles ab
   hier. Für immer nur an einem Slot der Serie an seinem Platz; „All …“ nur,
   wenn es in der Reichweite wirklich mehrere Slots des Spots gibt. Bliebe
   nur „This slot, once“, nimmt das ✕ ihn gleich heraus – ohne Menü, Undo im Toast. */
function openSlotMenu(it, x, focus = false) {
  if (!it) return;
  closeAllMenus();
  closeSlotMenu();
  const date = calWeekDays(calWeekStart)[it.day];
  const sr = it.seriesId && userSeries.find(o => o.id === it.seriesId);
  const home = sr && !sr.past && canEditEntry(sr) && !excTo(sr, date, it.slot) && daySlots(sr, it.day).includes(it.slot);
  const several = scope => countSpotSlots(it.spotId, scope, calWeekStart, it.day, it.slot) > 1;
  const options = [
    ['slot', 'This slot, once'],
    home && seriesWithout(sr, it.day, it.slot) && ['always', 'This slot, always'],
    several('day') && ['day', `All on ${shortDate(date)}`],
    several('week') && ['week', 'All this week'],
    several('from') && ['from', 'All from here on'],
  ].filter(Boolean);
  if (options.length === 1) { removeSlotScope(it, 'slot'); return; }
  slotMenuItem = it;
  slotMenu.innerHTML = options.map(([v, label]) => `<button class="context-menu__item" role="menuitem" data-remove="${v}" type="button">${label}</button>`).join('');
  slotMenu.hidden = false;
  x.closest('.cal-item')?.classList.add('is-menu');
  /* unter dem ✕, rechtsbündig; unten zu wenig Platz → darüber */
  const r = cssRect(x);
  const h = slotMenu.offsetHeight;
  const top = r.bottom + 4 + h > innerHeight / uiZoom() - 8 ? r.top - 4 - h : r.bottom + 4;
  slotMenu.style.top = `${Math.round(top)}px`;
  slotMenu.style.left = `${Math.round(r.right - slotMenu.offsetWidth)}px`;
  /* per Tastatur geöffnet: Fokus gleich auf den ersten Eintrag */
  if (focus) slotMenu.querySelector('button').focus();
}

/* im Menü: Pfeile hoch/runter wandern durch die Einträge (und blättern nicht die Woche) */
slotMenu.addEventListener('keydown', e => {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  e.stopPropagation();
  const items = [...slotMenu.querySelectorAll('button')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') items[(i + 1) % items.length].focus();
  if (e.key === 'ArrowUp') items[(i - 1 + items.length) % items.length].focus();
});

calGrid.addEventListener('click', e => {
  const x = e.target.closest('.cal-item__x');
  /* Bearbeitungsmodus einer Serie: ✕ nimmt die Uhrzeit an diesem Wochentag raus – jede Woche (Entwurf);
     ein einmalig verschobener Slot fällt nur an seinem Tag aus */
  const pos = x && draftEditing() && draftPos(x);
  if (pos) {
    e.stopPropagation();
    if (pos.once && pos.once.slot === null) repeat.once = repeat.once.filter(o => o !== pos.once);
    else if (pos.once) pos.once.to = null;
    else draftRemove(repeat, DAYS[pos.day], pos.slot);
    renderRepeat();
    return;
  }
  if (x) {
    e.stopPropagation();
    if (!slotMenu.hidden && slotMenuItem && slotMenuItem.id === +x.dataset.x) closeSlotMenu();
    else openSlotMenu(slotItem(+x.dataset.x), x, e.detail === 0);     /* detail 0: per Tastatur ausgelöst */
    return;
  }
  if (sheetMode.matches && tapGrid(e)) return;
  /* Klick auf einen Slot: Serie bearbeiten bzw. einzelnen Slot wiederholen –
     ohne Recht dazu (Viewer) nur ansehen; beim Ansehen wechselt ein Klick
     auf einen anderen Slot gleich dorthin */
  const el = e.target.closest('.cal-item[data-id]:not(.is-past)');
  if (!el || (calendarView.classList.contains('is-editing') && !(repeat && repeat.readonly))) return;
  const it = slotItem(+el.dataset.id);
  if (!it) return;
  const series = it.seriesId && userSeries.find(r => r.id === it.seriesId);
  if (series) openSeries(spotById(it.spotId), series, it.id);
  else openRepeat(it, 'single');
  revealSlot(calGrid.querySelector(`.cal-item[data-id="${it.id}"]`));
});

slotMenu.addEventListener('click', e => {
  const btn = e.target.closest('[data-remove]');
  if (!btn || !slotMenuItem) return;
  e.stopPropagation();
  const item = slotMenuItem;
  closeSlotMenu();
  removeSlotScope(item, btn.dataset.remove);
});

/* entfernen, was am ✕ gewählt ist (bzw. gleich der Slot, wenn es nur ihn
   gibt) – ohne Toast: Änderungen bestätigt erst „Changes saved“, zurück
   geht es mit ⌘Z oder Discard */
function removeSlotScope(item, scope) {
  const { id, spotId, day, slot, seriesId } = item;
  if (sheetMode.matches) closeRepeat();               /* aus dem Bearbeitungsfeld heraus */
  recordUndo();
  if (scope === 'slot') {
    removeItem(calWeekStart, id);
    mergeSingles(calWeekStart, spotId);               /* eine Serie nur dieser Woche richtet sich neu aus */
    renderCalendar();
    return;
  }
  if (scope === 'always') {
    const r = userSeries.find(sr => sr.id === seriesId);
    updateSeries(r.id, { ...seriesWithout(r, day, slot), end: r.end, override: false });
    renderCalendar();
    return;
  }
  removeSpotSlots(spotId, scope, calWeekStart, day, slot);
  mergeSingles(calWeekStart, spotId);
}

/* Tastatur: Enter (oder Leertaste) auf einem Slot bzw. einem Eintrag der
   Liste wirkt wie ein Klick – öffnet das Feld */
calendarView.addEventListener('keydown', e => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (!(e.target instanceof Element) || !e.target.matches('.cal-item[role="button"], .cal-tray__item[role="button"]')) return;
  e.preventDefault();
  e.target.click();
});

/* Klick daneben, Scrollen, Esc → zu */
document.addEventListener('click', e => { if (!slotMenu.contains(e.target)) closeSlotMenu(); });
mainEl.addEventListener('scroll', () => { if (!slotMenu.hidden) closeSlotMenu(); }, { passive: true });
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeSlotMenu(); });

/* ---------------------------------------------------------------
   Creation History – „+“ an der Liste klappt das Feld nach links auf: links
   die fertigen Spots aus dem SpotTool (zum Anhören, mit Suche wie im
   SpotTool, ⌘K springt hinein), rechts die Liste. In
   eine Kategorie gezogen wird ein Spot dort eine neue Schedule. Steckt er
   schon in der Liste, ist er ausgegraut und lässt sich nicht noch einmal
   ziehen. Zu ist die Spalte nur schmal gerechnet (inert, nicht erreichbar).
   „Change audio“ im Bearbeitungsfeld klappt sie genauso auf: ein Klick auf
   eine Karte setzt den Spot der Schedule – sie behält Name, Slots, Serien
   und Kategorie, nur der Spot darin wechselt.
   --------------------------------------------------------------- */
const calLib     = document.getElementById('cal-lib');
const calLibList = document.getElementById('cal-lib-list');
const calLibSearch = document.getElementById('cal-lib-search');
const calAddBtn  = document.getElementById('cal-add-spots');
let audioSpot = null;                 /* Schedule, deren Spot gerade gewählt wird */

/* das „+“ oben links: offen ist es das ✕ */
function syncAddBtn(open) {
  const label = open ? 'Close' : 'Add spots';
  calAddBtn.setAttribute('aria-expanded', String(open));
  calAddBtn.setAttribute('aria-label', label);
  /* steht der Tooltip gerade da, blendet er mit seinem alten Text aus – der
     neue kommt erst beim nächsten Zeigen */
  const shown = calAddBtn.matches(':hover, :focus-visible');
  calAddBtn.classList.toggle('is-tipless', shown);
  clearTimeout(tipSwap);
  if (shown) tipSwap = setTimeout(() => { calAddBtn.dataset.tip = label; }, 200);
  else calAddBtn.dataset.tip = label;
}
let tipSwap = 0;
['pointerenter', 'pointerleave', 'blur'].forEach(type => calAddBtn.addEventListener(type, () => {
  if (type !== 'blur' || !calAddBtn.matches(':hover')) calAddBtn.classList.remove('is-tipless');
}));

/* is-leaving: schon geschlossen, der Inhalt blendet noch aus (closeLibrary) –
   bis die Fläche zugeht (is-closing), steht das Feld dabei noch offen */
const libraryLeaving = () => calTray.classList.contains('is-adding') && calTray.classList.contains('is-leaving');
const libraryOpen = () => calTray.classList.contains('is-adding') && !libraryLeaving();

/* beim Zugehen bleibt das Feld über Tageszeile und Slots (und behält seinen
   Schatten), bis es wieder schmal ist – sonst malen sie sich beim Einfahren darüber */
let trayClosing = 0;
const trayClosed = () => { clearTimeout(trayClosing); clearReveal(); calTray.classList.remove('is-closing', 'is-leaving', 'is-sliding'); };
calTray.addEventListener('transitionend', e => { if (e.target === calTray && e.propertyName === 'width' && !libraryOpen()) trayClosed(); });

/* am Desktop wächst die Creation History aus dem „+“ (siehe calendar.css):
   solange bleibt das Feld schmal (is-growing) und wird erst breit, wenn sie
   ganz offen ist; zu ist es, wenn sie wieder ganz im Plus verschwunden ist */
let trayGrowing = 0;
const trayGrown = () => { clearTimeout(trayGrowing); calTray.classList.remove('is-growing'); };
function growLibrary() {
  calTray.classList.add('is-adding');
  if (!libReveals()) return;
  calTray.classList.add('is-growing');
  clearTimeout(trayGrowing);
  trayGrowing = setTimeout(trayGrown, 800);
}

/* der Inhalt blendet gestaffelt ein – Kopf, Suche, dann die Karten von oben
   nach unten (nur die zu sehenden), je 40ms später; los geht es kurz bevor die
   Fläche ganz offen ist (LIB_OVERLAP), damit beides ineinandergreift. Alle
   Stücke laufen auf einer Zeitleiste ab dem Klick, gleich lang (endDelay): die
   Fläche braucht davon die ersten --dur. Bis zu seinem Einsatz hält jedes die
   Animation unsichtbar (fill backwards); eine ausgegraute Karte blendet nur
   bis zu ihrem Grau auf */
let libReveal = [];
const LIB_STAGGER = 40;
const LIB_OVERLAP = 160;
const libReveals = () => !reducedMotion.matches && !calTray.classList.contains('is-editing') && matchMedia('(min-width: 981px)').matches;
const trayMs = name => parseFloat(getComputedStyle(calTray).getPropertyValue(name)) || 0;
function clearReveal() {
  libReveal.forEach(a => a.cancel());
  libReveal = [];
}
function revealLibrary() {
  clearReveal();
  if (!libReveals()) return;
  const duration = trayMs('--dur-fast');
  const start = Math.max(0, trayMs('--dur') - LIB_OVERLAP);
  const easing = getComputedStyle(calTray).getPropertyValue('--ease').trim() || 'ease';
  const view = calLibList.getBoundingClientRect();
  const cards = [...calLibList.children].filter(el => {
    const box = el.getBoundingClientRect();
    return !el.hidden && box.top < view.bottom && box.bottom > view.top;
  });
  const parts = [calLib.querySelector('.cal-lib__inner > .cal-tray__head'), calLib.querySelector('.cal-lib__search'), ...cards];
  libReveal = parts.map((el, i) => el.animate({ opacity: [0, getComputedStyle(el).opacity] },
    { duration, delay: start + i * LIB_STAGGER, endDelay: (parts.length - 1 - i) * LIB_STAGGER, easing, fill: 'backwards' }));
}

/* zu: dieselbe Zeitleiste rückwärts – ist sie schon durch, neu aufgesetzt für
   das, was jetzt zu sehen ist, und ab dem Ende; läuft sie noch, von dort
   zurück, wo sie gerade ist. Ist sie wieder bei --dur, geht die Fläche zu
   (collapseLibrary); Schatten und feine Linie sind da gerade weg (--lib-wait) */
let libCollapse = 0;
function rewindLibrary() {
  if (!libReveal.length || libReveal[0].playState !== 'running') {
    revealLibrary();
    libReveal.forEach(a => { a.currentTime = a.effect.getComputedTiming().endTime; });
  }
  const wait = Math.max(0, libReveal[0].currentTime - trayMs('--dur'));
  calTray.style.setProperty('--lib-wait', `${Math.max(0, wait - trayMs('--dur-fast'))}ms`);
  calTray.classList.add('is-leaving');
  libReveal.forEach(a => a.reverse());
  clearTimeout(libCollapse);
  if (!wait) collapseLibrary();
  else libCollapse = setTimeout(() => { if (libraryLeaving()) collapseLibrary(); }, wait);
}

calLib.addEventListener('transitionend', e => {
  if (e.target !== calLib || e.propertyName !== '--lib-s') return;
  if (libraryOpen()) trayGrown(); else trayClosed();
});

function openLibrary() {
  /* sie geht gerade zu: von dort, wo sie ist, wieder vorwärts */
  if (calTray.classList.contains('is-leaving')) {
    clearTimeout(libCollapse);
    clearTimeout(trayClosing);
    const shrinking = calTray.classList.contains('is-closing');
    calTray.classList.remove('is-leaving', 'is-closing');
    if (shrinking) growLibrary();
    libReveal.forEach(a => a.reverse());
    calLib.inert = false;
    syncAddBtn(true);
    return;
  }
  sheetWatch();
  closeRepeat();
  setSheet(true);
  calLibSearch.value = '';
  renderLibrary();
  calLib.inert = false;
  trayClosed();
  growLibrary();
  if (sheetMode.matches) calLibList.scrollTop = 0;
  revealLibrary();
  syncAddBtn(true);
}

/* „Change audio“ / „Choose audio“: dasselbe Feld neben dem Bearbeitungsfeld */
function openAudioPicker(spot) {
  sheetWatch();
  stopPanelAudio();
  audioSpot = spot;
  calLibSearch.value = '';
  renderLibrary();
  calLib.inert = false;
  trayClosed();
  calTray.classList.add('is-adding', 'is-choosing');
  syncAudioBtn();
  const cur = calLibList.querySelector('.is-current');
  if (cur) cur.scrollIntoView({ block: 'center' });
}

/* Rahmen um den Spot, der gerade in der Schedule steckt (beim Wechseln des Audios) */
function syncCurrentAudio() {
  const current = audioSpot && entrySpot(audioSpot);
  calLibList.querySelectorAll('.cal-lib__card').forEach(c => c.classList.toggle('is-current', !!audioSpot && c._spot.title === current));
}

/* Audio der Schedule im Bearbeitungsfeld tauschen oder entfernen: gilt sofort,
   ein Schritt im Verlauf – gemerkt, damit „Cancel“ ihn zurücknehmen kann */
function changeAudio(audio) {
  recordUndo();
  repeat.audioSteps.push(undoStack[undoStack.length - 1]);
  setSpotAudio(repeat.spot.id, audio);
}

const syncAudioBtn = () => calTraySettings.querySelectorAll('[data-act="audio"]')
  .forEach(b => b.classList.toggle('is-active', !!audioSpot));

/* zu: das Aufklappen rückwärts – erst der Inhalt, dann die Fläche */
function closeLibrary() {
  if (!libraryOpen()) return;
  sheetWatch();
  endDragHint();
  if (activePlayer && calLib.contains(activePlayer.el)) activePlayer.stop();
  calLib.inert = true;
  if (libReveals()) rewindLibrary(); else collapseLibrary();
  audioSpot = null;
  syncAudioBtn();
  syncAddBtn(false);
}

function collapseLibrary() {
  calTray.classList.remove('is-adding', 'is-choosing');
  trayGrown();                   /* mitten im Aufgehen zu */
  calTray.classList.add('is-closing');
  clearTimeout(trayClosing);
  trayClosing = setTimeout(trayClosed, 700);
}

function renderLibrary() {
  if (activePlayer && calLib.contains(activePlayer.el)) activePlayer.stop();
  const list = spotToolAudios();
  calLibList.innerHTML = '<p class="cal-lib__none" hidden></p>';
  list.forEach(a => {
    const listed = !audioSpot && spotListed(a.title);
    const card = document.createElement('div');
    card.className = `cal-lib__card${listed ? ' is-listed' : ''}`;
    card.draggable = !audioSpot && !listed && canEdit() && !sheetMode.matches;
    card.innerHTML = `
      <div class="cal-spot__top"><span class="cal-spot__date"></span></div>
      <p class="cal-spot__title"></p>
      <div class="cal-audio">
        <button class="play-btn" aria-label="Play" type="button">${icon('play', 'icon--filled')}</button>
        <div class="slider"><div class="slider__track"></div><div class="slider__progress"></div><div class="slider__thumb"></div></div>
        <span class="card__time"></span>
      </div>`;
    card.querySelector('.cal-spot__date').textContent = a.date;
    card.querySelector('.cal-spot__title').textContent = a.title;
    card._spot = a;
    createPlayer({
      playBtn: card.querySelector('.play-btn'),
      slider: card.querySelector('.slider'),
      timeEl: card.querySelector('.card__time'),
      duration: a.duration,
      resetOnStop: true,
    });
    calLibList.appendChild(card);
  });
  syncCurrentAudio();
  filterLibrary();
}

/* Suche: blendet nur aus – ein laufender Player spielt weiter */
function filterLibrary() {
  const q = calLibSearch.value.trim().toLowerCase();
  const cards = [...calLibList.querySelectorAll('.cal-lib__card')];
  let shown = 0;
  cards.forEach(card => {
    const hit = card._spot.title.toLowerCase().includes(q);
    card.hidden = !hit;
    if (hit) shown++;
    else if (activePlayer && card.contains(activePlayer.el)) activePlayer.stop();
  });
  const none = calLibList.querySelector('.cal-lib__none');
  none.textContent = cards.length ? 'No spots match your search.' : 'No spots';
  none.hidden = shown > 0;
}

calLibSearch.addEventListener('input', filterLibrary);
document.addEventListener('keydown', e => {
  if (calendarView.hidden || !libraryOpen() || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
  e.preventDefault();
  calLibSearch.focus();
  calLibSearch.select();
});

/* „+“ klappt auf, als ✕ wieder zu */
calAddBtn.addEventListener('click', () => (libraryOpen() ? closeLibrary() : openLibrary()));
document.getElementById('cal-lib-close').addEventListener('click', closeLibrary);
/* Esc schließt nur das Feld – ein Bearbeitungsfeld daneben bleibt offen */
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !libraryOpen()) return;
  if (audioSpot) e.stopImmediatePropagation();
  closeLibrary();
});

/* Klick statt Ziehen: kurz zeigen, wohin die Karte gehört – sie ruckt Richtung
   Liste (daneben oder darunter) und federt zurück, die Kategorien leuchten
   auf, und über der Klickstelle steht ein weißer Hinweis wie ein Tooltip */
let dragHint = null;                   /* { card, tip, timers } */

function hintDrag(card, e) {
  endDragHint();
  const cr = card.getBoundingClientRect(), lr = calTrayList.getBoundingClientRect();
  const beside = lr.left >= cr.right - 1;
  card.style.setProperty('--nudge-x', beside ? '6px' : '0px');
  card.style.setProperty('--nudge-y', beside ? '0px' : '6px');
  void card.offsetWidth;               /* Animation neu starten, auch beim zweiten Klick */
  card.classList.add('is-nudging');
  calTray.classList.add('is-hinting');
  const z = uiZoom();
  const tip = document.createElement('div');
  tip.className = 'cal-drag-tip';
  tip.textContent = 'Drag into a category';
  tip.style.left = `${e.clientX / z}px`;
  tip.style.top = `${e.clientY / z}px`;
  document.body.appendChild(tip);
  dragHint = { card, tip, timers: [
    setTimeout(() => { card.classList.remove('is-nudging'); calTray.classList.remove('is-hinting'); }, 900),
    setTimeout(() => tip.classList.add('is-leaving'), 1800),
    setTimeout(endDragHint, 2000),
  ] };
}

function endDragHint() {
  if (!dragHint) return;
  dragHint.timers.forEach(clearTimeout);
  dragHint.card.classList.remove('is-nudging');
  calTray.classList.remove('is-hinting');
  dragHint.tip.remove();
  dragHint = null;
}

/* der Hinweis steht fest am Bildschirm – scrollt die Liste, geht er */
calLibList.addEventListener('scroll', endDragHint, { passive: true });

/* Klick auf die Karte, nicht in den Player: Spot wählen (Change audio) –
   sonst der Hinweis aufs Ziehen */
calLibList.addEventListener('click', e => {
  const card = e.target.closest('.cal-lib__card');
  if (!card || e.target.closest('.cal-audio')) return;
  const cat = e.target.closest('.cal-lib__cat');
  if (cat) { addFromLibrary(card._spot, cat.dataset.cat); return; }
  if (!audioSpot && sheetMode.matches) { askCategory(card); return; }
  if (!audioSpot) { if (card.draggable) hintDrag(card, e); return; }
  /* sie bleibt offen – nur der Rahmen wandert, und im Feld daneben steht der
     neue Spot; zu geht es mit dem ✕ */
  const a = card._spot;
  if (a.title === entrySpot(audioSpot)) return;
  changeAudio(a.title === audioSpot.title ? null : { title: a.title });
});

/* ziehen – nur über Titel und Fläche, im Player wird gespult */
let libGrabsPlayer = false;
calLibList.addEventListener('pointerdown', e => { libGrabsPlayer = !!e.target.closest('.cal-audio'); });
calLibList.addEventListener('dragstart', e => {
  const card = e.target.closest('.cal-lib__card[draggable="true"]');
  if (!card || libGrabsPlayer || !canEdit()) { e.preventDefault(); return; }
  const a = card._spot;
  endDragHint();
  calDrag = { from: 'library', title: a.title, duration: a.duration };
  /* „move“ nur für das Ablegen neben den Kategorien (siehe unten bei dragover) */
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData('text/plain', a.title);
  liftCard(e, card);
  setLit(null);
});

/* Ziehen aus der Creation History: statt eines festen Zugbilds schrumpft die
   Karte kurz zur kleinen Version, die am Zeiger hängt – so breit wie ein
   Eintrag der Liste, noch ohne Kategorie. Das Zugbild des Browsers bleibt
   leer; das Bild folgt dem Zeiger über dragover, 1:1 ohne Nachziehen. Beim
   Loslassen fliegt es an seinen Platz (settleLift) */
const BLANK_DRAG = new Image();
BLANK_DRAG.src = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
let lifted = null;                     /* { el, box, z, x, y, title, at } – das schwebende Bild, solange gezogen wird */

function liftCard(e, card) {
  dropLift();
  e.dataTransfer.setDragImage(BLANK_DRAG, 0, 0);
  const z = uiZoom(), r = card.getBoundingClientRect();
  const cw = r.width / z, ch = r.height / z;
  const px = (e.clientX - r.left) / z, py = (e.clientY - r.top) / z;
  /* die kleine Version: so breit wie ein Eintrag der Liste (höchstens wie am
     Desktop), der Zeiger an derselben Stelle der Breite, in der Höhe mittig */
  const w = Math.min(calTrayList.clientWidth - 12, 264), h = 28;
  const ox = Math.min(Math.max(px / cw * w, 14), w - 14), oy = h / 2;
  const el = document.createElement('div');
  el.className = 'cal-lift is-card';
  el.innerHTML = '<div class="cal-lift__box"><span class="cal-lift__title"></span></div>';
  const box = el.firstChild;
  const snap = card.cloneNode(true);   /* die Karte, wie sie war – blendet beim Schrumpfen aus */
  snap.removeAttribute('draggable');
  snap.className = 'cal-lib__card cal-lift__card';
  snap.style.cssText = `width:${cw}px;height:${ch}px;`;
  box.prepend(snap);
  box.querySelector('.cal-lift__title').textContent = card._spot.title;
  box.style.cssText = `left:${-px}px;top:${-py}px;width:${cw}px;height:${ch}px;`;
  document.body.appendChild(el);
  lifted = { el, box, z, title: card._spot.title, x: e.clientX, y: e.clientY, at: performance.now() };
  moveLift(e.clientX, e.clientY);
  void box.offsetWidth;                /* Ausgangslage: genau über der Karte */
  el.classList.remove('is-card');
  Object.assign(box.style, { left: `${-ox}px`, top: `${-oy}px`, width: `${w}px`, height: `${h}px` });
}

function moveLift(x, y) {
  if (!lifted) return;
  lifted.x = x;
  lifted.y = y;
  lifted.el.style.transform = `translate(${x / lifted.z}px, ${y / lifted.z}px)`;
}

/* ohne Ziel: blendet am Zeiger aus */
function dropLift() {
  if (!lifted) return;
  const { el } = lifted;
  lifted = null;
  el.classList.add('is-gone');
  setTimeout(() => el.remove(), 160);
}

/* nach dem Ziehen kennt der Browser :hover erst wieder, wenn sich die Maus
   bewegt – die Karte unter dem Zeiger bleibt so lange in der Hover-Farbe,
   bis er sie verlässt */
function holdHover(card) {
  card.classList.add('is-hover');
  const off = e => {
    if (card.contains(e.target)) return;
    card.classList.remove('is-hover');
    document.removeEventListener('pointermove', off);
  };
  document.addEventListener('pointermove', off);
}

/* Platz, an den das Bild fliegt – nur, wenn er in seiner Liste und im Fenster zu sehen ist */
function shownRect(el, list) {
  if (!el || !el.isConnected || el.hidden) return null;
  const r = el.getBoundingClientRect(), l = list.getBoundingClientRect();
  const top = Math.max(l.top, 0), bottom = Math.min(l.bottom, innerHeight);
  return r.width && r.bottom > top && r.top < bottom ? r : null;
}

/* Loslassen: das Bild fliegt an seinen Platz und geht dort auf – abgelegt in
   den neuen Eintrag der Liste (es nimmt dabei dessen Farbe an), sonst zurück in
   die Karte, aus der es kam (es wächst wieder zur Karte). Ist der Platz nicht
   zu sehen, blendet es am Zeiger aus */
function settleLift(entry = null, category = null) {
  if (!lifted) return;
  const { el, box, z, x, y, title } = lifted;
  const card = !entry && libraryOpen()
    ? [...calLibList.querySelectorAll('.cal-lib__card')].find(c => c._spot && c._spot.title === title)
    : null;
  const r = entry ? shownRect(entry, calTrayList) : shownRect(card, calLibList);
  if (!r) { dropLift(); return; }
  lifted = null;
  if (entry) {
    el.style.cssText += catStyle(category);
    el.classList.add('is-landing');
    entry.classList.add('is-arriving');    /* der Eintrag erscheint, wenn das Bild angekommen ist */
  } else {
    el.classList.add('is-card', 'is-returning');
    if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) { el.classList.add('is-hovered'); holdHover(card); }
  }
  Object.assign(box.style, { left: `${(r.left - x) / z}px`, top: `${(r.top - y) / z}px`, width: `${r.width / z}px`, height: `${r.height / z}px` });
  const ms = parseFloat(getComputedStyle(box).transitionDuration) * 1000 || 0;
  setTimeout(() => {
    if (entry) entry.classList.remove('is-arriving');
    el.remove();
  }, ms + 20);
}

/* Während eine Karte gezogen wird, nimmt die ganze Seite das Ablegen an: so
   fliegt sie beim Loslassen sofort zurück – sonst schickt macOS erst das leere
   Zugbild zurück, und dragend kommt spät. Neben den Kategorien heißt es „move“,
   der Zeiger zeigt dort kein Plus */
document.addEventListener('dragover', e => {
  if (!lifted) return;
  if (e.clientX || e.clientY) moveLift(e.clientX, e.clientY);
  if (e.defaultPrevented) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
});
document.addEventListener('drop', e => {
  if (!lifted || e.defaultPrevented) return;
  e.preventDefault();
  endDrag();
});
/* Sicherheitsnetz: während des Ziehens kommen keine Zeigerereignisse – kommt
   wieder eins, ist das Ziehen vorbei (auch wenn dragend die Karte nicht mehr
   erreicht, weil die Liste neu gezeichnet wurde) */
document.addEventListener('pointermove', () => { if (lifted && performance.now() - lifted.at > 100) settleLift(); });

/* Liste geändert (Undo, Discard, Store) – Tags nachziehen */
onPlanChange(kind => {
  if (kind !== 'spots' || !libraryOpen()) return;
  /* beim Wechseln des Audios nur der Rahmen: Scrollstand und Player bleiben */
  if (audioSpot) syncCurrentAudio(); else renderLibrary();
});

/* ---------------------------------------------------------------
   Handy und iPad hochkant: das Feld ist ein Blatt am unteren Rand (Styles am
   Ende von calendar.css). In Ruhe steht es nur mit Griff und Überschrift
   herein; ein Tipp oder Hochziehen holt es ganz herauf, Hinunterziehen legt es
   wieder ab – ein offenes Bearbeitungsfeld bleibt dabei offen, so sieht man die
   Vorschau im Kalender. Statt zu ziehen tippt man:
   - auf einen freien Slot: das Blatt kommt mit der Liste, der gewählte Spot
     landet dort (tapPlace)
   - auf einen Spot: das Bearbeitungsfeld, darin der Slot mit Move (danach auf
     einen freien Slot tippen, tapMove) und Remove
   - auf eine Karte der Creation History: Kategorie wählen
   --------------------------------------------------------------- */
const sheetMode     = matchMedia('(max-width: 980px)');
const calSheetGrip  = document.getElementById('cal-sheet-grip');
const calSheetX     = document.getElementById('cal-sheet-x');
const calTrayMain   = calTray.querySelector('.cal-tray__main');
const calTrayTitle  = document.getElementById('cal-tray-title');
let sheetUp   = false;
let sheetFrom = null;                  /* Oberkante vor der Änderung – gesetzt, bis das Gleiten beginnt */
let sheetAnim = null;
let tapPlace  = null;                  /* { week, day, slot } – freier Slot, für den gerade ein Spot gewählt wird */
let tapMove   = null;                  /* { week, id } – Slot, der gerade seinen neuen Platz sucht */

/* Oberkante des Blatts am Bildschirm; nicht zu sehen = unter dem Rand */
const sheetTop = () => (calTray.getClientRects().length ? calTray.getBoundingClientRect().top : innerHeight);

/* vor jeder Änderung an Lage oder Inhalt: das Blatt gleitet danach von dort,
   wo es gerade steht, an seinen neuen Platz. Mehrere Änderungen in einem Zug
   (zu, auf, neuer Inhalt) werden ein einziger Weg */
function sheetWatch() {
  if (sheetFrom !== null || !sheetMode.matches || calendarView.hidden || reducedMotion.matches) return;
  sheetFrom = sheetTop();
  queueMicrotask(() => {
    const from = sheetFrom;
    sheetFrom = null;
    if (sheetAnim) sheetAnim.cancel();
    sheetAnim = null;
    const by = from - sheetTop();
    if (Math.abs(by) < 1) return;
    sheetAnim = calTray.animate({ translate: [`0 ${by}px`, '0 0'] },
      { duration: trayMs('--dur'), easing: getComputedStyle(calTray).getPropertyValue('--ease').trim() || 'ease' });
  });
}

function setSheet(up) {
  if (up !== sheetUp) sheetWatch();
  sheetUp = up;
  if (!up) tapPlace = null;
  syncTap();
}

/* Zustand ans Blatt: abgelegt ist sein Inhalt nicht erreichbar – ein Tipp
   darauf holt es herauf */
function syncSheet() {
  const down = sheetMode.matches && !sheetUp;
  calTray.classList.toggle('is-up', sheetUp);
  calTrayMain.inert = down && !tapMove;
  calTraySettings.inert = down;
  if (libraryOpen()) calLib.inert = down;
  calSheetGrip.setAttribute('aria-expanded', String(sheetUp));
  sheetRoom();
}

/* Platz unter dem Kalender, damit auch die letzten Slots über dem offenen
   Blatt stehen können; beim Ablegen scrollt die Seite erst zurück, dann geht
   er weg */
let roomTimer = 0;
function sheetRoom() {
  clearTimeout(roomTimer);
  const set = px => calendarView.style.setProperty('--sheet-room', `${px}px`);
  if (!sheetMode.matches || calendarView.hidden) { set(0); return; }
  if (sheetUp) { set(calTray.offsetHeight); return; }
  const room = parseFloat(calendarView.style.getPropertyValue('--sheet-room')) || 0;
  if (!room) return;
  const end = document.documentElement.scrollHeight - room - innerHeight;
  if (scrollY <= end) { set(0); return; }
  scrollTo({ top: end, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  roomTimer = setTimeout(() => set(0), 600);
}

/* der angetippte Slot steht zwischen Tagesleiste und Blatt – sonst dorthin scrollen */
function revealSlot(el) {
  if (!el || !sheetMode.matches || !sheetUp) return;
  sheetRoom();
  const box = el.getBoundingClientRect();
  const top = calDays.getBoundingClientRect().height + 56, bottom = innerHeight - calTray.offsetHeight;
  if (box.top >= top + 6 && box.bottom <= bottom - 12) return;
  scrollBy({ top: (box.top + box.bottom - top - bottom) / 2, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
}

/* angetippter Slot bzw. Verschieben: im Kalender markiert, in der Überschrift
   genannt – anderer Tag, andere Woche: gewählt wird neu, verschoben nur in
   derselben Woche */
function syncTap() {
  const moving = tapMove && tapMove.week === +calWeekStart ? slotItem(tapMove.id) : null;
  if (!moving) tapMove = null;
  if (tapPlace && (tapPlace.week !== +calWeekStart || tapPlace.day !== calDay)) tapPlace = null;
  calGrid.querySelectorAll('.is-picked').forEach(el => el.classList.remove('is-picked'));
  const el = moving ? calGrid.querySelector(`.cal-item[data-id="${moving.id}"]`)
    : tapPlace && calGrid.querySelector(`.cal-cell[data-day="${tapPlace.day}"][data-slot="${tapPlace.slot}"]`);
  if (el) el.classList.add('is-picked');
  calendarView.classList.toggle('is-moving', !!moving);
  calTray.classList.toggle('is-placing', !!tapPlace);
  calTray.classList.toggle('is-moving', !!moving);
  calSheetX.hidden = !moving;
  calTrayTitle.textContent = moving ? `Move “${entryName(spotById(moving.spotId))}”`
    : tapPlace ? `${shortDate(calWeekDays(calWeekStart)[tapPlace.day])}, ${slotTime(tapPlace.slot)}` : 'Scheduling Spots';
  syncSheet();
}

function clearTap() {
  if (!tapPlace && !tapMove) return;
  tapPlace = tapMove = null;
  syncTap();
}

/* Tipp ins Raster (vom Klick auf den Kalender, oben) – true, wenn er hier
   schon erledigt ist */
function tapGrid(e) {
  /* abgelegtes Bearbeitungsfeld: kommt wieder herauf */
  if (repeat && !repeat.readonly) { if (!sheetUp) setSheet(true); return true; }
  const cell = e.target.closest('.cal-cell:not(.is-past)');
  if (tapMove) {
    if (cell) moveTo(+cell.dataset.day, +cell.dataset.slot);
    return true;
  }
  if (!cell || !canEdit()) return false;
  if (libraryOpen()) closeLibrary();
  setSheet(true);
  tapPlace = { week: +calWeekStart, day: +cell.dataset.day, slot: +cell.dataset.slot };
  syncTap();
  revealSlot(cell);
  return true;
}

/* Move: das Blatt legt sich ab, der nächste Tipp auf einen freien Slot – auch
   an einem anderen Tag der Woche – verschiebt wie das Ziehen: nur dieses Mal */
function startMove(id) {
  closeRepeat();
  tapMove = { week: +calWeekStart, id };
  syncTap();
}
function moveTo(day, slot) {
  const it = slotItem(tapMove.id);
  tapMove = null;
  recordUndo();
  moveItem(calWeekStart, it.id, day, slot);
  mergeSingles(calWeekStart, it.spotId);
  renderCalendar();
}
calSheetX.addEventListener('click', clearTap);

/* Creation History: die angetippte Karte fragt nach der Kategorie. Damit
   kommt der Spot in die Liste – war ein freier Slot gewählt, gleich dorthin */
function askCategory(card) {
  const open = calLibList.querySelector('.cal-lib__cats');
  const same = open && card.contains(open);
  if (open) open.remove();
  if (same || card.classList.contains('is-listed') || !canEdit()) return;
  const h = card.offsetHeight;
  card.insertAdjacentHTML('beforeend', `<div class="cal-lib__cats">${TRAY_CATS.map(c =>
    `<button class="cal-lib__cat" data-cat="${c.value}" type="button" style="${catStyle(c.value)}">${c.label}</button>`).join('')}</div>`);
  /* erst hinscrollen (volle Höhe), dann aufgehen lassen */
  card.scrollIntoView({ block: 'nearest', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  if (!reducedMotion.matches) card.animate({ height: [`${h}px`, `${card.offsetHeight}px`] }, { duration: trayMs('--dur-fast'), easing: 'ease-out' });
}
function addFromLibrary({ title, duration }, category) {
  recordUndo();
  const added = addToList({ title, duration }, category);
  if (!added) return;
  const at = tapPlace;
  closeLibrary();
  if (at) { placeFromList(added.id, at.day, at.slot); return; }
  renderCalendar();
  const entry = calTrayList.querySelector(`.cal-tray__item[data-spot="${added.id}"]`);
  if (entry) entry.scrollIntoView({ block: 'center' });
}

/* ---- Hochziehen und Ablegen: das Blatt folgt dem Finger 1:1, über seinen
   Anschlag hinaus nur zäh; beim Loslassen entscheidet der Schwung, ohne
   Schwung die nähere Lage ---- */
let sheetDrag = null;                  /* { y, base, min, max, at, v, on } */
let sheetDragged = false;              /* gerade gezogen – der Klick danach zählt nicht */

function dragSheet(y) {
  if (!sheetDrag) return;
  const d = sheetDrag, now = performance.now();
  if (!d.on) {
    /* von dort, wo es gerade ist – auch mitten im Gleiten */
    const top = sheetTop();
    if (sheetAnim) sheetAnim.cancel();
    sheetAnim = null;
    const rest = sheetTop();
    const upTop = innerHeight - calTray.offsetHeight;
    Object.assign(d, { on: true, y, base: top - rest, min: upTop - rest, max: innerHeight - trayMs('--sheet-peek') - rest, lastY: y, at: now, v: 0 });
    calTray.classList.add('is-dragged');
  }
  if (now > d.at) d.v = 0.6 * (y - d.lastY) / (now - d.at) + 0.4 * d.v;
  d.lastY = y;
  d.at = now;
  let to = d.base + y - d.y;
  if (to < d.min) to = d.min + (to - d.min) * 0.15;
  if (to > d.max) to = d.max + (to - d.max) * 0.15;
  d.to = to;
  calTray.style.translate = `0 ${to}px`;
}

function dropSheet() {
  const d = sheetDrag;
  sheetDrag = null;
  if (!d || !d.on) return;
  sheetDragged = true;
  setTimeout(() => { sheetDragged = false; }, 30);
  const v = performance.now() - d.at > 80 ? 0 : d.v;     /* px je ms; kurz stehen geblieben = kein Schwung */
  const up = Math.abs(v) > 0.35 ? v < 0 : d.to < (d.min + d.max) / 2;
  sheetWatch();
  calTray.classList.remove('is-dragged');
  calTray.style.translate = '';
  setSheet(up);
}

/* am Griff und an der Überschrift, abgelegt überall */
const sheetHandle = target => (!sheetUp ? !tapMove
  : !!target.closest('.cal-sheet__grip') || (!!target.closest('.cal-tray__head, .cal-repeat__head') && !target.closest('button, input')));
calTray.addEventListener('pointerdown', e => {
  if (!sheetMode.matches || !e.isPrimary || e.button || !sheetHandle(e.target)) return;
  sheetDrag = { y: e.clientY, id: e.pointerId };
});
document.addEventListener('pointermove', e => {
  if (!sheetDrag || sheetDrag.id !== e.pointerId) return;
  if (sheetDrag.on || Math.abs(e.clientY - sheetDrag.y) > 5) dragSheet(e.clientY);
});
['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, e => {
  if (sheetDrag && sheetDrag.id === e.pointerId) dropSheet();
}));

/* mit dem Finger auch am Inhalt: hinunterziehen, wenn seine Liste ganz oben steht */
let sheetPull = null;
calTray.addEventListener('touchstart', e => {
  sheetPull = null;
  if (!sheetMode.matches || !sheetUp || e.touches.length > 1 || sheetHandle(e.target)) return;
  if (e.target.closest('.slider, input, .dropdown__menu, .datepicker')) return;
  const list = e.target.closest('.cal-tray__list, .cal-lib__list, .cal-tray__settings');
  if (list && list.scrollTop > 0) return;
  sheetPull = { x: e.touches[0].clientX, y: e.touches[0].clientY };
}, { passive: true });
calTray.addEventListener('touchmove', e => {
  if (!sheetPull) return;
  const { clientX, clientY } = e.touches[0];
  if (!sheetDrag) {
    const dy = clientY - sheetPull.y;
    if (dy <= 0 || Math.abs(clientX - sheetPull.x) > dy) { sheetPull = null; return; }
    sheetDrag = { y: clientY };
  }
  e.preventDefault();
  dragSheet(clientY);
}, { passive: false });
['touchend', 'touchcancel'].forEach(type => calTray.addEventListener(type, () => {
  if (!sheetPull) return;
  sheetPull = null;
  dropSheet();
}));

/* schwebende Menüs und Datumsfelder gehören zu ihrer Zeile – beim Scrollen zu */
calTraySettings.addEventListener('scroll', () => { if (sheetMode.matches) closeAllMenus(); }, { passive: true });

/* Datumsfeld im Blatt: schwebt unter seiner Zeile, bei wenig Platz weiter oben */
function floatDatepicker(field, pop) {
  if (!sheetMode.matches || !calTray.contains(field)) return;
  const f = field.getBoundingClientRect(), t = calTray.getBoundingClientRect();
  const w = Math.min(300, t.width - 36);
  const left = Math.min(Math.max(f.left, t.left + 18), t.right - 18 - w);
  Object.assign(pop.style, { position: 'fixed', right: 'auto', bottom: 'auto', left: `${left}px`, width: `${w}px` });
  pop.style.top = `${Math.max(8, Math.min(f.bottom + 6, innerHeight - pop.offsetHeight - 12))}px`;
}

/* Tipp: der Griff schaltet um, abgelegt holt jeder Tipp das Blatt herauf */
calTray.addEventListener('click', e => {
  if (!sheetMode.matches) return;
  if (sheetDragged) { e.stopPropagation(); e.preventDefault(); return; }
  if (!sheetUp) { if (!tapMove) setSheet(true); return; }
  if (e.target.closest('.cal-sheet__grip')) setSheet(false);
}, true);

/* zwischen Blatt und Feld daneben (Gerät gedreht, Fenster gezogen) */
sheetMode.addEventListener('change', () => {
  if (audioSpot || libraryOpen()) closeLibrary();
  sheetUp = !!repeat;
  clearTap();
  syncSheet();
  if (repeat) renderRepeat();
});
window.addEventListener('resize', () => { if (sheetUp) sheetRoom(); });
syncTap();

/* ---------------------------------------------------------------
   Einstellungen nach dem Ablegen – im Ready-Feld, das sich dafür in der
   Kategoriefarbe einfärbt:
   - Days: dieser Tag oder Weekly (Wochentage + Laufzeit)
   - Times per day: einmal oder Repeat (alle N Minuten bis Uhrzeit)
   Weekly legt eine Serie an (plan.js), die auch für spätere Wochen gilt.
   --------------------------------------------------------------- */
/* Enddatum: null = ohne Ende („No end“), '' = noch nicht gewählt, sonst 'dd.mm.yyyy' */
const endOf = r => (r.end ? parseDate(r.end) : null);
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/* Datepicker wie im alten Scheduler: Monatsansicht, Montag zuerst, optional
   „Set to infinite“; Tage vor min sind gesperrt */
function openDatepicker(field, { value, min = null, onSelect, allowInfinite = false, onInfinite = null }) {
  closeAllMenus();
  const selected = value ? parseDate(value) : (min || new Date());
  let viewYear = selected.getFullYear();
  let viewMonth = selected.getMonth();
  const today = fmtDate(new Date());

  const pop = document.createElement('div');
  pop.className = 'datepicker';
  field.appendChild(pop);

  const render = () => {
    const offset = dayIdx(new Date(viewYear, viewMonth, 1));       /* Montag zuerst */
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const date = new Date(viewYear, viewMonth, i - offset + 1);   /* Date rollt Monatsgrenzen selbst über */
      const label = fmtDate(date);
      const muted = date.getMonth() !== viewMonth;
      const off = min && date < min;
      cells += `<button class="datepicker__day${muted ? ' is-muted' : ''}${off ? ' is-disabled' : ''}${label === value ? ' is-selected' : ''}${label === today ? ' is-today' : ''}" data-date="${label}" type="button"${off ? ' disabled' : ''}>${date.getDate()}</button>`;
    }
    pop.innerHTML = `
      <div class="datepicker__head">
        <button class="datepicker__nav" data-nav="-1" type="button" aria-label="Previous month">${icon('chevron-left')}</button>
        <span class="datepicker__month">${MONTH_LONG[viewMonth]} ${viewYear}</span>
        <button class="datepicker__nav" data-nav="1" type="button" aria-label="Next month">${icon('chevron-right')}</button>
      </div>
      <div class="datepicker__grid">
        ${DAYS.map(d => `<span class="datepicker__dow">${d}</span>`).join('')}
        ${cells}
      </div>
      ${allowInfinite ? `<div class="datepicker__foot"><button class="datepicker__infinite" type="button">${icon('infinity')}No end</button></div>` : ''}`;
  };

  pop.addEventListener('click', e => {
    e.stopPropagation();
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      viewMonth += parseInt(nav.dataset.nav, 10);
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      render();
      return;
    }
    const day = e.target.closest('[data-date]:not([disabled])');
    if (day) { pop.remove(); onSelect(day.dataset.date); return; }
    if (e.target.closest('.datepicker__infinite')) { pop.remove(); if (onInfinite) onInfinite(); }
  });

  render();
  floatDatepicker(field, pop);
}
const EVERY = [15, 30, 45, 60, 90, 120];
const longDate = d => `${DAY_NAMES[dayIdx(d)].slice(0, 3)} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;

function daysLabel(days) {
  const idx = DAYS.slice(0, CAL_DAYS).map((d, i) => (days.includes(d) ? i : -1)).filter(i => i >= 0);
  const run = idx.length > 2 && idx[idx.length - 1] - idx[0] === idx.length - 1;
  return run ? `${DAYS[idx[0]]}–${DAYS[idx[idx.length - 1]]}` : idx.map(i => DAYS[i]).join(', ');
}

/* Einstellungen im Ready-Feld – drei Fälle:
   'drop'   gerade aus der Liste abgelegt (Cancel nimmt den Slot wieder raus)
   'single' Klick auf einen einzelnen Slot (Cancel schließt nur)
   'series' Klick auf einen Slot einer Serie: Tage, Laufzeit, Uhrzeiten */
let repeat = null;                    /* { kind, item, week, spot, date, days: Set, end, override,
                                          drop/single: mode 'day'|'weekly', perDay 'once'|'repeat', every, until,
                                          series: series, times: [slot, …], weekly: [{ day, slot, to }] (Entwurf) } */

/* Uhrzeiten eines Tages mit der aktuellen Einstellung (Slot-Indizes) */
function repeatSlots(r) {
  if (r.kind === 'series') return r.times;
  if (r.perDay === 'once') return [r.item.slot];
  const step = r.every / SLOT_MIN;
  const last = slotIndex(r.until);
  const list = [];
  for (let s = r.item.slot; s <= last && s < CAL_SLOTS; s += step) list.push(s);
  return list;
}

const isWeekly = r => r.kind === 'series' || r.mode === 'weekly';

/* wöchentliche Ausnahmen des Entwurfs, die gerade wirken (Tag und Uhrzeit der Serie gewählt) */
const draftWeekly = r => (r.kind === 'series' ? cleanWeekly(r.weekly, DAYS.filter(d => r.days.has(d)), r.times) : []);

/* je Spot eine Serie: Weekly an einem einzelnen Slot kommt in die laufende Serie des Spots */
const joinsSeries = r => (r.kind !== 'series' && r.mode === 'weekly' ? runningSeries(r.spot.id, repeatStart(r)) : null);

/* legt „Done“ eine neue Serie an? (dann auch in alle Stores möglich) */
const isNewSeries = r => (r.kind === 'series' ? !r.series : r.mode === 'weekly' && !joinsSeries(r));

/* Serienbeginn: bestehende Serie wie gehabt; neue Serien gelten ab dem
   Montag ihrer Woche (Gespieltes wird beim Eintragen übersprungen) */
const repeatStart = r => (r.kind === 'series' ? r.start : mondayOf(r.date));

/* gibt es noch, worum es geht? (sonst endet die Bearbeitung) */
const repeatAlive = () => (repeat.kind === 'series'
  ? (repeat.series ? userSeries.includes(repeat.series) : spots.includes(repeat.spot) && !repeat.spot.retired && repeat.spot.ready)
  : weekItems(repeat.week).some(i => i.id === repeat.item.id));

/* Einstellung vollständig? (Tage gewählt, Enddatum gesetzt, Uhrzeiten da) */
const repeatValid = r => !(isWeekly(r) && (!r.days.size || r.end === '')) && repeatSlots(r).length > 0;

function stopPanelAudio() {
  if (activePlayer && calTraySettings.contains(activePlayer.el)) activePlayer.stop();
}

function closeRepeat() {
  if (!repeat) return;
  sheetWatch();
  setSheet(false);
  if (audioSpot) closeLibrary();
  /* sie fährt noch hinein: so auch zu Ende, obwohl das Feld schon wechselt */
  calTray.classList.toggle('is-sliding', calTray.classList.contains('is-closing'));
  stopPanelAudio();
  clearPreview();
  repeat = null;
  calTraySettings.hidden = true;
  calTraySettings.innerHTML = '';
  calTray.classList.remove('is-editing');
  calTray.removeAttribute('style');
  calendarView.classList.remove('is-editing', 'is-draft');
}

function enterEditing(spot) {
  sheetWatch();
  clearTap();
  setSheet(true);
  closeLibrary();
  /* das Feld wird zum Bearbeitungsfeld: sie schiebt sich gleich hinaus */
  if (libraryLeaving()) collapseLibrary();
  calTray.classList.remove('is-leaving', 'is-sliding');
  clearReveal();
  calTray.classList.add('is-editing');
  calTray.style.cssText = catStyle(spot.category);
  calTraySettings.hidden = false;
  /* Bearbeitungsmodus: bestehende Slots treten zurück, die betroffenen bleiben */
  calendarView.classList.add('is-editing');
}

function openRepeat(item, kind = 'drop') {
  closeRepeat();
  const spot = spotById(item.spotId);
  const date = calWeekDays(calWeekStart)[item.day];
  const lastStart = slotTime(CAL_SLOTS - 1);
  const until = minutesOf(slotTime(item.slot)) < minutesOf('18:00') ? '18:00' : lastStart;
  repeat = { kind, item, week: new Date(calWeekStart), spot, date, mode: 'day', days: new Set([DAYS[item.day]]), end: null, perDay: 'once', every: 60, until, override: false, steps: undoStack.length, audioSteps: [],
             tapped: kind === 'single' ? item.id : null,
             readonly: kind === 'single' && !canEditItem(item), allStores: false };
  enterEditing(spot);
  renderRepeat();
}

/* Serien eines Spots, die noch laufen oder kommen (je Spot eine, nach ihr ggf. eine spätere);
   ist alles vorbei, die zuletzt gelaufene – zum Verlängern. Abgeschlossene
   Teile bearbeiteter Serien (past) sind nur noch Geschichte. */
function spotSeries(spotId) {
  const today = dayStart(new Date());
  const own = userSeries.filter(r => r.spotId === spotId && !r.past);
  const live = own.filter(r => !r.end || r.end >= today);
  if (!live.length && own.length) return [own.reduce((a, b) => (b.end > a.end ? b : a))];
  const first = r => Math.min(...r.days.map(d => DAYS.indexOf(d))) * CAL_SLOTS + Math.min(...r.slots);
  return live.sort((a, b) => first(a) - first(b));
}

/* series null: neue Serie ab heute; tapped: der Slot, auf den geklickt wurde */
function openSeries(spot, series = null, tapped = null) {
  closeRepeat();
  repeat = {
    kind: 'series', item: null, week: new Date(calWeekStart), spot, series, tapped,
    start: series ? series.start : mondayOf(new Date()),
    days: new Set(series ? series.days : []), end: series && series.end ? fmtDate(series.end) : null,
    times: series ? [...series.slots].sort((a, b) => a - b) : [], override: false,
    weekly: series ? (series.weekly || []).map(w => ({ ...w })) : [],
    once: series ? onceSaved(series).map(x => ({ date: x.date, slot: x.slot, to: x.to && { ...x.to }, ...(x.slot === null && { key: onceKey(x) }) })) : [],
    readonly: series ? !canEditEntry(series) : !canPlaceSpot(spot), allStores: false, audioSteps: [],
  };
  enterEditing(spot);
  renderRepeat();
}

/* Handy: der angetippte Slot mit Move und Remove – am Desktop zieht man ihn
   bzw. nimmt das ✕ am Slot */
function tappedRow(r) {
  const it = sheetMode.matches && !r.readonly && r.tapped && sameDay(calWeekStart, r.week) && slotItem(r.tapped);
  if (!it) return '';
  return `
    <div class="cal-box cal-tapped">
      <span class="cal-tapped__at">${shortDate(calWeekDays(calWeekStart)[it.day])}, ${slotTime(it.slot)}</span>
      <button class="cal-spot__change" data-act="move" type="button">Move</button>
      <button class="cal-spot__change" data-act="remove" type="button">Remove</button>
    </div>`;
}

/* Audio des Spots zum Anhören – bei getauschtem Audio steht dessen Name dabei */
/* wer es eingeplant hat: an der Serie bzw. am einzelnen Slot */
function byLine(r) {
  const src = r.kind === 'series' ? r.series : r.item;
  const info = src && (r.kind === 'series' ? (src.by ? { by: src.by } : null) : scheduledBy(src));
  if (!info) return '';
  return `<p class="cal-repeat__by"><span>Scheduled by ${escapeHtml(info.by)}</span></p>`;
}

/* der Spot in der Schedule: Titel (null = leer), Länge und Datum seiner
   Karte im SpotTool */
function audioOf(spot) {
  const title = entrySpot(spot);
  const card = title ? spotToolAudios().find(a => a.title === title) : null;
  return { title, duration: card ? card.duration : spot.duration, date: card ? card.date : '' };
}

/* der Spot als kleine Karte wie im SpotTool – oben Datum, darunter Titel und
   Player; unter der Karte „Change audio“ links, „Remove audio“ rechts;
   leer: gestrichelte Fläche mit „Choose audio“ (nur ansehen: „Empty“) */
function spotCard(r, audio) {
  if (!audio.title) return `
    <div class="cal-spot is-empty">
      ${r.readonly ? '<p class="cal-spot__empty">Empty</p>' : `<button class="cal-spot__change${audioSpot ? ' is-active' : ''}" data-act="audio" type="button">Choose audio</button>`}
    </div>`;
  return `
    <div class="cal-spot">
      <div class="cal-spot__top">
        <span class="cal-spot__date">${escapeHtml(audio.date)}</span>
      </div>
      <p class="cal-spot__title">${escapeHtml(audio.title)}</p>
      <div class="cal-audio">
        <button class="play-btn" aria-label="Play" type="button">${icon('play', 'icon--filled')}</button>
        <div class="slider"><div class="slider__track"></div><div class="slider__progress"></div><div class="slider__thumb"></div></div>
        <span class="card__time"></span>
      </div>
    </div>
    ${r.readonly ? '' : `
    <div class="cal-spot__acts">
      <button class="cal-spot__change${audioSpot ? ' is-active' : ''}" data-act="audio" type="button">Change audio</button>
      <button class="cal-spot__change" data-act="clear" type="button">Remove audio</button>
    </div>`}`;
}

/* Ausnahmen der Serie:
   jede Woche – an einem Wochentag läuft eine Uhrzeit nicht (Skip) oder zu
   einer anderen Uhrzeit („Every Sat 18:45 → Skip“), im Entwurf bearbeitbar,
   gilt mit Done; „Add“ legt eine für den gewählten Wochentag an (die späteste
   Uhrzeit, die dort noch keine hat).
   einmal – was noch kommt, mit „Only“ vorne: verschoben je eine Zeile
   („Only Tue 8 Dec 10:00 → 10:30“), entfernt je Tag eine Zeile mit den
   durchgestrichenen Uhrzeiten; ↺ nimmt sie zurück */
const shortDate = d => `${DAY_NAMES[dayIdx(d)].slice(0, 3)} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}`;
const dayShort = d => DAY_NAMES[DAYS.indexOf(d)].slice(0, 3);

/* sichtbare Regeln des Entwurfs (mit ihrem Platz in r.weekly) */
const draftRules = r => r.weekly.map((w, i) => ({ w, i }))
  .filter(({ w }) => r.days.has(w.day) && (w.slot === null || r.times.includes(w.slot)))
  .sort((a, b) => DAYS.indexOf(a.w.day) - DAYS.indexOf(b.w.day) || (a.w.slot ?? a.w.to) - (b.w.slot ?? b.w.to));
const ruleDays = r => DAYS.filter(d => r.days.has(d));

/* frei für eine Ausnahme an ihrem Tag: keine andere Uhrzeit der Serie dort, keine Quiet Hour */
function freeOn(r, w, dayI) {
  const others = r.weekly.filter(o => o !== w);
  const taken = new Set(daySlots({ slots: r.times.filter(s => s !== w.slot), weekly: others }, dayI));
  return [...Array(CAL_SLOTS).keys()].filter(s => s !== w.slot && !taken.has(s) && !weekdayBlocked(dayI, s));
}

/* Uhrzeiten je Wochentag: [[Tag, Slots], …] */
const slotsByDay = (days, slots, weekly) => days.map(d => [d, daySlots({ slots, weekly }, DAYS.indexOf(d))]);

/* je Tag statt Uhrzeiten + Ausnahmen, wenn es kein Muster gibt: ein Muster
   ist, was an mindestens zwei Tagen zur selben Uhrzeit läuft – läuft jede
   Uhrzeit nur an einem Tag (z. B. Fr 13:30, Sa 10:30), steht jeder Tag für sich */
function byDay(days, slots, weekly) {
  if (days.length < 2) return false;
  const seen = new Set();
  return slotsByDay(days, slots, weekly).every(([, list]) => list.every(s => !seen.has(s) && seen.add(s)));
}
const perDayTimes = r => r.kind === 'series' && byDay(ruleDays(r), r.times, draftWeekly(r));

/* Entwurf neu ordnen, ohne dass sich etwas ändert: Uhrzeiten der meisten
   Tage, die übrigen als wöchentliche Ausnahmen (wie scheduleOf) */
function settleDraft(r) {
  const s = scheduleOf(new Map(slotsByDay(ruleDays(r), r.times, draftWeekly(r))));
  if (!s.slots.length) return;
  r.times = s.slots;
  r.weekly = s.weekly;
}

/* ---- Bearbeitungsmodus einer Serie: ✕ und Verschieben an ihren Slots im
   Kalender ändern den Entwurf – als wöchentliche Ausnahme (gilt mit Done).
   Außerhalb davon bleibt es bei einmaligen Ausnahmen (plan.js, noteMove /
   noteRemove). Position = Wochentag + Uhrzeit, wo der Slot laut Entwurf steht. ---- */
const draftEditing = () => !!(repeat && repeat.kind === 'series' && !repeat.readonly);

/* Slot (oder Vorschau-Zelle) des Entwurfs unter dem Element: { day, slot, el, once };
   ein diese Woche einmalig verschobener Slot zählt an seinem Platz in der Serie,
   once ist dann seine einmalige Ausnahme im Entwurf */
function draftPos(target) {
  const cell = target.closest('.cal-cell.is-preview:not(.is-past)');
  const el = cell || target.closest('.cal-item.is-target:not(.is-past)');
  const it = !cell && el && weekItems(calWeekStart).find(i => i.id === +el.dataset.id);
  if (!cell && !it) return null;
  const day = cell ? +cell.dataset.day : it.day;
  const slot = cell ? +cell.dataset.slot : it.slot;
  const date = calWeekDays(calWeekStart)[day];
  const once = repeat.once.find(o => o.to && o.to.date === fmtDate(date) && o.to.slot === slot) || null;
  const x = !cell && repeat.series && excTo(repeat.series, date, slot);
  return x ? { day: dayIdx(parseDate(x.date)), slot: x.slot, el, once } : { day, slot, el, once };
}

/* Ziel beim Verschieben: eine Zelle, die im Entwurf frei ist (auch ein Slot der Serie, der dort wegfällt);
   ein einmalig verschobener Slot bleibt an seinem Tag */
function draftDrop(e) {
  const el = e.target.closest('.cal-cell:not(.is-preview):not(.is-past), .cal-item.is-removed:not(.is-past)');
  if (!el) return null;
  let to = null;
  if (el.classList.contains('cal-cell')) to = { day: +el.dataset.day, slot: +el.dataset.slot, el };
  else {
    const it = weekItems(calWeekStart).find(i => i.id === +el.dataset.id);
    to = it && it.spotId === repeat.spot.id ? { day: it.day, slot: it.slot, el } : null;
  }
  const o = calDrag && calDrag.once;
  if (to && o && !isCopy(e) && fmtDate(calWeekDays(calWeekStart)[to.day]) !== o.date) return null;
  return to;
}

/* an einem Wochentag eine Uhrzeit raus: Extra fällt weg, Verschobenes wird
   Skip, eine Uhrzeit der Serie bekommt Skip; bleibt nichts, fällt der Tag weg */
function draftRemove(r, d, p) {
  const w = r.weekly.find(o => o.day === d && o.to === p);
  if (w && w.slot === null) r.weekly.splice(r.weekly.indexOf(w), 1);
  else if (w) w.to = null;
  else if (r.times.includes(p) && !r.weekly.some(o => o.day === d && o.slot === p)) r.weekly.push({ day: d, slot: p, to: null });
  if (r.days.has(d) && !daySlots({ slots: r.times, weekly: r.weekly }, DAYS.indexOf(d)).length) {
    r.days.delete(d);
    r.weekly = r.weekly.filter(o => o.day !== d);
  }
}

/* läuft die Uhrzeit laut Entwurf an dem Wochentag? */
const draftRuns = (r, d, q) => r.days.has(d) && daySlots({ slots: r.times, weekly: r.weekly }, DAYS.indexOf(d)).includes(q);

/* an einem Wochentag eine Uhrzeit dazu: ein Skip dort fällt weg, sonst Extra;
   ist der Tag neu, läuft dort nur sie; läuft sie dort schon, bleibt alles */
function draftAdd(r, d, q) {
  if (!r.days.has(d)) {
    r.days.add(d);
    r.weekly = [...r.weekly.filter(o => o.day !== d), ...rulesFor(d, r.times, [q])];
    return;
  }
  if (draftRuns(r, d, q)) return;
  /* eine Uhrzeit der Serie, die dort ausfällt bzw. woandershin wandert, ist wieder da */
  const own = r.weekly.find(o => o.day === d && o.slot === q);
  if (own && own.to === null) r.weekly.splice(r.weekly.indexOf(own), 1);
  else if (own) own.slot = null;
  else r.weekly.push({ day: d, slot: null, to: q });
}

/* verschieben: am selben Tag zu einer anderen Uhrzeit, sonst (anderer Tag
   oder eine Uhrzeit der Serie – zurück an ihren Platz hebt die Ausnahme auf)
   dort raus und hier dazu */
function draftMove(r, d, p, d2, q) {
  if (d !== d2 || r.times.includes(q) || draftRuns(r, d, q)) { draftRemove(r, d, p); draftAdd(r, d2, q); return; }
  const w = r.weekly.find(o => o.day === d && o.to === p);
  if (w) w.to = q;
  else if (r.times.includes(p)) r.weekly.push({ day: d, slot: p, to: q });
}

/* ---- Einmalige Ausnahmen im Bearbeitungsfeld – ein Entwurf (r.once:
   [{ date, slot, to: { date, slot } | null }]) wie die wöchentlichen: die
   Vorschau zeigt ihn, Done schreibt ihn in den Plan, Cancel verwirft ihn ---- */
const onceSaved = sr => (sr.except || []).filter(excAhead);
/* Extra (slot null): nach seiner Uhrzeit – im Entwurf bleibt der Schlüssel, wenn sie sich ändert */
const onceKey = x => x.key || (x.slot === null ? `${x.date}|+${x.to ? `${x.to.date}|${x.to.slot}` : ''}` : `${x.date}|${x.slot}`);
const toSig = t => (t ? `${t.date}|${t.slot}` : '-');

/* an dem Tag soll der Slot wieder stehen: die einmalige Ausnahme, die ihn dort
   wegnimmt, fällt weg; war er nur verschoben, bleibt er dort als Extra */
function onceFill(r, date, slot) {
  const x = r.once.find(o => o.date === date && o.slot === slot);
  if (!x) return;
  r.once = r.once.filter(o => o !== x);
  if (x.to) r.once.push({ date: x.to.date, slot: null, to: { ...x.to } });
}

/* einmalig verschobener Slot (oder Extra) an demselben Tag weitergezogen: an
   seinen Platz zurück hebt die Ausnahme auf; auf einem Slot der Serie, der dort
   nur ausfällt, spielt der wieder, der gezogene fällt aus; sonst wandert sie mit */
function onceMove(r, o, slot) {
  const skip = r.once.find(x => x !== o && x.date === o.date && x.slot === slot && !x.to);
  const fills = skip && draftRuns(r, DAYS[dayIdx(parseDate(o.date))], slot);
  if (fills) r.once = r.once.filter(x => x !== skip);
  if (slot === o.slot || (fills && o.slot === null)) r.once = r.once.filter(x => x !== o);
  else o.to = fills ? null : { date: o.date, slot };
}

/* was sich gegenüber dem Plan ändert: je Slot vorher (was) und jetzt (now) –
   undefined = keine Ausnahme, null = fällt aus, sonst wohin */
function onceDiff(r) {
  if (r.kind !== 'series' || !r.series) return [];
  const saved = new Map(onceSaved(r.series).map(x => [onceKey(x), x]));
  const draft = new Map(r.once.map(x => [onceKey(x), x]));
  const out = [];
  new Set([...saved.keys(), ...draft.keys()]).forEach(k => {
    const a = saved.get(k), b = draft.get(k);
    if (a && b && toSig(a.to) === toSig(b.to)) return;
    const { date, slot } = a || b;
    out.push({ date, slot, was: a ? a.to : undefined, now: b ? b.to : undefined });
  });
  return out;
}

/* der Slot im Kalender, für den eine Ausnahme des Entwurfs steht (wie er im Plan steht) */
function onceItem(r, x) {
  const saved = onceSaved(r.series).find(o => onceKey(o) === onceKey(x));
  const d = saved && saved.to ? parseDate(saved.to.date) : parseDate(x.date);
  const slot = saved ? (saved.to ? saved.to.slot : null) : x.slot;
  return slot === null ? null : weekItems(mondayOf(d)).find(i => i.seriesId === r.series.id && i.day === dayIdx(d) && i.slot === slot) || null;
}

/* Uhrzeiten der Serie an dem Tag, die dort stehen und im Entwurf noch keine Ausnahme haben */
const onceOpen = (r, d) => seriesSlotsOn(r.series, d)
  .filter(s => s >= playedSlots(d) && !r.once.some(o => o.date === fmtDate(d) && o.slot === s));

/* einmalige Ausnahmen, die noch kommen – je eine, nach Datum und Uhrzeit;
   nur solange ihre Uhrzeit im Entwurf an dem Tag noch läuft */
function onceRows(r) {
  if (!r.series) return [];
  const sched = { slots: r.times, weekly: draftWeekly(r) };
  const at = x => (x.slot === null ? x.to.slot : x.slot);
  return r.once
    .filter(x => {
      if (x.slot === null) return !!x.to;
      const d = parseDate(x.date), di = dayIdx(d);
      return seriesOn(r.series, d, di) && r.days.has(DAYS[di]) && daySlots(sched, di).includes(x.slot);
    })
    .sort((a, b) => parseDate(a.date) - parseDate(b.date) || at(a) - at(b))
    .map(x => ({ x, d: parseDate(x.date) }));
}

/* wohin der Slot an dem Tag wandert: Uhrzeit, an einem anderen Tag mit Tag davor */
const onceTo = x => `${x.to.date === x.date ? '' : `${DAY_NAMES[dayIdx(parseDate(x.to.date))].slice(0, 3)} `}${slotTime(x.to.slot)}`;

/* Add → Only once…: an dem Tag fällt die späteste Uhrzeit aus, die noch kommt und noch keine Ausnahme hat */
function addOnce(r, date) {
  const d = parseDate(date);
  const dayI = dayIdx(d);
  if (!seriesOn(r.series, d, dayI) || !r.days.has(DAYS[dayI])) { showToast('error', `“${entryName(r.spot)}” doesn't run on ${longDate(d)}.`); return; }
  const open = onceOpen(r, d);
  if (!open.length) { showToast('error', `Nothing left to change on ${longDate(d)}.`); return; }
  r.once.push({ date, slot: open[open.length - 1], to: null });
  renderRepeat();
}

/* Done: erst zurücknehmen, was sich ändert, dann neu setzen; liefert, was nicht ging (belegt) */
function applyOnce(sr, diff) {
  let skipped = 0;
  diff.forEach(c => {
    if (c.was === undefined) return;
    if (c.slot === null) { if (c.was) removeExtra(sr.id, c.was); }
    else resetException(sr.id, c.date, c.slot);
  });
  diff.forEach(c => {
    if (c.slot === null) { if (c.now && !addExtra(sr.id, c.now)) skipped++; return; }
    if (c.now === undefined) { if (excOf(sr, parseDate(c.date), c.slot)) skipped++; return; }
    if (!setOnce(sr.id, c.date, c.slot, c.now ? c.now.slot : null)) skipped++;
  });
  return skipped;
}

/* Vorschau des Entwurfs in der angezeigten Woche: wo der Slot jetzt steht,
   fällt er weg; wo er hinkommt, kommt er dazu */
function oncePreview(r, p) {
  const items = weekItems(calWeekStart);
  const at = (day, slot) => items.find(i => i.day === day && i.slot === slot);
  const sched = { slots: r.times, weekly: draftWeekly(r) };
  /* ein Extra, das bleibt, gehört zum Entwurf wie die Slots der Serie (hell, zu ziehen) */
  r.once.forEach(o => {
    if (o.slot !== null || !o.to) return;
    const saved = onceSaved(r.series).find(x => onceKey(x) === onceKey(o));
    const d = parseDate(o.to.date);
    if (!saved || toSig(saved.to) !== toSig(o.to) || !sameDay(mondayOf(d), calWeekStart)) return;
    const it = at(dayIdx(d), o.to.slot);
    if (it && it.seriesId === r.series.id && !p.keep.includes(it.id)) p.keep.push(it.id);
  });
  onceDiff(r).forEach(c => {
    const d = parseDate(c.date);
    const di = dayIdx(d);
    const extra = c.slot === null;
    if (!sameDay(mondayOf(d), calWeekStart) || (!extra && (!r.days.has(DAYS[di]) || !daySlots(sched, di).includes(c.slot)))) return;
    const from = c.was === undefined ? (extra ? null : at(di, c.slot)) : c.was ? at(dayIdx(parseDate(c.was.date)), c.was.slot) : null;
    const own = from && from.seriesId === r.series.id ? from : null;
    const to = c.now === undefined ? (extra ? null : { day: di, slot: c.slot }) : c.now ? { day: dayIdx(parseDate(c.now.date)), slot: c.now.slot } : null;
    if (own) { p.keep = p.keep.filter(id => id !== own.id); p.remove.push(own.id); }
    if (!to) return;
    const there = at(to.day, to.slot);
    if (own && there === own) { p.remove = p.remove.filter(id => id !== own.id); p.keep.push(own.id); }
    else if (!there) p.place.push(to);
    else if (there.spotId === r.spot.id) { p.remove = p.remove.filter(id => id !== there.id); p.keep.push(there.id); }
    else p.conflict.push({ id: there.id, day: to.day, slot: to.slot });
  });
  return p;
}

function exceptionList(r, perDay) {
  const rules = perDay ? [] : draftRules(r);
  const once = onceRows(r);
  const canAdd = !r.readonly && ((!perDay && ruleDays(r).length > 0 && r.times.length > 0) || !!r.series);
  if (!rules.length && !once.length && !canAdd) return '';
  /* je Zeile dieselben Spalten: Every/Only · Tag · Uhrzeit · → · Ziel · ✕ */
  const text = t => `<span class="cal-rule__text">${t}</span>`;
  const cell = t => `<span class="cal-exc__cell">${t}</span>`;
  const x = attr => `<button class="cal-exc__reset cal-rule__x" ${attr} type="button" aria-label="Remove">${icon('x')}</button>`;
  const ruleRow = ({ w, i }) => `
        <div class="cal-exc cal-rule" data-sig="w|${w.day}|${w.slot ?? ''}|${w.to ?? ''}">
          ${text('Every')}
          ${r.readonly ? `${cell(dayShort(w.day))}${cell(w.slot === null ? 'Extra' : slotTime(w.slot))}${text(w.slot === null ? '' : '→')}${cell(w.to === null ? 'Skip' : slotTime(w.to))}<span></span>` : `
          <div class="dropdown cal-plain" data-dd="rule-day" data-rule="${i}"></div>
          <div class="dropdown cal-plain" data-dd="rule-slot" data-rule="${i}"></div>
          ${text(w.slot === null ? '' : '→')}
          <div class="dropdown cal-plain" data-dd="rule-to" data-rule="${i}"></div>
          ${x(`data-rule-x="${i}"`)}`}
        </div>`;
  /* Extra: statt der Uhrzeit der Serie „Extra“, ohne Pfeil – wie bei Every */
  const onceRow = ({ x: e, d }, i) => `
        <div class="cal-exc cal-rule cal-once" data-sig="o|${e.date}|${e.slot ?? '+'}|${e.to ? `${e.to.date}|${e.to.slot}` : ''}">
          ${text('Only')}
          ${cell(shortDate(d))}
          ${r.readonly ? `${cell(e.slot === null ? 'Extra' : slotTime(e.slot))}${text(e.slot === null ? '' : '→')}${cell(e.to ? onceTo(e) : 'Skip')}<span></span>` : `
          ${e.slot === null ? cell('Extra') : `<div class="dropdown cal-plain" data-dd="once-slot" data-once="${i}"></div>`}
          ${text(e.slot === null ? '' : '→')}
          <div class="dropdown cal-plain" data-dd="once-to" data-once="${i}"></div>
          ${x(`data-exc="${onceKey(e)}"`)}`}
        </div>`;
  return `
    <div class="cal-box cal-xbox">
      <p class="cal-box__label">Exceptions</p>
      ${rules.length || once.length ? `
      <div class="cal-excs" data-menu-float>
        ${rules.map(ruleRow).join('')}
        ${once.map(onceRow).join('')}
      </div>` : ''}
      ${canAdd ? '<div class="cal-exc cal-xbox__add"><div class="dropdown cal-plain cal-times__add" data-dd="add-rule"></div></div>' : ''}
    </div>`;
}

/* ---- Schritte im Entwurf: jede Änderung im Bearbeitungsfeld (auch Ziehen und ✕
   im Kalender) ist ein Schritt – ⌘Z nimmt ihn zurück, ⇧⌘Z stellt ihn wieder her.
   Ob sich der Entwurf geändert hat, zeigt sich beim Zeichnen des Felds. ---- */
const DRAFT_KEYS = ['days', 'end', 'times', 'weekly', 'once', 'override', 'allStores', 'mode', 'perDay', 'every', 'until', 'wasPerDay'];
const draftState = r => JSON.stringify(Object.fromEntries(DRAFT_KEYS.filter(k => r[k] !== undefined)
  .map(k => [k, r[k] instanceof Set ? [...r[k]] : r[k]])));

/* nach dem Zeichnen: ein neuer Stand ist ein Schritt. Was dabei in der Liste
   der Ausnahmen dazukam (oder sich änderte), ist die neueste – ganz leicht
   hervorgehoben, bis eine neuere kommt */
function draftStep(r) {
  const now = draftState(r);
  const rows = [...calTraySettings.querySelectorAll('.cal-exc[data-sig]')].map(el => el.dataset.sig);
  if (!r.hist) Object.assign(r, { hist: [], redo: [], fresh: [] });
  else if (!r.restoring && now !== r.cur) {
    r.hist.push({ state: r.cur, fresh: r.fresh });
    if (r.hist.length > 100) r.hist.shift();
    r.redo = [];
    const added = rows.filter(s => !r.rows.includes(s));
    r.fresh = added.length ? added : r.fresh.filter(s => rows.includes(s));
  }
  r.cur = now;
  r.rows = rows;
  calTraySettings.querySelectorAll('.cal-exc[data-sig]').forEach(el => el.classList.toggle('is-new', r.fresh.includes(el.dataset.sig)));
}

/* ⌘Z (bzw. ⇧⌘Z mit redo) im Feld – false, wenn es nichts zurückzunehmen bzw. wiederherzustellen gibt */
function draftUndo(r, redo = false) {
  const from = redo ? r.redo : r.hist;
  if (!from || !from.length) return false;
  (redo ? r.hist : r.redo).push({ state: r.cur, fresh: r.fresh });
  const { state, fresh } = from.pop();
  const v = JSON.parse(state);
  DRAFT_KEYS.forEach(k => { if (k in v) r[k] = k === 'days' ? new Set(v[k]) : v[k]; else delete r[k]; });
  r.fresh = fresh;
  r.restoring = true;
  try { renderRepeat(); } finally { r.restoring = false; }
  return true;
}

function renderRepeat() {
  const r = repeat;
  sheetWatch();
  calTraySettings.toggleAttribute('data-menu-float', sheetMode.matches);     /* im Blatt öffnen Menüs dorthin, wo Platz ist */
  const series = r.kind === 'series';
  const weekly = isWeekly(r);
  const repeating = r.perDay === 'repeat';
  /* Uhrzeiten je Tag, wenn die Tage kein gemeinsames Muster haben – beim
     Wechsel zurück sind die Uhrzeiten die der meisten Tage */
  const perDay = series && perDayTimes(r);
  if (series && (perDay || r.wasPerDay)) settleDraft(r);
  r.wasPerDay = perDay;
  const audio = audioOf(r.spot);
  const conflicts = previewCells().conflict.length;
  stopPanelAudio();

  /* Days, Runs until und Times in einem Kasten – je eine Zeile */
  const row = (label, body) => `<div class="cal-box__row"><p class="cal-box__label">${label}</p>${body}</div>`;
  const endField = row('Runs until', `
      <div class="field field--date">
        <button class="field__btn" data-act="end" type="button"><span class="${r.end === '' ? 'is-placeholder' : ''}">${r.end === null ? 'No end' : (r.end || 'Select end date')}</span></button>
        ${r.readonly ? '' : `<button class="field__aux" data-act="end-aux" type="button" aria-label="${r.end === null ? 'Choose an end date' : 'Set to no end'}">${icon(r.end === null ? 'x' : 'infinity')}</button>`}
      </div>`);
  /* nur ansehen (Viewer): die Tage als Text, nicht als Knöpfe */
  const dayChips = r.readonly ? `<p class="cal-box__text">${daysLabel(ruleDays(r))}</p>` : `
      <div class="cal-chips cal-chips--days">
        ${DAYS.slice(0, CAL_DAYS).map(d => `<button class="cal-chip cal-chip--day${r.days.has(d) ? ' is-active' : ''}" data-day="${d}" type="button">${d}</button>`).join('')}
      </div>`;
  const tchip = (dd, s, x, canX) => `
            <div class="cal-tchip">
              <div class="dropdown cal-plain" ${dd}></div>
              ${canX && !r.readonly ? `<button class="cal-tchip__x" ${x} type="button" aria-label="Remove ${slotTime(s)}">${icon('x')}</button>` : ''}
            </div>`;
  const timesRow = !series ? '' : perDay ? row('Times', `
        <div class="cal-perday">
          ${slotsByDay(ruleDays(r), r.times, draftWeekly(r)).map(([d, list]) => `
          <div class="cal-perday__row">
            <span class="cal-perday__day">${dayShort(d)}</span>
            <div class="cal-times">
              ${list.map(s => `<div class="dropdown cal-plain" data-dd="pd-time" data-pd="${d}" data-slot="${s}" data-more="${list.length > 1}"></div>`).join('')}
              ${r.readonly ? '' : `<div class="dropdown cal-plain cal-perday__add" data-dd="pd-add" data-pd="${d}"></div>`}
            </div>
          </div>`).join('')}
        </div>`) : row('Times', `
        <div class="cal-times">
          ${r.times.map(s => tchip(`data-dd="time" data-slot="${s}"`, s, `data-time-x="${s}"`, r.times.length > 1)).join('')}
          ${r.readonly ? '' : '<div class="dropdown cal-plain cal-times__add" data-dd="add-time"></div>'}
        </div>`);
  const check = (key, on, label) => `<button class="cal-check${on ? ' is-on' : ''}" data-check="${key}" type="button" aria-pressed="${on}"><span class="cal-check__box">${icon('check')}</span>${label}</button>`;

  /* Kopf: Name der Schedule – anklicken und tippen benennt sie um */
  calTraySettings.innerHTML = `
    <div class="cal-repeat__head">
      ${r.readonly ? `<p class="cal-repeat__title">${escapeHtml(entryName(r.spot))}</p>`
        : `<input class="cal-repeat__name" type="text" value="${escapeHtml(entryName(r.spot))}" aria-label="Schedule name" spellcheck="false" autocomplete="off">`}
      <button class="cal-repeat__close" data-act="close" aria-label="Close settings" type="button">${icon('x')}</button>
    </div>
    ${byLine(r)}
    ${tappedRow(r)}

    ${spotCard(r, audio)}

    <div class="cal-repeat__body"${r.readonly ? ' inert' : ''}>
    <div class="cal-box">
      ${series ? `${row('Days', dayChips)}${endField}` : `
        ${row('Days', r.readonly && !weekly ? `<p class="cal-box__text">${shortDate(r.date)}</p>` : `${r.readonly ? '' : check('weekly', weekly, 'Weekly')}${weekly ? dayChips : ''}`)}
        ${weekly && !joinsSeries(r) ? endField : ''}`}
      ${series ? timesRow : row('Times per day', `
        ${check('repeat', repeating, 'Repeat')}
        ${repeating ? `
          <div class="cal-repeat__fields">
            <span class="cal-rule__text">Every</span><div class="dropdown cal-plain" data-dd="every"></div>
            <span class="cal-rule__text">until</span><div class="dropdown cal-plain" data-dd="until"></div>
          </div>` : ''}`)}
    </div>
    ${series ? exceptionList(r, perDay) : ''}

    ${!r.readonly && (conflicts || r.override) ? `<div class="cal-repeat__replace">${check('override', r.override, 'Replace taken slots')}</div>` : ''}

    ${isMaster() && isNewSeries(r) ? `<div class="cal-repeat__head-office">${check('allstores', r.allStores, 'All stores')}</div>` : ''}
    </div>

    <div class="cal-repeat__foot">
      ${r.readonly ? `<button class="ghost-btn ghost-btn--sm" data-act="close" type="button">Close</button>` : `
      <button class="ghost-btn ghost-btn--sm" data-act="cancel" type="button">Cancel</button>
      <button class="ghost-btn ghost-btn--sm ghost-btn--invert" data-act="done" type="button"${repeatValid(r) ? '' : ' disabled'}>Done</button>`}
    </div>`;

  if (audio.title) createPlayer({
    playBtn: calTraySettings.querySelector('.cal-audio .play-btn'),
    slider: calTraySettings.querySelector('.cal-audio .slider'),
    timeEl: calTraySettings.querySelector('.cal-audio .card__time'),
    duration: audio.duration,
    resetOnStop: true,
  });

  if (series) {
    /* Klick auf eine Uhrzeit: auf eine andere ändern */
    const free = keep => [...Array(CAL_SLOTS).keys()].filter(s => s === keep || !r.times.includes(s)).map(s => ({ value: slotTime(s), label: slotTime(s) }));
    calTraySettings.querySelectorAll('[data-dd="time"]').forEach(dd => {
      const cur = +dd.dataset.slot;
      buildDropdown(dd, {
        options: free(cur),
        value: slotTime(cur),
        tall: true,
        onChange: v => {
          r.times = r.times.map(s => (s === cur ? slotIndex(v) : s)).sort((a, b) => a - b);
          r.weekly.forEach(w => { if (w.slot === cur) w.slot = slotIndex(v); });   /* Ausnahmen gehen mit */
          renderRepeat();
        },
      });
    });
    const addTime = calTraySettings.querySelector('[data-dd="add-time"]');
    if (addTime) buildDropdown(addTime, {
      options: [...Array(CAL_SLOTS).keys()].filter(s => !r.times.includes(s)).map(s => ({ value: slotTime(s), label: slotTime(s) })),
      placeholder: 'Add',
      tall: true,
      onChange: v => { r.times = [...r.times, slotIndex(v)].sort((a, b) => a - b); renderRepeat(); },
    });

    /* je Tag: Uhrzeit ändern oder raus (Remove, solange der Tag noch eine
       hat), dazu – frei an dem Tag, keine Quiet Hour */
    const openOn = (d, keep) => {
      const dayI = DAYS.indexOf(d);
      const taken = daySlots({ slots: r.times, weekly: draftWeekly(r) }, dayI);
      return [...Array(CAL_SLOTS).keys()].filter(s => s === keep || (!taken.includes(s) && !weekdayBlocked(dayI, s)))
        .map(s => ({ value: slotTime(s), label: slotTime(s) }));
    };
    calTraySettings.querySelectorAll('[data-dd="pd-time"]').forEach(dd => {
      const d = dd.dataset.pd;
      const cur = +dd.dataset.slot;
      buildDropdown(dd, {
        options: [...(dd.dataset.more === 'true' ? [{ value: 'remove', label: 'Remove' }] : []), ...openOn(d, cur)],
        value: slotTime(cur),
        tall: true,
        onChange: v => {
          if (v === 'remove') draftRemove(r, d, cur);
          else draftMove(r, d, cur, d, slotIndex(v));
          renderRepeat();
        },
      });
    });
    calTraySettings.querySelectorAll('[data-dd="pd-add"]').forEach(dd => {
      const d = dd.dataset.pd;
      buildDropdown(dd, {
        options: openOn(d, null),
        placeholder: '+',
        tall: true,
        onChange: v => { draftAdd(r, d, slotIndex(v)); renderRepeat(); },
      });
    });

    /* wöchentliche Ausnahmen: Tag, Uhrzeit der Serie, Skip oder eine andere Uhrzeit am selben Tag */
    const dayOpt = d => ({ value: d, label: dayShort(d) });
    const timeOpt = s => ({ value: slotTime(s), label: slotTime(s) });
    calTraySettings.querySelectorAll('[data-dd^="rule-"]').forEach(dd => {
      const w = r.weekly[+dd.dataset.rule];
      const dayI = DAYS.indexOf(w.day);
      const others = r.weekly.filter(o => o !== w);
      if (dd.dataset.dd === 'rule-day') {
        buildDropdown(dd, {
          options: DAYS.filter(d => r.days.has(d) && !others.some(o => o.day === d && o.slot === w.slot)).map(dayOpt),
          value: w.day,
          onChange: v => { w.day = v; renderRepeat(); },
        });
      } else if (dd.dataset.dd === 'rule-slot') {
        /* eine Uhrzeit der Serie – oder Extra: an dem Tag zusätzlich */
        buildDropdown(dd, {
          options: [{ value: 'extra', label: 'Extra' }, ...r.times.filter(s => !others.some(o => o.day === w.day && o.slot === s)).map(timeOpt)],
          value: w.slot === null ? 'extra' : slotTime(w.slot),
          tall: true,
          onChange: v => {
            if (v === 'extra') {
              w.slot = null;
              if (w.to === null) w.to = freeOn(r, w, dayI)[0] ?? null;
            } else {
              w.slot = slotIndex(v);
              if (w.to === w.slot) w.to = null;
            }
            renderRepeat();
          },
        });
      } else {
        buildDropdown(dd, {
          options: [...(w.slot === null ? [] : [{ value: 'skip', label: 'Skip' }]), ...freeOn(r, w, dayI).map(timeOpt)],
          value: w.to === null ? 'skip' : slotTime(w.to),
          tall: true,
          onChange: v => { w.to = v === 'skip' ? null : slotIndex(v); renderRepeat(); },
        });
      }
    });
    /* einmalig (Entwurf): welche Uhrzeit an dem Tag – eine der Serie ohne
       andere Ausnahme – und wohin: Skip oder eine freie Uhrzeit am selben Tag */
    const once = onceRows(r);
    calTraySettings.querySelectorAll('[data-dd^="once-"]').forEach(dd => {
      const { x, d } = once[+dd.dataset.once];
      const dayI = dayIdx(d);
      const played = playedSlots(d);
      if (dd.dataset.dd === 'once-slot') {
        buildDropdown(dd, {
          options: [x.slot, ...onceOpen(r, d)].sort((a, b) => a - b).map(timeOpt),
          value: slotTime(x.slot),
          tall: true,
          onChange: v => {
            x.slot = slotIndex(v);
            if (x.to && x.to.date === x.date && x.to.slot === x.slot) x.to = null;
            renderRepeat();
          },
        });
        return;
      }
      const cur = onceItem(r, x);
      const monday = mondayOf(d);
      const taken = new Set(r.once.filter(o => o !== x && o.to && o.to.date === x.date).map(o => o.to.slot));
      buildDropdown(dd, {
        options: [...(x.slot === null ? [] : [{ value: 'skip', label: 'Skip' }]),
                  ...[...Array(CAL_SLOTS).keys()].filter(t => t !== x.slot && t >= played && !taken.has(t) && cellFree(monday, dayI, t, cur ? cur.id : null)).map(timeOpt)],
        value: !x.to ? 'skip' : x.to.date === x.date ? slotTime(x.to.slot) : onceTo(x),
        tall: true,
        onChange: v => {
          x.to = v === 'skip' ? null : { date: x.date, slot: slotIndex(v) };
          renderRepeat();
        },
      });
    });

    const addRule = calTraySettings.querySelector('[data-dd="add-rule"]');
    if (addRule) buildDropdown(addRule, {
      options: [...(perDay ? [] : ruleDays(r).map(d => ({ value: d, label: `Every ${DAY_NAMES[DAYS.indexOf(d)]}` }))),
                ...(r.series ? [{ value: 'once', label: 'Only once…' }] : [])],
      placeholder: 'Add',
      onChange: d => {
        /* einmalig: Tag im Kalender wählen */
        if (d === 'once') {
          renderRepeat();
          openDatepicker(calTraySettings.querySelector('.cal-xbox__add'), { value: null, min: dayStart(new Date()), onSelect: date => addOnce(r, date) });
          return;
        }
        /* die späteste Uhrzeit ohne Ausnahme fällt aus – haben alle eine, eine Uhrzeit extra */
        const slot = [...r.times].reverse().find(t => !r.weekly.some(w => w.day === d && w.slot === t));
        const w = { day: d, slot: slot ?? null, to: null };
        if (w.slot === null) w.to = freeOn(r, w, DAYS.indexOf(d))[0] ?? null;
        if (w.slot !== null || w.to !== null) r.weekly.push(w);
        renderRepeat();
      },
    });
  } else if (repeating) {
    buildDropdown(calTraySettings.querySelector('[data-dd="every"]'), {
      options: EVERY.map(m => ({ value: String(m), label: `${m} min` })),
      value: String(r.every),
      onChange: v => { r.every = +v; renderRepeat(); },
    });
    const untilOptions = [];
    for (let s = r.item.slot + 1; s < CAL_SLOTS; s++) untilOptions.push({ value: slotTime(s), label: slotTime(s) });
    if (!untilOptions.some(o => o.value === r.until) && untilOptions.length) r.until = untilOptions[untilOptions.length - 1].value;
    buildDropdown(calTraySettings.querySelector('[data-dd="until"]'), {
      options: untilOptions,
      value: r.until,
      tall: true,
      onChange: v => { r.until = v; renderRepeat(); },
    });
  }
  draftStep(r);
  paintPreview();
  if (sheetUp) sheetRoom();
}

/* Vorschau in der angezeigten Woche (auch beim Wochenwechsel):
   keep     – Slots, die bleiben bzw. neu sind (hell)
   place    – freie Zellen, in die der Spot neu kommt (hell angedeutet)
   remove   – Slots, die mit der Änderung wegfallen: Zelle steht leer
   conflict – belegt von einem anderen Spot: rot umrandet, mit „Replace
              taken slots“ steht dort stattdessen der neue Spot
   Gespieltes bleibt außen vor – es bleibt, wie es gespielt hat. Serien
   rechnen genau wie beim Übernehmen (seriesPlan, plan.js): verschobene
   Slots (Ausnahmen) bleiben, wo sie sind. */
function previewCells() {
  const r = repeat;
  const out = { keep: [], place: [], remove: [], conflict: [] };
  const own = sameDay(calWeekStart, r.week);
  const items = weekItems(calWeekStart);
  const dates = calWeekDays(calWeekStart);
  const ahead = it => it.slot >= playedSlots(dates[it.day]);
  const old = r.kind === 'series' ? r.series : null;
  if (!repeatValid(r)) {
    if (r.kind !== 'series' && own) out.keep.push(r.item.id);
    /* ohne Tage fällt die ganze Serie weg, sonst (z. B. Enddatum fehlt) bleibt sie */
    if (old) items.forEach(it => { if (it.seriesId === old.id && ahead(it)) (r.days.size ? out.keep : out.remove).push(it.id); });
    return out;
  }
  const slots = repeatSlots(r);
  if (!isWeekly(r)) {
    /* nur dieser Tag: weitere Uhrzeiten (Repeat) – in der Stillen Stunde spielt nichts */
    if (!own) return out;
    out.keep.push(r.item.id);
    const date = dates[r.item.day];
    slots.forEach(slot => {
      if (slot === r.item.slot || slot < playedSlots(date) || cellBlocked(date, slot)) return;
      const at = items.find(i => i.day === r.item.day && i.slot === slot);
      if (!at) out.place.push({ day: r.item.day, slot });
      else if (at.spotId === r.spot.id) out.keep.push(at.id);
      else out.conflict.push(at.id);
    });
    return out;
  }
  const end = endOf(r);
  const join = joinsSeries(r);
  const p = join
    ? seriesPlan(calWeekStart, join, { ...joinedSchedule(join, { days: [...r.days], slots }), start: join.start, end: join.end }, r.spot.id)
    : seriesPlan(calWeekStart, old, { days: [...r.days], slots, start: repeatStart(r), end: end ? dayStart(end) : null, weekly: draftWeekly(r) }, r.spot.id);
  if (old) oncePreview(r, p);
  /* aus einem einzelnen Slot wird eine Serie: läuft sie nicht über seinen Platz, fällt er weg */
  if (r.kind !== 'series' && own && !p.keep.includes(r.item.id)) p.remove.push(r.item.id);
  return { keep: p.keep, remove: p.remove, place: p.place, conflict: p.conflict.map(c => c.id) };
}

function clearPreview() {
  calGrid.querySelectorAll('.cal-cell.is-preview').forEach(cell => {
    cell.classList.remove('is-preview', 'is-empty');
    cell.removeAttribute('style');
    cell.removeAttribute('draggable');
    cell.querySelector('.cal-item__label')?.remove();
    cell.querySelector('.cal-item__x')?.remove();
  });
  calGrid.querySelectorAll('.cal-item.is-target, .cal-item.is-removed').forEach(el => el.classList.remove('is-target', 'is-removed'));
  calGrid.querySelectorAll('.cal-item.is-conflict').forEach(el => {
    if (el.classList.contains('is-replace')) {
      el.setAttribute('style', el.dataset.origStyle);
      const label = el.querySelector('.cal-item__label');
      label.textContent = label.dataset.orig;
    }
    el.classList.remove('is-conflict', 'is-replace');
  });
}

function paintPreview() {
  clearPreview();
  const r = repeat;
  calendarView.classList.toggle('is-draft', draftEditing());
  const p = previewCells();
  p.keep.forEach(id => calGrid.querySelector(`.cal-item[data-id="${id}"]`)?.classList.add('is-target'));
  p.remove.forEach(id => calGrid.querySelector(`.cal-item[data-id="${id}"]`)?.classList.add('is-removed'));
  const empty = !entrySpot(r.spot);
  p.place.forEach(({ day, slot }) => {
    const cell = calGrid.querySelector(`.cal-cell[data-day="${day}"][data-slot="${slot}"]`);
    if (!cell) return;
    cell.classList.add('is-preview');
    cell.classList.toggle('is-empty', empty);
    cell.setAttribute('style', catStyle(r.spot.category));
    cell.insertAdjacentHTML('beforeend', `<span class="cal-item__label">${escapeHtml(entryName(r.spot))}</span>`);
    if (draftEditing() && !cell.classList.contains('is-past')) {
      cell.draggable = true;
      cell.insertAdjacentHTML('beforeend', `<button class="cal-item__x" aria-label="Remove slot" type="button">${icon('x')}</button>`);
    }
  });
  p.conflict.forEach(id => {
    const el = calGrid.querySelector(`.cal-item[data-id="${id}"]`);
    if (!el) return;
    el.classList.add('is-conflict');
    const it = weekItems(calWeekStart).find(i => i.id === id);
    if (!r.override || !it || !canEditItem(it)) return;
    el.classList.add('is-replace');
    el.dataset.origStyle = el.getAttribute('style') || '';
    el.setAttribute('style', catStyle(r.spot.category));
    const label = el.querySelector('.cal-item__label');
    label.dataset.orig = label.textContent;
    label.textContent = entryName(r.spot);
  });
}

calTraySettings.addEventListener('click', e => {
  const r = repeat;
  if (!r) return;
  const check = e.target.closest('[data-check]');
  const day = e.target.closest('[data-day]');
  const time = e.target.closest('[data-time-x]');
  const act = e.target.closest('[data-act]');
  const exc = e.target.closest('[data-exc]');
  const ruleX = e.target.closest('[data-rule-x]');
  if (ruleX) {
    r.weekly.splice(+ruleX.dataset.ruleX, 1);
    renderRepeat();
    return;
  }
  if (exc) {
    /* einmalige Ausnahme raus (Entwurf): der Slot kommt mit Done wieder an seinen Platz */
    r.once = r.once.filter(o => onceKey(o) !== exc.dataset.exc);
    renderRepeat();
    return;
  }
  /* ohne Häkchen gilt „dieser Tag“ bzw. „einmal“ */
  if (check && check.dataset.check === 'weekly') r.mode = r.mode === 'weekly' ? 'day' : 'weekly';
  else if (check && check.dataset.check === 'repeat') r.perDay = r.perDay === 'repeat' ? 'once' : 'repeat';
  else if (check && check.dataset.check === 'override') r.override = !r.override;
  else if (check && check.dataset.check === 'allstores') r.allStores = !r.allStores;
  else if (day) r.days.has(day.dataset.day) ? r.days.delete(day.dataset.day) : r.days.add(day.dataset.day);
  else if (time) r.times = r.times.filter(s => s !== +time.dataset.timeX);
  else if (act && act.dataset.act === 'end') {
    e.stopPropagation();
    const today = dayStart(new Date());
    openDatepicker(act.closest('.field--date'), {
      value: r.end || fmtDate(r.kind === 'series' ? today : r.date),
      min: r.kind === 'series' ? today : dayStart(r.date),
      allowInfinite: true,
      onSelect: d => { r.end = d; renderRepeat(); },
      onInfinite: () => { r.end = null; renderRepeat(); },
    });
    return;
  }
  /* ✕ nimmt „infinite“ weg (Feld wird leer), ∞ setzt es wieder */
  else if (act && act.dataset.act === 'end-aux') r.end = r.end === null ? '' : null;
  else if (act && act.dataset.act === 'close') { closeRepeat(); return; }
  else if (act && act.dataset.act === 'move') { startMove(r.tapped); return; }
  else if (act && act.dataset.act === 'remove') { e.stopPropagation(); openSlotMenu(slotItem(r.tapped), act, e.detail === 0); return; }
  else if (act && act.dataset.act === 'audio') { if (!audioSpot) openAudioPicker(r.spot); return; }
  else if (act && act.dataset.act === 'clear') {
    /* Spot raus – die Schedule bleibt mit allen Slots leer stehen */
    changeAudio({ title: null });
    return;
  }
  else if (act && act.dataset.act === 'cancel') {
    const dropped = r.kind === 'drop';
    closeRepeat();
    /* getauschtes oder entferntes Audio kommt zurück */
    revertSpotAudio(r.spot.id, r.audioSteps);
    /* abgelegt und gleich zur Serie zusammengeschlossen: beides zurück */
    if (r.dropped) {
      if (undoStack.length === r.steps) { discardPlanStep(); renderCalendar(); }
      return;
    }
    if (dropped) {
      /* Ablegen rückgängig: der Slot verschwindet, ohne Spur im Verlauf –
         kam seither etwas dazu (umbenannt), nur der Slot */
      if (undoStack.length === r.steps) discardPlanStep();
      else {
        /* … und auch aus dem Verlauf: Schritt des Ablegens raus, in den
           späteren Ständen fehlt der Slot */
        const key = fmtDate(r.week);
        undoStack.splice(r.steps - 1, 1);
        undoStack.slice(r.steps - 1).forEach(snap => {
          const w = snap.weeks.find(([k]) => k === key);
          if (w) w[1] = w[1].filter(i => i.id !== r.item.id);
        });
        removeItem(r.week, r.item.id);
      }
      renderCalendar();
    }
    return;
  } else if (act && act.dataset.act === 'done') {
    applyRepeat();
    return;
  } else return;
  renderRepeat();
});

/* Name: übernommen beim Verlassen des Felds bzw. mit Enter, Esc stellt ihn
   wieder her; leer = der ursprüngliche Name */
calTraySettings.addEventListener('change', e => {
  const input = e.target.closest('.cal-repeat__name');
  if (!input || !repeat) return;
  const s = repeat.spot;
  const v = input.value.trim();
  if (v === entryName(s) || (!v && !s.name)) { input.value = entryName(s); return; }
  recordUndo();
  renameEntry(s.id, v);
  input.value = entryName(s);
  calGrid.querySelectorAll(`.cal-item[data-spot="${s.id}"]:not(.is-past) .cal-item__label`).forEach(l => { l.textContent = entryName(s); });
  paintPreview();
});
calTraySettings.addEventListener('keydown', e => {
  const input = e.target.closest('.cal-repeat__name');
  if (!input) return;
  if (e.key === 'Enter') input.blur();
  if (e.key === 'Escape') {
    e.stopPropagation();
    input.value = entryName(repeat.spot);
    input.blur();
  }
});

/* „Done“: übernehmen – ohne Toast, bestätigt wird erst beim Speichern */
function applyRepeat() {
  const r = repeat;
  const slots = repeatSlots(r);
  const end = endOf(r);
  const days = DAYS.filter(d => r.days.has(d));
  if (r.kind === 'series') {
    /* nichts geändert: nur zu */
    const s = r.series;
    const weekly = draftWeekly(r);
    /* gleich, wenn jeder Tag gleich läuft – auch anders aufgeschrieben (Uhrzeiten + Ausnahmen) */
    const same = s && days.join() === s.days.join() && +(end ? dayStart(end) : 0) === +(s.end || 0)
        && days.every(d => daySlots({ slots, weekly }, DAYS.indexOf(d)).join() === daySlots(s, DAYS.indexOf(d)).join());
    const once = onceDiff(r);
    if (same && !once.length) {
      closeRepeat();
      return;
    }
    recordUndo();
    /* nur einmalige Ausnahmen geändert */
    if (same) {
      applyOnce(s, once);
      closeRepeat();
      renderCalendar();
      return;
    }
    const def = { days, slots: [...slots], start: r.start, end, override: r.override, weekly };
    if (r.series) updateSeries(r.series.id, def);
    else addSeries({ ...def, spotId: r.spot.id });
    if (once.length) applyOnce(s, once);
    if (!r.series && isMaster() && r.allStores) addSeriesToAllStores(r.spot, def);
    closeRepeat();
    renderCalendar();
    return;
  }
  if (r.mode === 'day') {
    if (slots.length === 1) { closeRepeat(); return; }
    recordUndo();
    slots.slice(1).forEach(slot => {
      if (cellBlocked(r.date, slot)) return;      /* Stille Stunde: dort spielt nichts, die Wiederholung läuft durch */
      placeSpot(r.week, r.spot.id, r.item.day, slot, r.override);
    });
    mergeSingles(r.week, r.spot.id);
  } else {
    recordUndo();
    /* der Slot geht in der Serie auf – hat der Spot schon eine, in dieser */
    const join = joinsSeries(r);
    removeItem(r.week, r.item.id);
    const def = { days, slots, start: repeatStart(r), end: join ? null : end, override: r.override };
    addSeries({ ...def, spotId: r.spot.id });
    if (!join && isMaster() && r.allStores) addSeriesToAllStores(r.spot, def);
    /* lief die Serie dort schon (z. B. nur diese Woche ausgenommen), bleibt der Slot einzeln stehen */
    const own = runningSeries(r.spot.id, repeatStart(r));
    if (own && daySlots(own, r.item.day).includes(r.item.slot) && cellFree(r.week, r.item.day, r.item.slot)) placeSpot(r.week, r.spot.id, r.item.day, r.item.slot);
  }
  closeRepeat();
  renderCalendar();
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  if (!repeat && sheetMode.matches && !calendarView.hidden) { clearTap(); setSheet(false); }
  closeRepeat();
});

/* ---------------------------------------------------------------
   ⌘Z / Ctrl+Z: letzte Änderung im Calendar rückgängig, mit ⇧ wiederherstellen
   (in Eingabefeldern bleibt es beim normalen Text-Rückgängig). Bei offenem
   Bearbeitungsfeld zuerst die Schritte im Entwurf; steht der Entwurf wieder
   wie beim Öffnen, schließt ⌘Z das Feld und nimmt die letzte Änderung im
   Calendar zurück. ⇧⌘Z ohne Schritt zum Wiederherstellen lässt einen
   geänderten Entwurf offen.
   --------------------------------------------------------------- */
document.addEventListener('keydown', e => {
  if (calendarView.hidden || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'z') return;
  if (e.target instanceof Element && e.target.closest('input, textarea, [contenteditable]')) return;
  e.preventDefault();
  if (repeat && !repeat.readonly) {
    if (draftUndo(repeat, e.shiftKey)) return;
    if (repeat.hist && repeat.hist.length) return;
  }
  closeRepeat();
  if (e.shiftKey ? redoPlan() : undoPlan()) renderCalendar();
});

/* neue oder gelöschte Spots aus dem SpotTool sofort in der Palette */
onPlanChange(kind => {
  if (calendarView.hidden) return;
  if (kind === 'spots') renderTray();
  if (kind === 'week' && !calDrag) renderCalendar();
});

/* ---------------------------------------------------------------
   Ungespeichert: rechts an der Leiste unten klappt „Unsaved changes“ mit
   Discard und Save an (⌘S speichert auch); Punkt am Menüpunkt Calendar,
   solange irgendein Store ungespeicherte Änderungen hat
   --------------------------------------------------------------- */
function syncSaveState() {
  const dirty = anyUnsaved();
  const n = unsavedList().length;
  calUnsaved.querySelector('.cal-unsaved__text').textContent =
    n > 1 || (n === 1 && !planDirty()) ? `Unsaved changes in ${n} store${n === 1 ? '' : 's'}` : 'Unsaved changes';
  calUnsaved.classList.toggle('is-open', dirty);
  calUnsaved.setAttribute('aria-hidden', String(!dirty));
  calUnsaved.querySelectorAll('button').forEach(b => { b.tabIndex = dirty ? 0 : -1; });
  setDraftDot('calendar', anyUnsaved());
  calStore.querySelectorAll('.dropdown__option').forEach(o => o.classList.toggle('is-unsaved', storeUnsaved(o.dataset.value)));
}

/* Master Editor: Save und Discard gelten für alle Stores mit Änderungen */
const storesNote = n => (n > 1 ? ` in ${n} stores` : '');

function savePlanNow() {
  if (!anyUnsaved()) return;
  closeRepeat();
  const n = commitAll();
  showToast('success', `Changes${storesNote(n)} saved.`);
  startSync();
}

/* Player-Status in der Leiste: Gespeichertes geht an die Player im Store –
   solange „Synchronizing…“, danach „Synchronized“ (im Dummy nach 2,4 s). Die
   Breite gleitet vom alten zum neuen Text, danach ist sie wieder automatisch */
const calSync = document.getElementById('cal-sync');
const calSyncText = calSync.querySelector('.cal-sync__text');
let syncTimer = null;
function showSyncing(on) {
  const from = calSyncText.offsetWidth;
  calSyncText.style.width = '';
  calSync.classList.toggle('is-syncing', on);
  const to = calSyncText.offsetWidth;
  clearTimeout(calSyncText.settle);
  if (!from || Math.abs(from - to) < 1) return;
  calSyncText.style.width = `${from}px`;
  void calSyncText.offsetWidth;
  calSyncText.style.width = `${to}px`;
  calSyncText.settle = setTimeout(() => { calSyncText.style.width = ''; }, 420);
}
function startSync() {
  clearTimeout(syncTimer);
  showSyncing(true);
  syncTimer = setTimeout(() => showSyncing(false), 2400);
}

document.getElementById('cal-save').addEventListener('click', savePlanNow);
/* Discard: ohne Toast – den offenen Store holt ⌘Z zurück (discardPlan merkt ihn sich) */
document.getElementById('cal-discard').addEventListener('click', () => {
  if (!anyUnsaved()) return;
  closeRepeat();
  discardAll();
  renderCalendar();
});
document.addEventListener('keydown', e => {
  if (calendarView.hidden || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 's') return;
  e.preventDefault();
  savePlanNow();
});

/* ---- Store-Auswahl (Master Viewer, Master Editor) – in der Leiste unten ---- */
function renderStorePicker() {
  calStore.hidden = !seesAllStores();
  /* ohne Auswahl steht der Store als Text in der Leiste */
  calStoreName.hidden = !calStore.hidden;
  calStoreName.textContent = currentStore.name;
  if (calStore.hidden) { calStore.innerHTML = ''; return; }
  buildDropdown(calStore, {
    options: accessibleStores().map(st => ({ value: st.id, label: st.name })),
    value: currentStore.id,
    tall: true,
    onChange: id => { closeRepeat(); switchStore(id); },
  });
}

onPlanChange(kind => {
  if (kind === 'access') {
    /* andere Rolle: andere Rechte – neu zeichnen */
    closeRepeat();
    if (!calendarView.hidden) renderCalendar();
  }
  if (kind === 'access' || kind === 'store') renderStorePicker();
  syncSaveState();
});
renderStorePicker();
syncSaveState();

/* ---- Wochennavigation ---- */
const calPrev = document.getElementById('cal-prev');
const calNext = document.getElementById('cal-next');
calPrev.addEventListener('click', () => { calWeekStart.setDate(calWeekStart.getDate() - 7); renderCalendar(); });
calNext.addEventListener('click', () => { calWeekStart.setDate(calWeekStart.getDate() + 7); renderCalendar(); });
document.getElementById('cal-today').addEventListener('click', () => { calWeekStart = calWeekOf(new Date()); calDay = calTodayIdx(); renderCalendar(); scrollToNow(); });

/* Handy: anderen Tag zeigen – die Seite bleibt auf derselben Uhrzeit stehen */
calDays.addEventListener('click', e => {
  const btn = e.target.closest('.cal-days__btn');
  if (!btn || +btn.dataset.day === calDay) return;
  calDay = +btn.dataset.day;
  renderCalendar();
});

/* ---- Closed days: an welchen Tagen der Store zu ist (plan.js, setClosedDay).
   Oben der Titel, darunter eine Monatsansicht wie der Datepicker – ein Klick
   schließt einen Tag bzw. öffnet ihn wieder; daneben die nächsten
   geschlossenen Tage, mit ✕ wieder offen. Gilt wie jede Änderung erst mit
   „Save“. Sonntag ist immer zu, Vergangenes bleibt, wie es war. Nur Editor
   und Master Editor – je Store ---- */
let renderClosedDays = null;
function openClosedDays() {
  closeAllMenus();
  let viewYear = calWeekStart.getFullYear();
  let viewMonth = calWeekStart.getMonth();
  const pop = document.createElement('div');
  pop.className = 'datepicker';
  calClosedWrap.appendChild(pop);
  const shortDate = d => `${DAY_NAMES[dayIdx(d)].slice(0, 3)} ${d.getDate()} ${MONTH_SHORT[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : ''}`;

  const render = () => {
    const today = dayStart(new Date());
    const offset = dayIdx(new Date(viewYear, viewMonth, 1));      /* Montag zuerst */
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const date = new Date(viewYear, viewMonth, i - offset + 1);
      const sunday = dayIdx(date) === 6;
      const off = sunday || date < today;
      const closed = !sunday && !isOpen(date);
      const sp = specialDay(date);
      cells += `<button class="datepicker__day${date.getMonth() !== viewMonth ? ' is-muted' : ''}${off ? ' is-disabled' : ''}${closed ? ' is-closed' : ''}${sameDay(date, today) ? ' is-today' : ''}" data-date="${fmtDate(date)}" type="button" aria-pressed="${closed}"${off ? ' disabled' : ''}${sp ? ` data-tip="${escapeHtml(sp.name)}"` : ''}>${date.getDate()}</button>`;
    }
    /* nur die Daten, ohne Feiertagsnamen */
    const rows = upcomingClosedDays().map(d => `<div class="cal-closed__row">
          <span class="cal-closed__date">${shortDate(d)}</span>
          <button class="cal-closed__x" data-open="${fmtDate(d)}" type="button" aria-label="Remove">${icon('x')}</button>
        </div>`).join('');
    /* neu gezeichnet bleibt die Liste, wo sie gerade gescrollt ist */
    const scrolled = pop.querySelector('.cal-closed__list')?.scrollTop || 0;
    pop.innerHTML = `
      <p class="cal-closed__title">Closed days</p>
      <div class="cal-closed__body">
        <div class="cal-closed__cal">
          <div class="datepicker__head">
            <button class="datepicker__nav" data-nav="-1" type="button" aria-label="Previous month">${icon('chevron-left')}</button>
            <span class="datepicker__month">${MONTH_LONG[viewMonth]} ${viewYear}</span>
            <button class="datepicker__nav" data-nav="1" type="button" aria-label="Next month">${icon('chevron-right')}</button>
          </div>
          <div class="datepicker__grid">
            ${DAYS.map(d => `<span class="datepicker__dow">${d}</span>`).join('')}
            ${cells}
          </div>
        </div>
        ${rows ? `<div class="cal-closed__side"><div class="cal-closed__list scroll-autohide">${rows}</div></div>` : ''}
      </div>`;
    const list = pop.querySelector('.cal-closed__list');
    if (list) list.scrollTop = scrolled;
  };

  pop.addEventListener('click', e => {
    e.stopPropagation();
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      viewMonth += parseInt(nav.dataset.nav, 10);
      if (viewMonth < 0) { viewMonth = 11; viewYear--; }
      if (viewMonth > 11) { viewMonth = 0; viewYear++; }
      render();
      return;
    }
    const day = e.target.closest('[data-date]:not([disabled])');
    const x = e.target.closest('[data-open]');
    if (!day && !x) return;
    const date = parseDate((day || x).dataset.date || x.dataset.open);
    recordUndo();
    setClosedDay(date, day ? isOpen(date) : false);
  });

  renderClosedDays = render;
  render();
}

const calClosedWrap = document.getElementById('cal-closed-wrap');
document.getElementById('cal-closed').addEventListener('click', e => {
  e.stopPropagation();
  if (calClosedWrap.querySelector('.datepicker')) { closeAllMenus(); return; }
  openClosedDays();
});
/* offen zeigt das Feld immer den jetzigen Stand – auch nach ⌘Z; anderer Store: dessen Tage */
onPlanChange(kind => {
  if (!calClosedWrap.querySelector('.datepicker')) return;
  if (kind === 'store') openClosedDays();
  else if (kind === 'week') renderClosedDays();
});

/* Klick auf die Woche: Datum wählen, der Kalender springt in dessen Woche */
calRange.addEventListener('click', e => {
  e.stopPropagation();
  const wrap = calRange.parentElement;
  if (wrap.querySelector('.datepicker')) { closeAllMenus(); return; }
  openDatepicker(wrap, {
    value: fmtDate(calWeekStart),
    onSelect: d => {
      const date = parseDate(d);
      calWeekStart = calWeekOf(date);
      calDay = dayIdx(date) < CAL_DAYS ? dayIdx(date) : 0;
      renderCalendar();
    },
  });
});

document.addEventListener('keydown', e => {
  if (calendarView.hidden || (e.target instanceof Element && e.target.closest('input, textarea'))) return;
  if (e.key === 'ArrowLeft') calPrev.click();
  if (e.key === 'ArrowRight') calNext.click();
});


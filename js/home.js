/* ================================================================
   HOME – Dashboard aus den Live-Daten von SpotTool & Calendar (plan.js)
   ================================================================ */

const homeQuotaSlot = document.getElementById('home-quota-slot');
const homeMusicSlot = document.getElementById('home-music-slot');
const homeNext   = document.getElementById('home-next');
const homeChart  = document.getElementById('home-chart');
const homeCourse = document.getElementById('home-course');
const homeCourseTitle = document.getElementById('home-course-title');
const homeNews   = document.getElementById('home-news');
const homeDate   = document.getElementById('home-date');
const homeWeekTotal  = document.getElementById('home-week-total');

/* ---- Abo: Standard-Abos haben 20, 30 oder 40 Spots im Monat – der
        Demo-Store hat 20. Ein Spot zählt in einem Monat einmal, sobald er
        darin gespielt hat – egal wie oft und in wie vielen Schedules.
        Generiert, aber nie gespielt, zählt nicht ---- */
const SUBSCRIPTION_SPOTS = 20;

/* gespielte Spots des Monats – und die, die bis Monatsende laut Calendar
   noch zum ersten Mal drankommen (zählen dann auch) */
function quotaOfMonth(now) {
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const played = new Set();
  const ahead = new Set();
  for (let m = mondayOf(first); m <= last; m = new Date(m.getFullYear(), m.getMonth(), m.getDate() + 7)) {
    const dates = weekDates(m);
    peekWeek(m).forEach(it => {
      const date = dates[it.day];
      if (date < first || date > last) return;
      const spot = entryAt(spotById(it.spotId), date, it.slot).spot;
      if (spot) (it.slot < playedSlots(date, now) ? played : ahead).add(spot);
    });
  }
  played.forEach(s => ahead.delete(s));
  return { played: played.size, ahead: ahead.size };
}

/* ---- Music: der im Channel Builder gespeicherte Channel – ohne einen ein
        Standard für den Demo-Store. Die Tracks laufen ab Öffnung im Kreis;
        in der Stillen Stunde und außerhalb der Öffnungszeit ist Ruhe ---- */
const MUSIC_DEFAULT = { branche: 'retail', teil: 'living', flaeche: 'Große Fläche', energie: 2, stimmung: 50, modern: 50, spektren: [50, 50, 50] };
let musicCache = { stand: undefined, stufe: 2, tracks: [] };

/* der Channel: Energie-Stufe (0 … 4) und Tracks */
function musicChannel() {
  if (typeof cbTracks !== 'function') return musicCache;   /* channel.js noch nicht geladen */
  let stand = null;
  try { stand = localStorage.getItem(CB_KEY); } catch { /* privat – dann der Standard */ }
  if (stand === musicCache.stand) return musicCache;

  let s = null;
  try { s = JSON.parse(stand); } catch { /* kaputt – dann der Standard */ }
  const brancheOf = st => CB_BRANCHEN.find(b => b.value === st?.branche);
  if (!brancheOf(s)) s = MUSIC_DEFAULT;
  const b = brancheOf(s);

  /* die Rechenwege des Builders lesen dessen Zustand: kurz auf den
     gespeicherten Channel stellen, danach wieder zurück */
  const keep = { ...cb };
  Object.assign(cb, {
    branche: b,
    teil: b.teile.find(t => t.value === s.teil) || null,
    flaeche: s.flaeche ?? null,
    energie: cbClamp(s.energie ?? 2, 0, CB_STUFEN.length - 1) * CB_STUFE_ABSTAND,
    stimmung: s.stimmung ?? 50,
    modern: s.modern ?? 50,
    spektren: s.spektren || CB_SPEKTREN.map(() => 50),
  });
  try {
    const stufe = cbStufe();
    musicCache = { stand, stufe, tracks: cbTracks(cbMix(), cbBpm(stufe)) };
  } finally {
    Object.assign(cb, keep);
  }
  return musicCache;
}

const clockLabel = t => t.replace(/^0/, '');               /* „09:00“ → „9:00“ */

/* nächste Öffnung – heute, morgen oder am Wochentag */
function nextOpening(now) {
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const h = hoursOn(d);
    if (!h) continue;
    const [hh, mm] = h[0].split(':').map(Number);
    if (new Date(d.getFullYear(), d.getMonth(), d.getDate(), hh, mm) <= now) continue;
    const day = i === 0 ? '' : i === 1 ? 'tomorrow ' : `${DAY_NAMES[dayIdx(d)]} `;
    return `${day}${clockLabel(h[0])}`;
  }
  return null;
}

/* was gerade läuft: playing (Track und verstrichene Sekunden), quiet, closed */
function musicNow(now) {
  const hours = hoursOn(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  if (!hours || mins < minutesOf(hours[0]) || mins >= minutesOf(hours[1])) return { state: 'closed', opens: nextOpening(now) };

  const quiet = QUIET_HOURS.find(q => q.day === dayIdx(now) && mins >= minutesOf(q.from) && mins < minutesOf(q.to));
  if (quiet) return { state: 'quiet', until: quiet.to };

  const { tracks } = musicChannel();
  if (!tracks.length) return { state: 'closed', opens: null };
  const [hh, mm] = hours[0].split(':').map(Number);
  const opened = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm);
  let t = Math.floor((now - opened) / 1000) % tracks.reduce((sum, x) => sum + x.dauer, 0);
  let i = 0;
  while (t >= tracks[i].dauer) { t -= tracks[i].dauer; i++; }
  return { state: 'playing', track: tracks[i], index: i, elapsed: t };
}

const musicKey = m => [m.state, m.index, m.track?.titel, m.opens, m.until].join('|');
const musicPct = m => (m.state === 'playing' ? m.elapsed / m.track.dauer * 100 : 0);

function musicTileHtml(m) {
  const value = m.state === 'playing'
    ? `${escapeHtml(m.track.titel)} <span class="home-stat__of">${escapeHtml(m.track.genre)}</span>`
    : m.state === 'quiet'
      ? `Quiet hour <span class="home-stat__of">until ${clockLabel(m.until)}</span>`
      : `Store closed${m.opens ? ` <span class="home-stat__of">opens ${m.opens}</span>` : ''}`;
  return `
    <div class="home-stat home-stat--music" data-key="${escapeHtml(musicKey(m))}">
      <div class="home-stat__top">
        <p class="home-stat__label">Now playing</p>
        <p class="home-music__status"><span class="home-music__dot"></span>Player online</p>
      </div>
      <div>
        <p class="home-stat__value">${value}</p>
        <div class="home-music__progress" aria-hidden="true"><span class="home-music__elapsed" style="width:${musicPct(m)}%"></span></div>
      </div>
    </div>`;
}

/* ---- Playlist-Tagesverlauf, die Karte statt „Last generated spot“: vier
        Tagesabschnitte, die Energie um das Level des Channels herum –
        morgens ruhiger, nachmittags höher. Ein Balken je Stunde, so hoch wie
        die Energie, die laufende Stunde hell (wie heute bei This week); die
        Stille Stunde ist ein eigener Abschnitt, eine flache Pause. Gezeigt
        wird heute bis Ladenschluss, danach der nächste offene Tag ---- */
const DAYPARTS = [
  { name: 'Morning',   from: 0,       shift: -1 },
  { name: 'Midday',    from: 11 * 60, shift: 0 },
  { name: 'Afternoon', from: 14 * 60, shift: 1 },
  { name: 'Evening',   from: 17 * 60, shift: 0 },
];
const energyLabel = l => (typeof CB_STUFEN === 'undefined' ? '' : CB_STUFEN[l].label);

function courseDay(now) {
  const mins = now.getHours() * 60 + now.getMinutes();
  for (let i = 0; i < 14; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const h = hoursOn(d);
    if (h && (i > 0 || mins < minutesOf(h[1]))) return d;
  }
  return null;
}

/* die Abschnitte des Tages, in Minuten; die Stille Stunde herausgeschnitten */
function courseParts(day) {
  const [open, close] = hoursOn(day).map(minutesOf);
  const { stufe } = musicChannel();
  const quiet = QUIET_HOURS
    .filter(q => q.day === dayIdx(day))
    .map(q => [Math.max(open, minutesOf(q.from)), Math.min(close, minutesOf(q.to))])
    .filter(([a, b]) => b > a);
  const parts = quiet.map(([a, b]) => ({ name: 'Quiet hour', a, b, quiet: true }));
  DAYPARTS.forEach((p, i) => {
    let spans = [[Math.max(open, p.from), Math.min(close, DAYPARTS[i + 1]?.from ?? 24 * 60)]];
    quiet.forEach(([qa, qb]) => {
      spans = spans.flatMap(([a, b]) => [[a, Math.min(b, qa)], [Math.max(a, qb), b]]);
    });
    const level = Math.min(Math.max(stufe + p.shift, 0), 4);
    spans.filter(([a, b]) => b > a)
      .forEach(([a, b], k) => parts.push({ name: k ? '' : p.name, a, b, level }));
  });
  return parts.sort((x, y) => x.a - y.a);
}

/* What's new: angekündigte Wartungspausen und Updates. Beispielhaft, von
   heute aus datiert: die Wartung am nächsten Sonntag früh, die Updates vor
   ein paar Tagen. Die Wartung steht oben */
function newsItems(now) {
  const day = n => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n);
  return [
    { kind: 'Maintenance', date: day((7 - now.getDay()) % 7 || 7), time: '02:00–04:00',
      text: 'Portal offline, music keeps playing' },
    { kind: 'Update', date: day(-3), text: 'SpotTool 2: Creation History and a second language' },
    { kind: 'Update', date: day(-11), text: 'New: AKM-Ersparnisrechner' },
  ];
}

function renderNews(now) {
  const fmt = (d, wd) => d.toLocaleDateString('en-GB', { ...(wd && { weekday: 'short' }), day: 'numeric', month: 'short' });
  homeNews.innerHTML = newsItems(now).map(n => `
    <li class="home-news__item">
      <div class="home-news__top">
        <span class="home-news__tag${n.kind === 'Maintenance' ? ' home-news__tag--maintenance' : ''}">${n.kind}</span>
        <span class="home-news__date">${fmt(n.date, n.time)}${n.time ? ` · ${n.time}` : ''}</span>
      </div>
      <p class="home-news__text">${n.text}</p>
    </li>`).join('');
}

/* Energiekurve: je Abschnitt eine Spalte, so breit wie er lang ist; oben
   der Name, unten die Uhrzeit, an der er beginnt (und am Ende der Schluss).
   Dazwischen die Kurve über die ganze Breite: je Abschnitt so hoch wie seine
   Energie, an den Grenzen weich übergeblendet, die Stille Stunde unten.
   Gespielt ist die Linie hell, der Punkt steht bei jetzt */
const courseY = p => (p.quiet ? 96 : 100 - (p.level + 1) * 18);
const courseTime = m => (m % 60 ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}` : `${m / 60}`);

function coursePath(parts, open) {
  let d = `M0 ${courseY(parts[0])}`;
  parts.forEach((p, i) => {
    const q = parts[i + 1];
    const [a, b, y] = [p.a - open, p.b - open, courseY(p)];
    if (!q) { d += ` L${b} ${y}`; return; }
    const y2 = courseY(q);
    if (y2 === y) return;                                       /* gleiche Höhe: geht einfach weiter */
    const t = Math.min(20, (b - a) / 2, (q.b - q.a) / 2);         /* Überblendung: 20 min je Seite */
    d += ` L${b - t} ${y} C${b} ${y} ${b} ${y2} ${b + t} ${y2}`;
  });
  return d;
}

function renderCourse(now) {
  const day = courseDay(now);
  if (!day) {
    homeCourseTitle.textContent = 'Playlist';
    homeCourse.innerHTML = '';
    return;
  }
  const ahead = Math.round((day - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 864e5);
  homeCourseTitle.textContent = `Playlist ${ahead === 0 ? 'today' : ahead === 1 ? 'tomorrow' : DAY_NAMES[dayIdx(day)]}`;

  const parts = courseParts(day);
  const open = parts[0].a;
  const span = parts[parts.length - 1].b - open;
  const nowMin = sameDay(day, now) ? now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 : -1;
  const played = nowMin > open ? Math.min(nowMin, open + span) - open : 0;
  const live = nowMin >= open && nowMin < open + span;
  const d = coursePath(parts, open);

  const cells = parts.flatMap((p, i) => [
    `<span class="home-course__name${live && nowMin >= p.a && nowMin < p.b ? ' is-now' : ''}" style="grid-column:${i + 1}">${p.name}</span>`,
    `<span class="home-course__time" style="grid-column:${i + 1}">${courseTime(p.a)}</span>`,
  ]);
  cells.push(`<span class="home-course__time home-course__time--end" style="grid-column:${parts.length}">${courseTime(open + span)}</span>`);
  cells.push(`
    <div class="home-course__plot">
      <svg viewBox="0 0 ${span} 100" preserveAspectRatio="none" aria-hidden="true">
        <clipPath id="home-course-played"><rect x="0" y="-10" width="${played}" height="120"/></clipPath>
        <path class="home-course__area" d="${d} L${span} 100 L0 100 Z"/>
        <path class="home-course__line" d="${d}"/>
        <path class="home-course__line home-course__line--played" d="${d}" clip-path="url(#home-course-played)"/>
      </svg>
      ${live ? `<span class="home-course__now" style="left:${played / span * 100}%"></span>` : ''}
    </div>`);

  homeCourse.style.gridTemplateColumns = parts.map(p => `${p.b - p.a}fr`).join(' ');
  homeCourse.setAttribute('aria-label', parts
    .filter(p => p.name)
    .map(p => (p.quiet ? p.name : `${p.name} ${energyLabel(p.level)}`.trim()))
    .join(', '));
  homeCourse.innerHTML = cells.join('');

  /* der Punkt sitzt auf der Kurve: die Höhe bei jetzt aus dem Pfad */
  const dot = homeCourse.querySelector('.home-course__now');
  if (dot) {
    const path = homeCourse.querySelector('.home-course__line');
    let lo = 0, hi = path.getTotalLength();
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (path.getPointAtLength(mid).x < played) lo = mid; else hi = mid;
    }
    dot.style.top = `${path.getPointAtLength(lo).y}%`;
  }
}

function renderHome() {
  const now = new Date();

  homeDate.textContent = currentStore.name;      /* über der Begrüßung: der Store */

  /* ---- gewählter Store ---- */
  document.getElementById('home-location').textContent = currentStore.name;
  /* umbrechen nur nach einem Punkt, nie innerhalb eines Tages */
  document.getElementById('home-hours').textContent = storeHoursLabel()
    .split(' · ').map(t => t.replaceAll(' ', '\u00A0')).join('\u00A0· ');
  document.getElementById('home-quiet').textContent = quietHoursLabel();
  document.getElementById('home-subscription').textContent = `${SUBSCRIPTION_SPOTS} spots per month`;

  /* ---- Woche & heute – alles aus dem Calendar ---- */
  const week = weekDates(mondayOf(now));
  const perDayList = week.map(date => announcementsOn(date));
  const perDay = perDayList.map(list => list.length);
  const todayIdx = dayIdx(now);

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayAll = perDayList[todayIdx];
  const upcoming = todayAll.filter(x => minutesOf(x.time) >= nowMin);

  /* ---- Kontingent: gespielt (voll), bis Monatsende noch eingeplant (heller) ---- */
  const q = quotaOfMonth(now);
  const cap = SUBSCRIPTION_SPOTS;
  const pct = n => Math.round(Math.min(n, cap) / cap * 100);
  const quotaState = q.played > cap ? ' is-over' : q.played + q.ahead > cap ? ' is-tight' : '';

  /* Text-to-Store: das Kontingent – die Kachel ist selbst die Leiste. Die
     Zeile steht zweimal: unten hell auf der Fläche, darüber dunkel auf Weiß,
     abgeschnitten bei „gespielt“; Music Service: Now playing */
  const month = now.toLocaleDateString('en-GB', { month: 'long' });
  const filled = pct(q.played);
  const quotaRow = `
        <p class="home-stat__label">Spots played in ${month}</p>
        <p class="home-stat__value">${q.played} <span class="home-stat__of">of ${cap}</span></p>`;
  homeQuotaSlot.innerHTML = `
    <div class="home-stat home-stat--quota${quotaState}" role="img" aria-label="${q.played} of ${cap} spots played in ${month}">
      <span class="home-quota__ahead" style="left:${filled}%;width:${pct(q.played + q.ahead) - filled}%"></span>
      <div class="home-quota__row">${quotaRow}</div>
      <div class="home-quota__row home-quota__played" style="clip-path:inset(0 ${100 - filled}% 0 0)">${quotaRow}</div>
    </div>`;
  homeMusicSlot.innerHTML = musicTileHtml(musicNow(now));

  /* ---- Up next: höchstens fünf, unten in der Karte – ist sie am Desktop
          zu niedrig, weniger (home.css) ---- */
  homeNext.innerHTML = upcoming.length
    ? upcoming.slice(0, 5).map(x => `
        <div class="home-next__row">
          <span class="home-next__time">${x.time}</span>
          <span class="home-next__dot" style="background:${catColor(x.at.category)}"></span>
          <span class="home-next__title">${escapeHtml(x.at.name)}</span>
        </div>`).join('')
    : '<p class="home-empty">Nothing more scheduled for today.</p>';

  /* ---- Chart: Montag bis Samstag, ohne Sonntag ---- */
  const shown = perDay.slice(0, 6);
  homeWeekTotal.textContent = `${shown.reduce((a, b) => a + b, 0)} announcements`;
  const max = Math.max(1, ...shown);
  homeChart.innerHTML = shown.map((n, i) => `
    <div class="home-bar${i === todayIdx ? ' home-bar--today' : ''}">
      <span class="home-bar__count">${n || ''}</span>
      <div class="home-bar__track"><div class="home-bar__fill" style="height:${Math.max(4, Math.round(n / max * 100))}%"></div></div>
      <span class="home-bar__label">${DAYS[i]}</span>
    </div>`).join('');

  /* ---- Playlist-Tagesverlauf ---- */
  renderCourse(now);

  /* ---- What's new ---- */
  renderNews(now);
}

/* Live: alle 30 Sekunden auffrischen, solange Home sichtbar ist */
setInterval(() => { if (!homeView.hidden) renderHome(); }, 30000);

/* Music: jede Sekunde die Leiste weiter, beim nächsten Track die Kachel neu */
setInterval(() => {
  if (homeView.hidden) return;
  const tile = homeMusicSlot.querySelector('.home-stat--music');
  if (!tile) return;
  const m = musicNow(new Date());
  if (tile.dataset.key !== musicKey(m)) { tile.outerHTML = musicTileHtml(m); return; }
  tile.querySelector('.home-music__elapsed').style.width = `${musicPct(m)}%`;
}, 1000);

/* Navigation aus dem Dashboard heraus */
homeView.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) showView(go.dataset.go);
});

/* ================================================================
   HOME – Dashboard aus den Live-Daten von SpotTool & Calendar (plan.js)
   ================================================================ */

const homeStats  = document.getElementById('home-stats');
const homeNext   = document.getElementById('home-next');
const homeChart  = document.getElementById('home-chart');
const homeLast   = document.getElementById('home-last');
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

/* ---- Tagesverlauf der Playlist: vier Tagesabschnitte, die Energie um das
        Level des Channels herum – morgens ruhiger, nachmittags höher. Ein
        Block je Stunde, die Stille Stunde ist eine Pause. Gezeigt wird heute
        bis Ladenschluss, danach der nächste offene Tag ---- */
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

function dayCourseHtml(now) {
  const day = courseDay(now);
  if (!day) return '';
  const [open, close] = hoursOn(day).map(minutesOf);
  const { stufe } = musicChannel();

  const parts = DAYPARTS
    .map((p, i) => ({ ...p, a: Math.max(open, p.from), b: Math.min(close, DAYPARTS[i + 1]?.from ?? 24 * 60) }))
    .filter(p => p.b > p.a)
    .map(p => ({ ...p, level: Math.min(Math.max(stufe + p.shift, 0), 4) }));

  /* Stücke: die Abschnitte, an jeder vollen Stunde und an der Stillen Stunde geteilt */
  const quiet = QUIET_HOURS.filter(q => q.day === dayIdx(day)).map(q => [minutesOf(q.from), minutesOf(q.to)]);
  const pieces = [];
  parts.forEach(p => {
    const hours = Array.from({ length: 24 }, (_, h) => h * 60);
    const cuts = [...new Set([p.a, p.b, ...hours, ...quiet.flat()].filter(t => t >= p.a && t <= p.b))].sort((x, y) => x - y);
    cuts.slice(1).forEach((b, k) => {
      const a = cuts[k];
      pieces.push({ a, b, level: p.level, quiet: quiet.some(([qa, qb]) => a >= qa && b <= qb) });
    });
  });

  /* schon gespielt: hell bis jetzt */
  const nowMin = sameDay(day, now) ? now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60 : -1;
  const played = (a, b) => (Math.min(Math.max((nowMin - a) / (b - a), 0), 1) * 100).toFixed(1);

  const label = parts.map(p => `${p.name} ${energyLabel(p.level)}`.trim()).join(', ');
  return `
        <div class="home-day" role="img" aria-label="${escapeHtml(label)}">
          <div class="home-day__strip">${pieces.map(p => `<span class="home-day__piece${p.quiet ? ' is-quiet' : ''}" style="flex:${p.b - p.a};--h:${3 + p.level * 2}px;--played:${p.quiet ? 0 : played(p.a, p.b)}%"></span>`).join('')}</div>
          <div class="home-day__names">${parts.map(p => `<span class="home-day__name${nowMin >= p.a && nowMin < p.b ? ' is-now' : ''}" style="flex:${p.b - p.a}">${p.name}</span>`).join('')}</div>
        </div>`;
}

function musicTileHtml(m, now) {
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
        ${dayCourseHtml(now)}
      </div>
    </div>`;
}

let homePlayer = null;         /* Player für den letzten Spot (Dummy, wie in der History) */

function renderHome() {
  const now = new Date();
  const cards = [...historyList.querySelectorAll('.card')];

  homeDate.textContent = currentStore.name;      /* über der Begrüßung: der Store */

  /* ---- gewählter Store ---- */
  document.getElementById('home-location').textContent = currentStore.name;
  document.getElementById('home-hours').textContent = storeHoursLabel();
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

  /* links das Kontingent (oben das Label, unten „15 of 20“ mit der Leiste),
     rechts Music */
  homeStats.innerHTML = `
    <div class="home-stat home-stat--quota${quotaState}">
      <p class="home-stat__label">Spots played in ${now.toLocaleDateString('en-GB', { month: 'long' })}</p>
      <div>
        <p class="home-stat__value">${q.played} <span class="home-stat__of">of ${cap}</span></p>
        <div class="home-quota" role="img" aria-label="${q.played} of ${cap}">
          <span class="home-quota__played" style="width:${pct(q.played)}%"></span>
          <span class="home-quota__ahead" style="width:${pct(q.played + q.ahead) - pct(q.played)}%"></span>
        </div>
      </div>
    </div>${musicTileHtml(musicNow(now), now)}`;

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

  /* ---- Letzter Spot ---- */
  const last = cards.find(c => !['deleted', 'error', 'pending'].includes(c._state.status));
  if (homePlayer) homePlayer.stop();
  if (last) {
    homeLast.innerHTML = `
      <p class="home-last__title"></p>
      <p class="home-last__meta">${escapeHtml(last.querySelector('.card__date').textContent)}</p>
      <div class="home-last__player">
        <button class="play-btn" id="home-play" aria-label="Play">${icon('play', 'icon--filled')}</button>
        <div class="slider" id="home-slider">
          <div class="slider__track"></div><div class="slider__progress"></div><div class="slider__thumb"></div>
        </div>
        <span class="card__time" id="home-time"></span>
      </div>`;
    homeLast.querySelector('.home-last__title').textContent = last._state.title;
    homePlayer = createPlayer({
      playBtn: document.getElementById('home-play'),
      slider: document.getElementById('home-slider'),
      timeEl: document.getElementById('home-time'),
      duration: last._state.duration,
    });
  } else {
    homePlayer = null;
    homeLast.innerHTML = '<p class="home-empty">No spots generated yet.</p>';
  }
}

/* Live: alle 30 Sekunden auffrischen, solange Home sichtbar ist */
setInterval(() => { if (!homeView.hidden && !(homePlayer && homePlayer.playing)) renderHome(); }, 30000);

/* Music: beim nächsten Track (oder bei Stille / Schluss) die Kachel gleich
   neu; der Tagesverlauf rückt mit dem Auffrischen alle 30 Sekunden nach */
setInterval(() => {
  if (homeView.hidden) return;
  const tile = homeStats.querySelector('.home-stat--music');
  if (!tile) return;
  const now = new Date();
  const m = musicNow(now);
  if (tile.dataset.key !== musicKey(m)) tile.outerHTML = musicTileHtml(m, now);
}, 1000);

/* Navigation aus dem Dashboard heraus */
homeView.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) showView(go.dataset.go);
});

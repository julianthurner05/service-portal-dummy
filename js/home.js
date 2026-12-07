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
let musicCache = { stand: undefined, tracks: [] };

function musicTracks() {
  if (typeof cbTracks !== 'function') return [];          /* channel.js noch nicht geladen */
  let stand = null;
  try { stand = localStorage.getItem(CB_KEY); } catch { /* privat – dann der Standard */ }
  if (stand === musicCache.stand) return musicCache.tracks;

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
    musicCache = { stand, tracks: cbTracks(cbMix(), cbBpm(cbStufe())) };
  } finally {
    Object.assign(cb, keep);
  }
  return musicCache.tracks;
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

  const tracks = musicTracks();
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

let homePlayer = null;         /* Player für den letzten Spot (Dummy, wie in der History) */

function renderHome() {
  const now = new Date();
  const cards = [...historyList.querySelectorAll('.card')];

  homeDate.textContent = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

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
    </div>${musicTileHtml(musicNow(now))}`;

  /* ---- Up next: am Desktop so viele, wie in die Karte passen (home.css) ---- */
  homeNext.innerHTML = upcoming.length
    ? upcoming.slice(0, 12).map(x => `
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

/* Music: jede Sekunde die Leiste weiter, beim nächsten Track die Kachel neu */
setInterval(() => {
  if (homeView.hidden) return;
  const tile = homeStats.querySelector('.home-stat--music');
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

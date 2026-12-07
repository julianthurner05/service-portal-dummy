/* ================================================================
   HOME – Dashboard aus den Live-Daten von SpotTool & Calendar (plan.js)
   ================================================================ */

const homeStats  = document.getElementById('home-stats');
const homeNext   = document.getElementById('home-next');
const homeChart  = document.getElementById('home-chart');
const homeLast   = document.getElementById('home-last');
const homeDate   = document.getElementById('home-date');
const homeTodayCount = document.getElementById('home-today-count');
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
  const weekTotal = perDay.reduce((a, b) => a + b, 0);
  const todayIdx = dayIdx(now);
  const spotsOnAir = new Set(perDayList.flat().map(x => x.at.spot)).size;   /* Spots, nicht Schedules */

  const nowMin = now.getHours() * 60 + now.getMinutes();
  const todayAll = perDayList[todayIdx];
  const upcoming = todayAll.filter(x => minutesOf(x.time) >= nowMin);

  /* ---- Kontingent: gespielt (voll), bis Monatsende noch eingeplant (heller) ---- */
  const q = quotaOfMonth(now);
  const cap = SUBSCRIPTION_SPOTS;
  const pct = n => Math.round(Math.min(n, cap) / cap * 100);
  const resetDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const quotaHint = [
    q.played > cap ? `${q.played - cap} over` : `${cap - q.played} left`,
    q.ahead ? `${q.ahead} more scheduled` : '',
    `resets ${MONTH_SHORT[resetDate.getMonth()]} 1`,
  ].filter(Boolean).join(' · ');
  const quotaState = q.played > cap ? ' is-over' : q.played + q.ahead > cap ? ' is-tight' : '';

  homeStats.innerHTML = `
    <div class="home-stat home-stat--quota${quotaState}">
      <p class="home-stat__label">Spots played in ${now.toLocaleDateString('en-GB', { month: 'long' })}</p>
      <p class="home-stat__value">${q.played}<span class="home-stat__of">of ${cap}</span></p>
      <div class="home-quota" role="img" aria-label="${q.played} of ${cap}">
        <span class="home-quota__played" style="width:${pct(q.played)}%"></span>
        <span class="home-quota__ahead" style="width:${pct(q.played + q.ahead) - pct(q.played)}%"></span>
      </div>
      <p class="home-stat__hint">${quotaHint}</p>
    </div>
    ${[
      { label: 'Spots on air', value: spotsOnAir, hint: 'this week' },
      { label: 'Announcements this week', value: weekTotal, hint: `${perDay[todayIdx]} today` },
    ].map(s => `
    <div class="home-stat">
      <p class="home-stat__label">${s.label}</p>
      <p class="home-stat__value">${s.value}</p>
      <p class="home-stat__hint">${s.hint}</p>
    </div>`).join('')}`;

  /* ---- Up next ---- */
  if (upcoming.length) {
    const diff = minutesOf(upcoming[0].time) - nowMin;
    homeTodayCount.textContent = diff === 0 ? 'playing now' : `next in ${diff} min · ${todayAll.length} today`;
  } else {
    homeTodayCount.textContent = `${todayAll.length} today`;
  }
  homeNext.innerHTML = upcoming.length
    ? upcoming.slice(0, 5).map(x => `
        <div class="home-next__row">
          <span class="home-next__time">${x.time}</span>
          <span class="home-next__dot" style="background:${catColor(x.at.category)}"></span>
          <span class="home-next__title">${escapeHtml(x.at.name)}</span>
        </div>`).join('')
    : '<p class="home-empty">Nothing more scheduled for today.</p>';

  /* ---- Chart ---- */
  homeWeekTotal.textContent = `${weekTotal} announcements`;
  const max = Math.max(1, ...perDay);
  homeChart.innerHTML = week.map((date, i) => `
    <div class="home-bar${i === todayIdx ? ' home-bar--today' : ''}">
      <span class="home-bar__count">${perDay[i] || ''}</span>
      <div class="home-bar__track"><div class="home-bar__fill" style="height:${Math.max(4, Math.round(perDay[i] / max * 100))}%"></div></div>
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

/* Navigation aus dem Dashboard heraus */
homeView.addEventListener('click', e => {
  const go = e.target.closest('[data-go]');
  if (go) showView(go.dataset.go);
});

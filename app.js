/* Courtside — NBA scores app. Plain JavaScript, no build step.
 * Data: ESPN's public JSON endpoints, fetched in the browser.
 * Add ?demo=1 to the URL to use the sample data in /demo instead.
 */
{
const DEMO = new URLSearchParams(location.search).has('demo');
const SITE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba';
const STANDINGS = 'https://site.api.espn.com/apis/v2/sports/basketball/nba/standings';
const LIVE_REFRESH_MS = 20000;
const $main = document.getElementById('main');
let refreshTimer = null;
let renderToken = 0;

// ------------------------------------------------------------------ helpers
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
const sameDay = (a, b) => ymd(a) === ymd(b);
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const fromYmd = s => new Date(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8));
const etDate = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).replaceAll('-', '');
const timeFmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });
const longDayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const shortDateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const hex = c => (c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : '#5d6575');
const scoreOf = s => (s && typeof s === 'object' ? (s.displayValue ?? s.value) : s) ?? '';
const logoOf = t => t?.logo || t?.logos?.[0]?.href || '';
const STAR = '<svg viewBox="0 0 24 24"><path d="M12 4l2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8 5.4-.7z"/></svg>';

function teamLogo(t, cls = '') {
  const abbr = esc(t?.abbreviation || '?');
  const size = cls === 'big' ? 64 : cls === 'mid' ? 36 : 26;
  const badge = `<span class="badge" style="width:${size}px;height:${size}px;background:${hex(t?.color)}">${abbr}</span>`;
  const src = logoOf(t);
  if (!src || DEMO) return badge;
  return `<img class="logo ${cls}" src="${esc(src)}" alt="" loading="lazy" onerror="this.outerHTML=this.nextElementSibling.innerHTML"><template>${badge}</template>`;
}
const headshot = a => {
  const src = a?.headshot?.href || a?.headshot;
  return src && !DEMO ? `<img class="head" src="${esc(src)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span class="head"></span>';
};

// ------------------------------------------------------------------ data
const cache = new Map();
async function getJSON(url, { maxAge = 15000 } = {}) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < maxAge) return hit.data;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  cache.set(url, { t: Date.now(), data });
  return data;
}
function demoPath(kind, arg = '') {
  return `demo/${kind}${arg ? '_' + arg : ''}.json`;
}
const api = {
  scoreboard: d => DEMO ? getJSON(demoPath('scoreboard', d)).catch(() => ({ events: [] })) : getJSON(`${SITE}/scoreboard?dates=${d}`),
  summary: id => DEMO ? getJSON(demoPath('summary', id)) : getJSON(`${SITE}/summary?event=${id}`),
  standings: () => DEMO ? getJSON(demoPath('standings')) : getJSON(STANDINGS, { maxAge: 300000 }),
  teams: () => DEMO ? getJSON(demoPath('teams')) : getJSON(`${SITE}/teams`, { maxAge: 3600000 }),
  team: id => DEMO ? getJSON(demoPath('team', id)) : getJSON(`${SITE}/teams/${id}`, { maxAge: 300000 }),
  schedule: id => DEMO ? getJSON(demoPath('schedule', id)) : getJSON(`${SITE}/teams/${id}/schedule`, { maxAge: 300000 }),
  roster: id => DEMO ? getJSON(demoPath('roster', id)) : getJSON(`${SITE}/teams/${id}/roster`, { maxAge: 3600000 }),
  news: () => DEMO ? getJSON(demoPath('news')) : getJSON(`${SITE}/news?limit=30`, { maxAge: 300000 }),
};

// Games for one local calendar day. ESPN groups games by US Eastern date,
// so fetch every Eastern date that overlaps the local day, then filter.
const demoDates = {};
async function gamesOnLocalDay(day) {
  if (DEMO) {  // sample games always land on "today" in the visitor's time zone
    if (!sameDay(day, new Date())) return [];
    const b = await getJSON('demo/scoreboard.json');
    const base = new Date(); base.setHours(0, 0, 0, 0);
    return b.events.map(e => {
      const t = new Date(e.date);
      const d = new Date(base.getTime() + ((t.getUTCHours() - 1) * 60 + t.getUTCMinutes()) * 60000);
      demoDates[e.id] = d.toISOString();
      return { ...e, date: d.toISOString(), competitions: e.competitions.map(c => ({ ...c, date: d.toISOString() })) };
    });
  }
  const start = new Date(day); start.setHours(0, 0, 0, 0);
  const end = new Date(day); end.setHours(23, 59, 59, 999);
  const etDays = [...new Set([etDate(start), etDate(end)])];
  const boards = await Promise.all(etDays.map(d => api.scoreboard(d)));
  const seen = new Set();
  return boards.flatMap(b => b.events || [])
    .filter(e => !seen.has(e.id) && seen.add(e.id))
    .filter(e => sameDay(new Date(e.date), day))
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

// ------------------------------------------------------------------ follows (saved in this browser)
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('courtside.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('courtside.' + k, JSON.stringify(v)); } catch {} },
};
const follows = () => new Set(store.get('teams', []));
function toggleFollow(id) {
  const f = follows();
  f.has(String(id)) ? f.delete(String(id)) : f.add(String(id));
  store.set('teams', [...f]);
}

// ------------------------------------------------------------------ game model
function game(e) {
  const comp = e.competitions?.[0] || e;
  const cs = comp.competitors || [];
  const home = cs.find(c => c.homeAway === 'home') || cs[1] || {};
  const away = cs.find(c => c.homeAway === 'away') || cs[0] || {};
  const st = comp.status || e.status || {};
  const type = st.type || {};
  return {
    id: e.id, date: new Date(e.date || comp.date), home, away, comp,
    state: type.state || 'pre', completed: !!type.completed,
    short: type.shortDetail || type.detail || '', detail: type.detail || type.shortDetail || '',
    tv: (comp.broadcasts || []).flatMap(b => b.names || []).concat((comp.geoBroadcasts || []).map(g => g.media?.shortName)).filter(Boolean)[0] || '',
    venue: comp.venue?.fullName || '',
  };
}
const rec = c => c.records?.[0]?.summary || c.record?.[0]?.summary || c.record?.find?.(r => r.type === 'total')?.summary || '';
function statusText(g) {
  if (g.state === 'pre') return g.short?.toLowerCase().includes('postpon') ? 'Postponed' : timeFmt.format(g.date);
  if (g.state === 'in') return g.short.replace(/ - /, ' ');
  return g.short || 'Final';
}

// ------------------------------------------------------------------ router
const routes = [
  [/^#?$/, () => viewGames()],
  [/^#day-(\d{8})$/, m => viewGames(fromYmd(m[1]))],
  [/^#game-(\d+)$/, m => viewGame(m[1])],
  [/^#standings$/, () => viewStandings()],
  [/^#team-(\d+)$/, m => viewTeam(m[1])],
  [/^#news$/, () => viewNews()],
  [/^#following$/, () => viewFollowing()],
];
function route() {
  clearTimeout(refreshTimer);
  const h = location.hash;
  const section = h.startsWith('#standings') ? 'standings' : h.startsWith('#news') ? 'news' : h.startsWith('#following') ? 'following' : 'games';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === section));
  for (const [re, fn] of routes) {
    const m = h.match(re);
    if (m) { window.scrollTo(0, 0); return fn(m); }
  }
  location.hash = '';
}
function showError(msg, retry) {
  $main.innerHTML = `<div class="err"><p><b>Couldn't load this right now.</b><br><span class="muted small">${esc(msg)}</span></p>
    <button class="btn" id="retry">Try again</button></div>`;
  document.getElementById('retry').onclick = retry;
}
function scheduleRefresh(fn, token) {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { if (token === renderToken && !document.hidden) fn(true); else scheduleRefresh(fn, token); }, LIVE_REFRESH_MS);
}

// ------------------------------------------------------------------ view: games
let currentDay = new Date();
let liveOnly = false;
function gameRow(g, fav) {
  const live = g.state === 'in';
  const post = g.state === 'post';
  const hs = +scoreOf(g.home.score), as = +scoreOf(g.away.score);
  const homeLose = post && hs < as, awayLose = post && as < hs;
  const starred = fav.has(String(g.home.team?.id)) || fav.has(String(g.away.team?.id));
  const leader = (g.comp.competitors || []).flatMap(c => (c.leaders || []).filter(l => l.name === 'points' || l.name === 'pointsPerGame')
    .map(l => ({ l: l.leaders?.[0], team: c.team?.abbreviation }))).filter(x => x.l)
    .sort((a, b) => parseFloat(b.l.displayValue) - parseFloat(a.l.displayValue))[0];
  const perf = post && leader ? `<div class="perf">Top scorer: ${esc(leader.l.athlete?.shortName || leader.l.athlete?.displayName)} (${esc(leader.team)}) ${esc(parseFloat(leader.l.displayValue))} pts</div>` : '';
  const tv = g.state === 'pre' && g.tv ? `<br><span class="muted">${esc(g.tv)}</span>` : '';
  const team = (c, lose) => `<div class="t ${lose ? 'lose' : ''}">${teamLogo(c.team)}<span class="nm">${esc(c.team?.shortDisplayName || c.team?.displayName)}</span><span class="rec">${esc(rec(c))}</span></div>`;
  return `<a class="g" href="#game-${esc(g.id)}">
    <div class="st ${live ? 'live' : ''}">${live ? '<span class="dotlive"></span> ' : ''}${esc(statusText(g))}${tv}</div>
    <div>${team(g.away, awayLose)}${team(g.home, homeLose)}</div>
    <div class="sc score">${g.state === 'pre' ? '' : `<span class="${awayLose ? 'lose' : ''}">${esc(scoreOf(g.away.score))}</span><span class="${homeLose ? 'lose' : ''}">${esc(scoreOf(g.home.score))}</span>`}</div>
    <span class="star ${starred ? 'on' : ''}" aria-label="${starred ? 'Following a team in this game' : ''}">${starred ? STAR : ''}</span>
    ${perf}
  </a>`;
}
async function viewGames(day = currentDay, quiet = false) {
  const token = ++renderToken;
  currentDay = day;
  const today = new Date();
  const days = Array.from({ length: 15 }, (_, i) => addDays(day, i - 7));
  const strip = `<div class="days-bar">
      <button class="arrow" id="prev" aria-label="Previous day">‹</button>
      <div class="days" id="days">${days.map(d => `<button class="day ${sameDay(d, day) ? 'on' : ''} ${sameDay(d, today) ? 'today' : ''}" data-d="${ymd(d)}">
        <b>${sameDay(d, today) ? 'Today' : esc(dayFmt.format(d))}</b><span class="num">${d.getDate()}</span></button>`).join('')}</div>
      <button class="arrow" id="next" aria-label="Next day">›</button></div>`;
  if (!quiet) $main.innerHTML = `${strip}<p class="loading">Loading games…</p>`;
  let events;
  try { events = await gamesOnLocalDay(day); }
  catch (e) { if (token === renderToken) showError(e.message, () => viewGames(day)); return; }
  if (token !== renderToken) return;
  const games = events.map(game);
  const fav = follows();
  const live = games.filter(g => g.state === 'in');
  const isFav = g => fav.has(String(g.home.team?.id)) || fav.has(String(g.away.team?.id));
  const shown = liveOnly ? live : games;
  const groups = [
    ['Following', shown.filter(isFav)],
    ['Live', shown.filter(g => g.state === 'in' && !isFav(g))],
    ['Upcoming', shown.filter(g => g.state === 'pre' && !isFav(g))],
    ['Final', shown.filter(g => g.state === 'post' && !isFav(g))],
  ].filter(([, gs]) => gs.length);
  const body = groups.length ? groups.map(([name, gs]) => `<section class="group"><h2>${name === 'Live' ? '<span class="dotlive"></span>' : ''}${name} · ${gs.length}</h2>
      <div class="list">${gs.map(g => gameRow(g, fav)).join('')}</div></section>`).join('')
    : `<p class="empty">${liveOnly ? 'No games are live right now.' : 'No NBA games on this day.'}</p>`;
  $main.innerHTML = `${strip}
    <h1>${sameDay(day, today) ? 'Today' : esc(longDayFmt.format(day))}</h1>
    <div class="filters">
      <button class="btn ${liveOnly ? '' : 'on'}" data-f="all">All games · ${games.length}</button>
      <button class="btn ${liveOnly ? 'on' : ''}" data-f="live">Live · ${live.length}</button>
      ${live.length ? `<span class="upd">Updates every ${LIVE_REFRESH_MS / 1000}s</span>` : ''}
    </div>${body}`;
  const daysEl = document.getElementById('days');
  daysEl.querySelector('.on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  daysEl.onclick = ev => { const b = ev.target.closest('.day'); if (b) location.hash = '#day-' + b.dataset.d; };
  document.getElementById('prev').onclick = () => location.hash = '#day-' + ymd(addDays(day, -1));
  document.getElementById('next').onclick = () => location.hash = '#day-' + ymd(addDays(day, 1));
  $main.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { liveOnly = b.dataset.f === 'live'; viewGames(day, true); });
  if (live.length) scheduleRefresh(q => viewGames(day, q), token);
}

// ------------------------------------------------------------------ view: game
let gameTab = 'summary';
async function viewGame(id, quiet = false) {
  const token = ++renderToken;
  if (!quiet) $main.innerHTML = '<p class="loading">Loading game…</p>';
  let s;
  try { s = await api.summary(id); }
  catch (e) { if (token === renderToken) showError(e.message, () => viewGame(id)); return; }
  if (token !== renderToken) return;
  const hc = s.header?.competitions?.[0] || {};
  const g = game({ id, date: (DEMO && demoDates[id]) || hc.date, competitions: [{ ...hc, date: (DEMO && demoDates[id]) || hc.date }] });
  lastSummary = { s, g };
  g.venue = s.gameInfo?.venue?.fullName || g.venue;
  const { home, away } = g;
  const tabs = [['summary', 'Summary']];
  if ((s.boxscore?.players || []).length) tabs.push(['box', 'Box score']);
  if ((s.plays || []).length) tabs.push(['plays', 'Play-by-play']);
  if ((s.boxscore?.teams || []).some(t => (t.statistics || []).length)) tabs.push(['stats', 'Team stats']);
  if (!tabs.some(t => t[0] === gameTab)) gameTab = 'summary';

  const sc = c => g.state === 'pre' ? '' : esc(scoreOf(c.score));
  const ls = (home.linescores || []).length ? `<div class="scroll"><table class="linescore num">
      <tr><th></th>${home.linescores.map((_, i) => `<th>${i < 4 ? 'Q' + (i + 1) : 'OT' + (i > 4 ? i - 3 : '')}</th>`).join('')}<th>T</th></tr>
      ${[away, home].map(c => `<tr><td>${esc(c.team?.abbreviation)}</td>${(c.linescores || []).map(q => `<td>${esc(q.displayValue ?? q.value)}</td>`).join('')}<td>${sc(c)}</td></tr>`).join('')}
    </table></div>` : '';
  const live = g.state === 'in';
  const att = s.gameInfo?.attendance ? ` · Attendance ${Number(s.gameInfo.attendance).toLocaleString()}` : '';
  $main.innerHTML = `<a class="back" href="${history.length > 1 ? 'javascript:history.back()' : '#day-' + ymd(g.date)}">‹ Back</a>
  <section class="card hero">
    <div class="stripe" style="background:linear-gradient(90deg, ${hex(away.team?.color)} 50%, ${hex(home.team?.color)} 50%)"></div>
    <div class="hero-in">
      <div class="team"><a href="#team-${esc(away.team?.id)}">${teamLogo(away.team, 'big')}<span class="tn">${esc(away.team?.displayName)}</span></a><span class="muted small">${esc(rec(away))}</span></div>
      <div><div class="bigsc score">${g.state === 'pre' ? `<span class="num" style="font-size:.5em">${esc(timeFmt.format(g.date))}</span>` : `${sc(away)}<i>–</i>${sc(home)}`}</div>
        <div class="status ${live ? 'live' : ''}">${live ? '<span class="dotlive"></span> ' : ''}${esc(g.state === 'pre' ? longDayFmt.format(g.date) : g.detail)}</div></div>
      <div class="team"><a href="#team-${esc(home.team?.id)}">${teamLogo(home.team, 'big')}<span class="tn">${esc(home.team?.displayName)}</span></a><span class="muted small">${esc(rec(home))}</span></div>
    </div>
    ${ls}
    <div class="meta">${esc(g.venue)}${g.tv ? ' · ' + esc(g.tv) : ''}${att}</div>
  </section>
  <div class="subtabs" role="tablist">${tabs.map(([k, l]) => `<button class="btn ${k === gameTab ? 'on' : ''}" data-tab="${k}" role="tab" aria-selected="${k === gameTab}">${l}</button>`).join('')}</div>
  <div id="tab" class="panel"></div>`;
  const draw = () => {
    const el = document.getElementById('tab');
    if (gameTab === 'summary') el.innerHTML = summaryTab(s, g);
    if (gameTab === 'box') { el.innerHTML = boxTab(s, g); wireSort(el); }
    if (gameTab === 'plays') { el.innerHTML = playsTab(s, g); wirePlays(el, s, g); }
    if (gameTab === 'stats') el.innerHTML = statsTab(s, g);
    if (gameTab === 'summary') drawWinProb(s, g);
  };
  $main.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
    gameTab = b.dataset.tab;
    $main.querySelectorAll('[data-tab]').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    draw();
  });
  draw();
  if (live) scheduleRefresh(q => viewGame(id, q), token);
}

function summaryTab(s, g) {
  const out = [];
  // game leaders
  const L = s.leaders || [];
  const byTeam = id => L.find(x => String(x.team?.id) === String(id));
  const la = byTeam(g.away.team?.id), lh = byTeam(g.home.team?.id);
  if (la && lh) {
    const cats = (la.leaders || []).map(c => c.name).filter(n => (lh.leaders || []).some(c => c.name === n)).slice(0, 3);
    const pl = (side, name, right) => {
      const c = (side.leaders || []).find(x => x.name === name);
      const top = c?.leaders?.[0];
      if (!top) return '<div></div>';
      return `<div class="pl ${right ? 'right' : ''}">${headshot(top.athlete)}<div><b class="num">${esc(top.displayValue?.split(' ')[0])}</b><span>${esc(top.athlete?.shortName || top.athlete?.displayName)}</span></div></div>`;
    };
    if (cats.length) out.push(`<section class="card box"><h2>${g.state === 'pre' ? 'Season leaders' : 'Game leaders'}</h2><div class="leaders">
      ${cats.map(n => `<div class="lrow">${pl(la, n, false)}<div class="cat">${esc((la.leaders.find(c => c.name === n) || {}).displayName || n)}</div>${pl(lh, n, true)}</div>`).join('')}
    </div></section>`);
  }
  // win probability
  if ((s.winprobability || []).length > 5) {
    out.push(`<section class="card box wp"><h2>Win probability</h2>
      <p class="muted small" id="wp-now"></p><svg id="wp" role="img" aria-label="Win probability through the game"></svg></section>`);
  }
  // key team stats
  const ts = keyStats(s);
  if (ts.length) out.push(`<section class="card box"><h2>Key stats</h2>${statBars(ts, g)}</section>`);
  // last plays
  const plays = (s.plays || []).slice(-5).reverse();
  if (plays.length) out.push(`<section class="card box"><h2>Latest plays</h2><div class="plays">${plays.map(p => playRow(p, g)).join('')}</div></section>`);
  if (g.state === 'pre') {
    const inj = (s.injuries || []).flatMap(t => (t.injuries || []).map(i => ({ team: t.team?.abbreviation, i })));
    out.push(`<section class="card box"><h2>Preview</h2><p class="muted">Tip-off ${esc(longDayFmt.format(g.date))} at ${esc(timeFmt.format(g.date))}${g.venue ? ', ' + esc(g.venue) : ''}${g.tv ? '. On ' + esc(g.tv) : ''}.</p>
      ${inj.length ? `<h2 style="margin-top:12px">Injury report</h2>${inj.slice(0, 12).map(x => `<p class="small" style="margin:6px 0"><b>${esc(x.team)}</b> ${esc(x.i.athlete?.displayName)} · <span class="muted">${esc(x.i.status || x.i.type?.description || '')}</span></p>`).join('')}` : ''}</section>`);
  }
  return out.join('') || '<p class="empty">More details appear once the game starts.</p>';
}
function keyStats(s) {
  const teams = s.boxscore?.teams || [];
  if (teams.length < 2) return [];
  const want = [['fieldGoalPct', 'Field goal %'], ['threePointFieldGoalPct', '3-point %'], ['freeThrowPct', 'Free throw %'],
    ['totalRebounds', 'Rebounds'], ['assists', 'Assists'], ['turnovers', 'Turnovers'], ['pointsInPaint', 'Points in paint'], ['largestLead', 'Largest lead']];
  return statRows(teams, want);
}
function statRows(teams, want) {
  const find = (t, n) => (t.statistics || []).find(x => x.name === n);
  const away = teams.find(t => t.homeAway === 'away') || teams[0], home = teams.find(t => t.homeAway === 'home') || teams[1];
  return want.map(([n, label]) => {
    const a = find(away, n), h = find(home, n);
    if (!a || !h) return null;
    return { label: label || a.label || n, a: a.displayValue, h: h.displayValue };
  }).filter(Boolean);
}
function statBars(rows, g) {
  const ca = hex(g.away.team?.color), ch = hex(g.home.team?.color);
  return rows.map(r => {
    const a = parseFloat(r.a) || 0, h = parseFloat(r.h) || 0, tot = a + h || 1;
    return `<div class="sbar"><span class="lab">${esc(r.label)}</span><span class="v num">${esc(r.a)}</span><span></span><span class="v r num">${esc(r.h)}</span>
      <div class="track"><i style="width:${(a / tot) * 100}%;background:${ca}"></i><i style="width:${(h / tot) * 100}%;background:${ch}"></i></div></div>`;
  }).join('');
}
function statsTab(s, g) {
  const teams = s.boxscore?.teams || [];
  const names = (teams[0]?.statistics || []).map(x => [x.name, x.label]);
  return `<section class="card box"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b>${esc(g.away.team?.abbreviation)}</b><b>${esc(g.home.team?.abbreviation)}</b></div>${statBars(statRows(teams, names), g)}</section>`;
}

let boxSort = null;
let lastSummary = {};
function boxTab(s, g) {
  return (s.boxscore?.players || []).map((p, ti) => {
    const st = p.statistics?.[0] || {};
    const labels = st.labels || st.names || [];
    const ath = (st.athletes || []).slice();
    const played = ath.filter(a => !a.didNotPlay && (a.stats || []).length);
    const dnp = ath.filter(a => a.didNotPlay || !(a.stats || []).length);
    if (boxSort && boxSort.team === ti) {
      const i = boxSort.col;
      played.sort((a, b) => (parseFloat(b.stats[i]) || 0) - (parseFloat(a.stats[i]) || 0));
    }
    const row = a => `<tr><td><a class="pname" href="#team-${esc(p.team?.id)}">${headshot(a.athlete)}<span>${esc(a.athlete?.shortName || a.athlete?.displayName)} <small>${esc(a.athlete?.position?.abbreviation || '')}${a.starter ? ' · S' : ''}</small></span></a></td>${(a.stats || []).map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>`;
    return `<section class="card box"><h2 style="display:flex;gap:10px;align-items:center">${teamLogo(p.team)}${esc(p.team?.displayName)}</h2>
      <div class="scroll"><table class="tbl" data-team="${ti}"><thead><tr><th>Player</th>${labels.map((l, i) => `<th data-col="${i}" class="${boxSort && boxSort.team === ti && boxSort.col === i ? 'sorted' : ''}" title="Sort">${esc(l)}</th>`).join('')}</tr></thead>
      <tbody>${played.map(row).join('')}
      ${st.totals?.length ? `<tr class="tot"><td>Team</td>${st.totals.map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>` : ''}
      ${dnp.map(a => `<tr><td><span class="pname">${headshot(a.athlete)}<span>${esc(a.athlete?.shortName || a.athlete?.displayName)}</span></span></td><td class="dnp" colspan="${labels.length}">${esc(a.reason || 'Did not play')}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }).join('') + '<p class="muted small">Tap a column heading to sort. S = starter.</p>';
}
function wireSort(el) {
  el.querySelectorAll('th[data-col]').forEach(th => th.onclick = () => {
    const team = +th.closest('table').dataset.team, col = +th.dataset.col;
    boxSort = boxSort && boxSort.team === team && boxSort.col === col ? null : { team, col };
    const scrolls = [...el.querySelectorAll('.scroll')].map(x => x.scrollLeft);
    el.innerHTML = boxTab(lastSummary.s, lastSummary.g);
    el.querySelectorAll('.scroll').forEach((x, i) => x.scrollLeft = scrolls[i] || 0);
    wireSort(el);
  });
}

function playRow(p, g) {
  const tid = String(p.team?.id || '');
  const col = tid === String(g.home.team?.id) ? hex(g.home.team?.color) : tid === String(g.away.team?.id) ? hex(g.away.team?.color) : 'transparent';
  const per = p.period?.number ? (p.period.number <= 4 ? 'Q' + p.period.number : 'OT') : '';
  return `<div class="play ${p.scoringPlay ? 'scoring' : ''}"><span class="clk num">${esc(per)} ${esc(p.clock?.displayValue || '')}</span>
    <span class="txt"><i class="tm" style="background:${col}"></i>${esc(p.text)}</span>
    <span class="ps num">${p.awayScore != null ? esc(p.awayScore) + '–' + esc(p.homeScore) : ''}</span></div>`;
}
let playFilter = { period: 'all', scoring: false };
function playsTab(s, g) {
  const periods = [...new Set((s.plays || []).map(p => p.period?.number).filter(Boolean))];
  let plays = (s.plays || []).slice().reverse();
  if (playFilter.period !== 'all') plays = plays.filter(p => String(p.period?.number) === playFilter.period);
  if (playFilter.scoring) plays = plays.filter(p => p.scoringPlay);
  return `<section class="card box"><div class="filters">
      <button class="btn ${playFilter.period === 'all' ? 'on' : ''}" data-p="all">All</button>
      ${periods.map(n => `<button class="btn ${playFilter.period === String(n) ? 'on' : ''}" data-p="${n}">${n <= 4 ? 'Q' + n : 'OT' + (n - 4)}</button>`).join('')}
      <button class="btn ${playFilter.scoring ? 'on' : ''}" data-s="1">Scoring only</button></div>
    <div class="plays">${plays.slice(0, 400).map(p => playRow(p, g)).join('') || '<p class="empty">No plays match.</p>'}</div></section>`;
}
function wirePlays(el, s, g) {
  el.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { playFilter.period = b.dataset.p; el.innerHTML = playsTab(s, g); wirePlays(el, s, g); });
  el.querySelector('[data-s]').onclick = () => { playFilter.scoring = !playFilter.scoring; el.innerHTML = playsTab(s, g); wirePlays(el, s, g); };
}

function drawWinProb(s, g) {
  const svg = document.getElementById('wp');
  if (!svg) return;
  const wp = s.winprobability.map(w => w.homeWinPercentage);
  const draw = () => {
    const W = svg.clientWidth || 600, H = 180, pad = 4;
    const x = i => pad + (i / (wp.length - 1)) * (W - 2 * pad);
    const y = v => pad + (1 - v) * (H - 2 * pad);
    const line = wp.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const ch = hex(g.home.team?.color), ca = hex(g.away.team?.color);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = `<defs><clipPath id="top"><rect x="0" y="0" width="${W}" height="${y(0.5)}"/></clipPath><clipPath id="bot"><rect x="0" y="${y(0.5)}" width="${W}" height="${H}"/></clipPath></defs>
      <path d="${line}L${x(wp.length - 1)},${y(0.5)}L${x(0)},${y(0.5)}Z" fill="${ch}" opacity=".25" clip-path="url(#top)"/>
      <path d="${line}L${x(wp.length - 1)},${y(0.5)}L${x(0)},${y(0.5)}Z" fill="${ca}" opacity=".25" clip-path="url(#bot)"/>
      <line x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}" stroke="currentColor" opacity=".25" stroke-dasharray="3 4"/>
      <path d="${line}" fill="none" stroke="currentColor" stroke-width="2"/>
      <text x="${pad + 2}" y="14" font-size="12" fill="currentColor" opacity=".7">${esc(g.home.team?.abbreviation)}</text>
      <text x="${pad + 2}" y="${H - 6}" font-size="12" fill="currentColor" opacity=".7">${esc(g.away.team?.abbreviation)}</text>`;
  };
  const last = wp[wp.length - 1];
  const fav = last >= 0.5 ? g.home.team : g.away.team;
  document.getElementById('wp-now').textContent = g.state === 'post'
    ? `How the odds swung through the game.`
    : `${fav?.shortDisplayName || fav?.abbreviation}: ${Math.round(Math.max(last, 1 - last) * 100)}% chance to win`;
  draw();
  const wpObserver = new ResizeObserver(draw);
  wpObserver.observe(svg);
}

// ------------------------------------------------------------------ view: standings
function stat(entry, ...keys) {
  const ks = keys.map(k => k.toLowerCase());
  const s = (entry.stats || []).find(x => [x.name, x.type, x.abbreviation, x.shortDisplayName].some(v => v && ks.includes(String(v).toLowerCase())));
  return s ? (s.displayValue ?? s.summary ?? s.value) : '';
}
async function viewStandings() {
  const token = ++renderToken;
  $main.innerHTML = '<h1>Standings</h1><p class="loading">Loading standings…</p>';
  let d;
  try { d = await api.standings(); }
  catch (e) { if (token === renderToken) showError(e.message, viewStandings); return; }
  if (token !== renderToken) return;
  const fav = follows();
  const confs = d.children || [];
  const season = d.seasons?.[0]?.displayName || '';
  $main.innerHTML = `<h1>Standings</h1>${season ? `<p class="muted" style="margin-top:-8px">${esc(season)} regular season</p>` : ''}
  <div class="cols">${confs.map(c => {
    const entries = (c.standings?.entries || []).slice().sort((a, b) => (+stat(a, 'playoffSeed') || 99) - (+stat(b, 'playoffSeed') || 99));
    return `<section class="card box"><h2>${esc(c.name)}</h2><div class="scroll"><table class="tbl st-tbl">
      <thead><tr><th>#</th><th style="text-align:left">Team</th><th>W</th><th>L</th><th>PCT</th><th>GB</th><th>L10</th><th>Strk</th></tr></thead>
      <tbody>${entries.map((e, i) => {
        const seed = +stat(e, 'playoffSeed') || i + 1;
        const t = e.team || {};
        return `<tr><td><span class="seed ${seed <= 6 ? 'po' : seed <= 10 ? 'pi' : ''}">${seed}</span></td>
          <td style="position:static"><a class="pname" href="#team-${esc(t.id)}">${teamLogo(t)}<span>${esc(t.shortDisplayName || t.displayName)}${fav.has(String(t.id)) ? ' <span style="color:var(--accent)">★</span>' : ''}</span></a></td>
          <td class="num">${esc(stat(e, 'wins'))}</td><td class="num">${esc(stat(e, 'losses'))}</td><td class="num">${esc(stat(e, 'winPercent', 'PCT'))}</td>
          <td class="num">${esc(stat(e, 'gamesBehind', 'GB'))}</td><td class="num">${esc(stat(e, 'Last Ten Games', 'lasttengames', 'L10'))}</td><td class="num">${esc(stat(e, 'streak', 'STRK'))}</td></tr>`;
      }).join('')}</tbody></table></div></section>`;
  }).join('')}</div>
  <div class="legend"><span><i style="background:var(--playoff)"></i>Playoff spot (1–6)</span><span><i style="background:var(--playin)"></i>Play-in (7–10)</span></div>`;
}

// ------------------------------------------------------------------ view: team
async function viewTeam(id) {
  const token = ++renderToken;
  $main.innerHTML = '<p class="loading">Loading team…</p>';
  let t, sched, roster;
  try { [t, sched, roster] = await Promise.all([api.team(id), api.schedule(id).catch(() => null), api.roster(id).catch(() => null)]); }
  catch (e) { if (token === renderToken) showError(e.message, () => viewTeam(id)); return; }
  if (token !== renderToken) return;
  const team = t.team || {};
  const record = team.record?.items?.find(r => r.type === 'total')?.summary || team.record?.items?.[0]?.summary || '';
  const evs = (sched?.events || []).map(e => ({ e, g: game(e) }));
  const past = evs.filter(x => x.g.state === 'post').slice(-5).reverse();
  const next = evs.filter(x => x.g.state !== 'post').slice(0, 5);
  const fav = follows();
  const on = fav.has(String(id));
  const row = ({ g }) => {
    const me = String(g.home.team?.id) === String(id) ? g.home : g.away;
    const opp = me === g.home ? g.away : g.home;
    const res = g.state === 'post' ? (me.winner ? '<span class="res w">W</span>' : '<span class="res l">L</span>') : '';
    return `<a class="g" href="#game-${esc(g.id)}"><div class="st">${esc(shortDateFmt.format(g.date))}</div>
      <div class="t">${teamLogo(opp.team)}<span class="nm">${me === g.home ? 'vs' : '@'} ${esc(opp.team?.shortDisplayName || opp.team?.displayName)}</span></div>
      <div class="sc score" style="display:block">${g.state === 'post' ? `${res} ${esc(scoreOf(me.score))}–${esc(scoreOf(opp.score))}` : `<span class="muted small" style="font-family:Barlow">${esc(timeFmt.format(g.date))}</span>`}</div></a>`;
  };
  const players = (roster?.athletes || []).flatMap(a => a.items || [a]);
  $main.innerHTML = `<a class="back" href="javascript:history.back()">‹ Back</a>
    <section class="card thero" style="background:${hex(team.color)}">${teamLogo(team, 'big')}
      <div><h1>${esc(team.displayName)}</h1><div class="muted">${esc(record)}${team.standingSummary ? ' · ' + esc(team.standingSummary) : ''}</div></div>
      <button class="star ${on ? 'on' : ''}" id="fav" aria-pressed="${on}" aria-label="${on ? 'Unfollow' : 'Follow'} team" title="${on ? 'Unfollow' : 'Follow'}">${STAR}</button></section>
    <div class="cols" style="margin-top:14px">
      <section class="group sched"><h2>Upcoming</h2><div class="list">${next.map(row).join('') || '<p class="empty">No upcoming games listed.</p>'}</div></section>
      <section class="group sched"><h2>Recent results</h2><div class="list">${past.map(row).join('') || '<p class="empty">No results yet.</p>'}</div></section>
    </div>
    ${players.length ? `<section class="card box"><h2>Roster</h2><div class="scroll"><table class="tbl">
      <thead><tr><th>Player</th><th>No.</th><th>Pos</th><th>Ht</th><th>Age</th></tr></thead>
      <tbody>${players.map(p => `<tr><td><span class="pname">${headshot(p)}<span>${esc(p.displayName)}${(p.injuries || []).length ? ` <small style="color:var(--live)">${esc(p.injuries[0].status || 'Injured')}</small>` : ''}</span></span></td>
        <td class="num">${esc(p.jersey)}</td><td>${esc(p.position?.abbreviation)}</td><td>${esc(p.displayHeight)}</td><td class="num">${esc(p.age)}</td></tr>`).join('')}</tbody></table></div></section>` : ''}`;
  document.getElementById('fav').onclick = () => { toggleFollow(id); viewTeam(id); };
}

// ------------------------------------------------------------------ view: news
async function viewNews() {
  const token = ++renderToken;
  $main.innerHTML = '<h1>News</h1><p class="loading">Loading news…</p>';
  let d;
  try { d = await api.news(); }
  catch (e) { if (token === renderToken) showError(e.message, viewNews); return; }
  if (token !== renderToken) return;
  const arts = (d.articles || []).filter(a => a.headline);
  $main.innerHTML = `<h1>News</h1><div class="news">${arts.map(a => {
    const img = a.images?.[0]?.url;
    const href = a.links?.web?.href || '#news';
    const when = a.published ? shortDateFmt.format(new Date(a.published)) : '';
    return `<a class="card art" href="${esc(href)}" target="_blank" rel="noopener">${img && !DEMO ? `<img src="${esc(img)}" alt="" loading="lazy">` : ''}
      <div><h3>${esc(a.headline)}</h3><p>${esc(a.description || '')}</p><p class="small" style="margin-top:8px">${esc(when)}</p></div></a>`;
  }).join('') || '<p class="empty">No news right now.</p>'}</div>`;
}

// ------------------------------------------------------------------ view: following
async function viewFollowing() {
  const token = ++renderToken;
  $main.innerHTML = '<h1>Following</h1><p class="loading">Loading teams…</p>';
  let d;
  try { d = await api.teams(); }
  catch (e) { if (token === renderToken) showError(e.message, viewFollowing); return; }
  if (token !== renderToken) return;
  const teams = (d.sports?.[0]?.leagues?.[0]?.teams || []).map(x => x.team).sort((a, b) => a.displayName.localeCompare(b.displayName));
  const draw = () => {
    const fav = follows();
    $main.innerHTML = `<h1>Following</h1>
      <p class="muted" style="margin-top:-6px">Pick your teams. Their games are pinned to the top of the Games page. Saved in this browser.</p>
      ${fav.size ? `<div class="filters">${teams.filter(t => fav.has(String(t.id))).map(t => `<a class="btn" href="#team-${esc(t.id)}">${esc(t.shortDisplayName)} ›</a>`).join('')}</div>` : ''}
      <div class="teamgrid">${teams.map(t => `<button class="tpick ${fav.has(String(t.id)) ? 'on' : ''}" data-id="${esc(t.id)}" aria-pressed="${fav.has(String(t.id))}">
        ${teamLogo(t)}<span>${esc(t.displayName)}</span>${fav.has(String(t.id)) ? '<span style="margin-left:auto;color:var(--accent)">★</span>' : ''}</button>`).join('')}</div>`;
    $main.querySelectorAll('.tpick').forEach(b => b.onclick = () => { toggleFollow(b.dataset.id); draw(); });
  };
  draw();
}

// ------------------------------------------------------------------ start
if (DEMO) document.getElementById('demo-banner').hidden = false;
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && refreshTimer) route(); });
route();
}

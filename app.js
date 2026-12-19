/* Courtside — NBA, NFL and NBL scores app. Plain JavaScript, no build step.
 * Data: ESPN's public JSON endpoints, fetched in the browser.
 * Add ?demo=1 to the URL to use the sample data in /demo instead, and ?league=nfl or ?league=nbl to pick a league.
 */
{
const DEMO = new URLSearchParams(location.search).has('demo');
const LEAGUES = {
  nba: { key: 'nba', name: 'NBA', path: 'basketball/nba', teams: 30, seeds: 6, playIn: 10, start: 'Tip-off', recent: 10, pace: true,
         searchRe: /nba|basketball/i, example: '“Curry” or “Celtics”' },
  nfl: { key: 'nfl', name: 'NFL', path: 'football/nfl', teams: 32, seeds: 7, playIn: 0, start: 'Kick-off', recent: 5, pace: false,
         searchRe: /^nfl$/i, example: '“Mahomes” or “Eagles”' },
  nbl: { key: 'nbl', name: 'NBL', path: 'basketball/nbl', teams: 10, seeds: 2, playIn: 6, start: 'Tip-off', recent: 5, pace: true,
         searchRe: /nbl/i, example: '“Kings” or “Breakers”', poLabel: 'Straight to semi-finals', piLabel: 'Play-in' },
  epl: { key: 'epl', name: 'Premier League', short: 'EPL', path: 'soccer/eng.1', teams: 20, seeds: 4, playIn: 0, start: 'Kick-off', recent: 5,
         pace: false, soccer: true, searchRe: /soccer|eng\.1/i, example: '“Saka” or “Arsenal”' },
  ucl: { key: 'ucl', name: 'Champions League', short: 'UCL', path: 'soccer/uefa.champions', teams: 36, seeds: 8, playIn: 24, start: 'Kick-off',
         recent: 5, pace: false, soccer: true, searchRe: /soccer|uefa/i, example: '“Mbappé” or “Real Madrid”' },
  alm: { key: 'alm', name: 'A-League', short: 'ALM', path: 'soccer/aus.1', teams: 12, seeds: 6, playIn: 0, start: 'Kick-off', recent: 5,
         pace: false, soccer: true, searchRe: /soccer|aus\.1/i, example: '“Sydney FC” or “Wanderers”',
         // ESPN doesn't mark the finals places for the A-League, so they're set here
         zones: [[1, 2, '#81D6AC', 'Finals – straight to semi-finals'], [3, 6, '#B2D7F5', 'Finals – elimination final']] },
};
const savedLeague = (() => { try { return localStorage.getItem('courtside.league'); } catch { return null; } })();
const LG = LEAGUES[new URLSearchParams(location.search).get('league')] || LEAGUES[savedLeague] || LEAGUES.nba;
try { localStorage.setItem('courtside.league', LG.key); } catch {}
const NFL = LG.key === 'nfl';
const SOC = !!LG.soccer;  // football (soccer): draws, goals, match minutes, home team listed first
const lgPrefix = LG.key === 'nba' ? '' : LG.key + '/';  // NBA keeps the original demo folder and storage keys
const SITE = `https://site.api.espn.com/apis/site/v2/sports/${LG.path}`;
const STANDINGS = `https://site.api.espn.com/apis/v2/sports/${LG.path}/standings`;
const ATH = `https://site.web.api.espn.com/apis/common/v3/sports/${LG.path}/athletes`;
const SEARCH = 'https://site.web.api.espn.com/apis/common/v3/search';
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
// When both teams wear similar colours (Arsenal v Brentford are both red), use grey for the second team so bars stay readable.
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const clash = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) < 90; };
const pairColors = (c1, c2) => { const a = hex(c1), b = hex(c2); return [a, clash(a, b) ? '#9aa3b5' : b]; };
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
const PROXY = String(window.COURTSIDE_PROXY || '').trim().replace(/\/+$/, '');
// ESPN requests go through the Cloudflare Worker set in config.js (if any).
const viaProxy = url => PROXY && /^https:\/\/site(\.web)?\.api\.espn\.com\//.test(url) ? `${PROXY}/${url.slice(8)}` : url;
async function getJSON(url, { maxAge = 15000 } = {}) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.t < maxAge) return hit.data;
  let res;
  try { res = await fetch(viaProxy(url), { cache: 'no-store' }); }
  catch (e) {
    throw new Error(PROXY ? `Couldn't reach the data proxy (${e.message})`
      : `ESPN blocked the request (${e.message}). Set up the Cloudflare Worker and add its address to config.js`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  cache.set(url, { t: Date.now(), data });
  return data;
}
function demoPath(kind, arg = '') {
  return `demo/${lgPrefix}${kind}${arg ? '_' + arg : ''}.json`;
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
  athlete: id => DEMO ? Promise.reject(new Error('demo')) : getJSON(`${ATH}/${id}`, { maxAge: 3600000 }),
  gamelog: (id, season) => DEMO ? getJSON(demoPath('gamelog')) : getJSON(`${ATH}/${id}/gamelog${season ? '?season=' + season : ''}`, { maxAge: 120000 }),
  athleteStats: id => DEMO ? getJSON(demoPath('athlete_stats')) : getJSON(`${ATH}/${id}/stats`, { maxAge: 3600000 }),
  teamStats: id => DEMO ? getJSON(demoPath('team_stats')) : getJSON(`${SITE}/teams/${id}/statistics`, { maxAge: 600000 }),
  search: q => DEMO ? Promise.resolve({ items: [] }) : getJSON(`${SEARCH}?query=${encodeURIComponent(q)}&limit=25`, { maxAge: 600000 }),
};

// Games for one local calendar day. ESPN groups games by US Eastern date,
// so fetch every Eastern date that overlaps the local day, then filter.
const demoDates = {};
async function gamesOnLocalDay(day) {
  if (DEMO) {  // sample games always land on "today" in the visitor's time zone
    if (!sameDay(day, new Date())) return [];
    const b = await getJSON(demoPath('scoreboard'));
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
const skey = k => 'courtside.' + (LG.key === 'nba' ? '' : LG.key + '.') + k;  // NBA keeps its original keys
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(skey(k))) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(skey(k), JSON.stringify(v)); } catch {} },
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
  [/^#standings-ranks(?:-(off|def|net))?$/, m => viewRanks(m[1] || 'net')],
  [/^#team-(\d+)$/, m => viewTeam(m[1], 'overview')],
  [/^#news$/, () => viewNews()],
  [/^#search$/, () => viewSearch()],
  [/^#player-(\d+)$/, m => viewPlayer(m[1])],
  [/^#team-(\d+)-(overview|schedule|stats|roster)$/, m => viewTeam(m[1], m[2])],
  [/^#following$/, () => viewFollowing()],
];
function route() {
  clearTimeout(refreshTimer);
  const h = location.hash;
  const section = h.startsWith('#standings') ? 'standings' : h.startsWith('#news') ? 'news' : h.startsWith('#following') ? 'following'
    : h.startsWith('#search') || h.startsWith('#player') ? 'search' : 'games';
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
  const perf = SOC ? (g.state !== 'pre' ? scorers(g) : '') : post ? topPerformer(g) : '';
  const tv = g.state === 'pre' && g.tv ? `<br><span class="muted">${esc(g.tv)}</span>` : '';
  const team = (c, lose) => `<div class="t ${lose ? 'lose' : ''}">${teamLogo(c.team)}<span class="nm">${esc(c.team?.shortDisplayName || c.team?.displayName)}</span><span class="rec">${esc(rec(c))}</span></div>`;
  return `<a class="g" href="#game-${esc(g.id)}">
    <div class="st ${live ? 'live' : ''}">${live ? '<span class="dotlive"></span> ' : ''}${esc(statusText(g))}${tv}</div>
    <div>${SOC ? team(g.home, homeLose) + team(g.away, awayLose) : team(g.away, awayLose) + team(g.home, homeLose)}</div>
    <div class="sc score">${g.state === 'pre' ? '' : SOC
      ? `<span class="${homeLose ? 'lose' : ''}">${esc(scoreOf(g.home.score))}</span><span class="${awayLose ? 'lose' : ''}">${esc(scoreOf(g.away.score))}</span>`
      : `<span class="${awayLose ? 'lose' : ''}">${esc(scoreOf(g.away.score))}</span><span class="${homeLose ? 'lose' : ''}">${esc(scoreOf(g.home.score))}</span>`}</div>
    <span class="star ${starred ? 'on' : ''}" aria-label="${starred ? 'Following a team in this game' : ''}">${starred ? STAR : ''}</span>
    ${perf}
  </a>`;
}
// Goal scorers from the scoreboard's match events, home side first.
function scorers(g) {
  const goals = (g.comp.details || []).filter(d => d.scoringPlay);
  if (!goals.length) return '';
  const side = c => goals.filter(d => String(d.team?.id) === String(c.team?.id)).map(d => {
    const who = d.athletesInvolved?.[0]; const nm = who?.shortName || who?.displayName || '';
    return `${esc(nm.split(' ').slice(-1)[0] || nm)} ${esc(d.clock?.displayValue || '')}${d.penaltyKick ? ' (P)' : ''}${d.ownGoal ? ' (OG)' : ''}`;
  }).join(', ');
  const parts = [[g.home, side(g.home)], [g.away, side(g.away)]].filter(x => x[1]).map(([c, t]) => `${esc(c.team?.abbreviation)}: ${t}`);
  return parts.length ? `<div class="perf">⚽ ${parts.join(' · ')}</div>` : '';
}
const yds = v => parseFloat(String(v || '').match(/([\d,]+)\s*YDS/i)?.[1]?.replace(/,/g, '')) || 0;
function topPerformer(g) {
  const cs = g.comp.competitors || [];
  if (NFL) {
    const x = cs.flatMap(c => (c.leaders || []).filter(l => /passing/i.test(l.name || '')).map(l => ({ l: l.leaders?.[0], team: c.team?.abbreviation })))
      .concat((g.comp.leaders || []).filter(l => /passing/i.test(l.name || '')).map(l => ({ l: l.leaders?.[0], team: l.leaders?.[0]?.team?.abbreviation || '' })))
      .filter(x => x.l).sort((a, b) => yds(b.l.displayValue) - yds(a.l.displayValue))[0];
    return x ? `<div class="perf">Top passer: ${esc(x.l.athlete?.shortName || x.l.athlete?.displayName)}${x.team ? ` (${esc(x.team)})` : ''} ${esc(x.l.displayValue)}</div>` : '';
  }
  const leader = cs.flatMap(c => (c.leaders || []).filter(l => l.name === 'points' || l.name === 'pointsPerGame')
    .map(l => ({ l: l.leaders?.[0], team: c.team?.abbreviation }))).filter(x => x.l)
    .sort((a, b) => parseFloat(b.l.displayValue) - parseFloat(a.l.displayValue))[0];
  return leader ? `<div class="perf">Top scorer: ${esc(leader.l.athlete?.shortName || leader.l.athlete?.displayName)} (${esc(leader.team)}) ${esc(parseFloat(leader.l.displayValue))} pts</div>` : '';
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
    : `<p class="empty">${liveOnly ? 'No games are live right now.' : `No ${LG.name} games on this day.`}</p>`;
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
  if (!(s.plays || []).length && s.drives) {  // NFL summaries group plays into drives
    const ds = [...(s.drives.previous || []), ...(s.drives.current ? [s.drives.current] : [])], seen = new Set();
    s.plays = ds.flatMap(d => (d.plays || []).map(p => ({ ...p, team: p.team || d.team }))).filter(p => !seen.has(p.id) && seen.add(p.id));
  }
  const hc = s.header?.competitions?.[0] || {};
  const g = game({ id, date: (DEMO && demoDates[id]) || hc.date, competitions: [{ ...hc, date: (DEMO && demoDates[id]) || hc.date }] });
  lastSummary = { s, g };
  g.venue = s.gameInfo?.venue?.fullName || g.venue;
  const { home, away } = g;
  const tabs = [['summary', 'Summary']];
  if (SOC && (s.rosters || []).some(r => (r.roster || []).length)) tabs.push(['lineups', 'Lineups']);
  if (SOC && (s.commentary || []).length) tabs.push(['commentary', 'Commentary']);
  if ((s.boxscore?.players || []).length) tabs.push(['box', 'Box score']);
  if ((s.plays || []).length) tabs.push(['plays', 'Play-by-play']);
  if ((s.boxscore?.teams || []).some(t => (t.statistics || []).length)) tabs.push(['stats', 'Team stats']);
  if (!tabs.some(t => t[0] === gameTab)) gameTab = 'summary';

  const sc = c => g.state === 'pre' ? '' : esc(scoreOf(c.score));
  const ls = !SOC && (home.linescores || []).length ? `<div class="scroll"><table class="linescore num">
      <tr><th></th>${home.linescores.map((_, i) => `<th>${i < 4 ? 'Q' + (i + 1) : 'OT' + (i > 4 ? i - 3 : '')}</th>`).join('')}<th>T</th></tr>
      ${[away, home].map(c => `<tr><td>${esc(c.team?.abbreviation)}</td>${(c.linescores || []).map(q => `<td>${esc(q.displayValue ?? q.value)}</td>`).join('')}<td>${sc(c)}</td></tr>`).join('')}
    </table></div>` : '';
  const live = g.state === 'in';
  const att = s.gameInfo?.attendance ? ` · Attendance ${Number(s.gameInfo.attendance).toLocaleString()}` : '';
  $main.innerHTML = `<a class="back" href="${history.length > 1 ? 'javascript:history.back()' : '#day-' + ymd(g.date)}">‹ Back</a>
  <section class="card hero">
    <div class="stripe" style="background:linear-gradient(90deg, ${(SOC ? pairColors(home.team?.color, away.team?.color) : pairColors(away.team?.color, home.team?.color)).map((c, i) => `${c} ${i ? '50%' : '50%'}`).join(', ')})"></div>
    <div class="hero-in">${(() => {
      const [L, R] = SOC ? [home, away] : [away, home];  // football lists the home side first
      return `<div class="team"><a href="#team-${esc(L.team?.id)}">${teamLogo(L.team, 'big')}<span class="tn">${esc(L.team?.displayName)}</span></a><span class="muted small">${esc(rec(L))}</span></div>
      <div><div class="bigsc score">${g.state === 'pre' ? `<span class="num" style="font-size:.5em">${esc(timeFmt.format(g.date))}</span>` : `${sc(L)}<i>–</i>${sc(R)}`}</div>
        <div class="status ${live ? 'live' : ''}">${live ? '<span class="dotlive"></span> ' : ''}${esc(g.state === 'pre' ? longDayFmt.format(g.date) : g.detail)}</div></div>
      <div class="team"><a href="#team-${esc(R.team?.id)}">${teamLogo(R.team, 'big')}<span class="tn">${esc(R.team?.displayName)}</span></a><span class="muted small">${esc(rec(R))}</span></div>`;
    })()}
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
    if (gameTab === 'lineups') el.innerHTML = lineupsTab(s, g);
    if (gameTab === 'commentary') el.innerHTML = commentaryTab(s, g);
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
  if (SOC) return soccerSummary(s, g);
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
      const big = NFL ? (String(top.displayValue || '').match(/([\d,]+)\s*YDS/i)?.[1] || top.displayValue?.split(' ')[0]) : top.displayValue?.split(' ')[0];
      return `<a class="pl ${right ? 'right' : ''}" href="#player-${esc(top.athlete?.id)}">${headshot(top.athlete)}<div><b class="num">${esc(big)}</b><span>${esc(top.athlete?.shortName || top.athlete?.displayName)}</span>${NFL ? `<small class="muted">${esc(top.displayValue)}</small>` : ''}</div></a>`;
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
    out.push(`<section class="card box"><h2>Preview</h2><p class="muted">${LG.start} ${esc(longDayFmt.format(g.date))} at ${esc(timeFmt.format(g.date))}${g.venue ? ', ' + esc(g.venue) : ''}${g.tv ? '. On ' + esc(g.tv) : ''}.</p>
      ${inj.length ? `<h2 style="margin-top:12px">Injury report</h2>${inj.slice(0, 12).map(x => `<p class="small" style="margin:6px 0"><b>${esc(x.team)}</b> ${esc(x.i.athlete?.displayName)} · <span class="muted">${esc(x.i.status || x.i.type?.description || '')}</span></p>`).join('')}` : ''}</section>`);
  }
  return out.join('') || '<p class="empty">More details appear once the game starts.</p>';
}
const EV_ICON = t => /own goal/i.test(t) ? '⚽ OG' : /penalty - missed|penalty - saved/i.test(t) ? '✖ Pen' : /goal|penalty - scored/i.test(t) ? '⚽'
  : /red card|second yellow/i.test(t) ? '🟥' : /yellow/i.test(t) ? '🟨' : /substitution/i.test(t) ? '⇄' : '';
function soccerSummary(s, g) {
  const out = [];
  const evs = (s.keyEvents || []).filter(k => /goal|penalty|card/i.test(k.type?.text || ''));
  if (evs.length) {
    out.push(`<section class="card box"><h2>Goals &amp; cards</h2><div class="plays">${evs.map(k => {
      const tid = String(k.team?.id || ''), isHome = tid === String(g.home.team?.id);
      const [hc, ac] = pairColors(g.home.team?.color, g.away.team?.color);
      const col = isHome ? hc : tid === String(g.away.team?.id) ? ac : 'transparent';
      const who = (k.participants || []).map(x => x.athlete?.displayName).filter(Boolean);
      const t = k.type?.text || '';
      const goal = /goal|penalty - scored/i.test(t) && !/missed|saved/i.test(t);
      const label = who.length ? `${who[0]}${goal && who[1] ? ` (assist ${who[1]})` : ''}` : (k.text || t);
      return `<div class="play ${goal ? 'scoring' : ''}"><span class="clk num">${esc(k.clock?.displayValue || '')}</span>
        <span class="txt"><i class="tm" style="background:${col}"></i>${EV_ICON(t)} ${esc(label)} <span class="muted small">${esc(t)}</span></span><span class="ps"></span></div>`;
    }).join('')}</div></section>`);
  }
  const ts = keyStats(s);
  if (ts.length) out.push(`<section class="card box"><h2>Match stats</h2>${statBars(ts, g)}</section>`);
  if (g.state === 'pre') {
    const form = c => c.form ? `<b>${esc(c.team?.shortDisplayName || c.team?.displayName)}</b> <span class="num">${esc(c.form.split('').join(' '))}</span>` : '';
    const f = [form(g.home), form(g.away)].filter(Boolean);
    out.push(`<section class="card box"><h2>Preview</h2><p class="muted">${LG.start} ${esc(longDayFmt.format(g.date))} at ${esc(timeFmt.format(g.date))}${g.venue ? ', ' + esc(g.venue) : ''}${g.tv ? '. On ' + esc(g.tv) : ''}.</p>
      ${f.length ? `<p class="small" style="margin:8px 0 0">Recent form (latest last): ${f.join(' · ')}</p>` : ''}</section>`);
  }
  return out.join('') || '<p class="empty">More details appear once the match starts.</p>';
}
function lineupsTab(s, g) {
  const rs = (s.rosters || []).slice().sort((a, b) => (a.homeAway === 'home' ? -1 : 1) - (b.homeAway === 'home' ? -1 : 1));
  return rs.map(r => {
    const st = (p, n) => +((p.stats || []).find(x => x.name === n)?.value ?? (p.stats || []).find(x => x.name === n)?.displayValue ?? 0) || 0;
    const icons = p => [
      '⚽'.repeat(Math.min(st(p, 'totalGoals'), 5)), st(p, 'goalAssists') ? `<span class="muted">A${st(p, 'goalAssists') > 1 ? '×' + st(p, 'goalAssists') : ''}</span>` : '',
      st(p, 'redCards') ? '🟥' : st(p, 'yellowCards') ? '🟨' : '', p.subbedOut ? '<span class="muted">↓ off</span>' : '', p.subbedIn ? '<span class="muted">↑ on</span>' : '',
    ].filter(Boolean).join(' ');
    const row = p => `<tr><td class="num">${esc(p.jersey || '')}</td><td><a class="pname" href="#player-${esc(p.athlete?.id)}">${headshot(p.athlete)}<span>${esc(p.athlete?.displayName)} <small>${esc(p.position?.abbreviation || '')}</small></span></a></td>
      <td class="num">${st(p, 'totalShots') || ''}</td><td>${icons(p)}</td></tr>`;
    const starters = (r.roster || []).filter(p => p.starter), subsOn = (r.roster || []).filter(p => !p.starter && p.subbedIn), bench = (r.roster || []).filter(p => !p.starter && !p.subbedIn);
    return `<section class="card box"><h2 style="display:flex;gap:10px;align-items:center">${teamLogo(r.team)}${esc(r.team?.displayName)}${r.formation ? ` <span class="muted small">${esc(r.formation)}</span>` : ''}</h2>
      <div class="scroll"><table class="tbl"><thead><tr><th>#</th><th class="left">Starting XI</th><th>Shots</th><th></th></tr></thead><tbody>${starters.map(row).join('')}</tbody>
      ${subsOn.length ? `<thead><tr><th></th><th class="left">Came on</th><th></th><th></th></tr></thead><tbody>${subsOn.map(row).join('')}</tbody>` : ''}</table></div>
      ${bench.length ? `<p class="muted small" style="margin:8px 0 0">Unused: ${bench.map(p => esc(p.athlete?.displayName)).join(', ')}</p>` : ''}</section>`;
  }).join('') + '<p class="muted small">⚽ goal · A assist · 🟨 yellow · 🟥 red · ↓ subbed off · ↑ came on</p>';
}
function commentaryTab(s, g) {
  const cs = (s.commentary || []).slice().reverse().slice(0, 250);
  return `<section class="card box"><div class="plays">${cs.map(c => {
    const t = c.play?.type?.text || '';
    return `<div class="play ${/goal/i.test(t) && !/attempt/i.test(t) ? 'scoring' : ''}"><span class="clk num">${esc(c.time?.displayValue || '')}</span><span class="txt">${EV_ICON(t)} ${esc(c.text || '')}</span><span class="ps"></span></div>`;
  }).join('')}</div></section>`;
}
function keyStats(s) {
  const teams = s.boxscore?.teams || [];
  if (teams.length < 2) return [];
  if (SOC) return statRows(teams, [['possessionPct', 'Possession %'], ['totalShots', 'Shots'], ['shotsOnTarget', 'On target'], ['wonCorners', 'Corners'],
    ['accuratePasses', 'Accurate passes'], ['saves', 'Saves'], ['foulsCommitted', 'Fouls'], ['yellowCards', 'Yellow cards'], ['redCards', 'Red cards'], ['offsides', 'Offsides']]);
  const want = NFL ? [['totalYards', 'Total yards'], ['netPassingYards', 'Passing yards'], ['rushingYards', 'Rushing yards'], ['firstDowns', 'First downs'],
      ['thirdDownEff', '3rd down'], ['turnovers', 'Turnovers'], ['totalPenaltiesYards', 'Penalties'], ['possessionTime', 'Possession']]
    : [['fieldGoalPct', 'Field goal %'], ['threePointFieldGoalPct', '3-point %'], ['freeThrowPct', 'Free throw %'],
    ['totalRebounds', 'Rebounds'], ['assists', 'Assists'], ['turnovers', 'Turnovers'], ['pointsInPaint', 'Points in paint'], ['largestLead', 'Largest lead']];
  return statRows(teams, want);
}
function statRows(teams, want) {
  const find = (t, n) => (t.statistics || []).find(x => x.name === n);
  let away = teams.find(t => t.homeAway === 'away') || teams[0], home = teams.find(t => t.homeAway === 'home') || teams[1];
  if (SOC) [away, home] = [home, away];  // football: home on the left
  return want.map(([n, label]) => {
    const a = find(away, n), h = find(home, n);
    if (!a || !h) return null;
    return { label: label || a.label || n, a: a.displayValue, h: h.displayValue };
  }).filter(Boolean);
}
function statBars(rows, g) {
  let [ca, ch] = SOC ? pairColors(g.home.team?.color, g.away.team?.color) : pairColors(g.away.team?.color, g.home.team?.color);
  return rows.map(r => {
    const a = parseFloat(r.a) || 0, h = parseFloat(r.h) || 0, tot = a + h || 1;
    return `<div class="sbar"><span class="lab">${esc(r.label)}</span><span class="v num">${esc(r.a)}</span><span></span><span class="v r num">${esc(r.h)}</span>
      <div class="track"><i style="width:${(a / tot) * 100}%;background:${ca}"></i><i style="width:${(h / tot) * 100}%;background:${ch}"></i></div></div>`;
  }).join('');
}
function statsTab(s, g) {
  const teams = s.boxscore?.teams || [];
  const names = (teams[0]?.statistics || []).map(x => [x.name, x.label]);
  return `<section class="card box"><div style="display:flex;justify-content:space-between;margin-bottom:6px"><b>${esc((SOC ? g.home : g.away).team?.abbreviation)}</b><b>${esc((SOC ? g.away : g.home).team?.abbreviation)}</b></div>${statBars(statRows(teams, names), g)}</section>`;
}

let boxSort = null;
let lastSummary = {};
function boxTab(s, g) {
  return (s.boxscore?.players || []).map((p, ti) => {
    const cats = (p.statistics || []).filter(st => (st.athletes || []).length);
    const tables = cats.map((st, ci) => {
      const key = `${ti}-${ci}`;
      const labels = st.labels || st.names || [];
      const ath = (st.athletes || []).slice();
      const played = ath.filter(a => !a.didNotPlay && (a.stats || []).length);
      const dnp = ath.filter(a => a.didNotPlay || !(a.stats || []).length);
      if (boxSort && boxSort.key === key) {
        const i = boxSort.col;
        played.sort((a, b) => (parseFloat(b.stats[i]) || 0) - (parseFloat(a.stats[i]) || 0));
      }
      const row = a => `<tr><td><a class="pname" href="#player-${esc(a.athlete?.id)}">${headshot(a.athlete)}<span>${esc(a.athlete?.shortName || a.athlete?.displayName)} <small>${esc(a.athlete?.position?.abbreviation || '')}${a.starter ? ' · S' : ''}</small></span></a></td>${(a.stats || []).map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>`;
      const catName = String(st.text || st.displayName || st.name || '').replace(p.team?.shortDisplayName || p.team?.name || '\u0000', '').trim();
      const title = cats.length > 1 ? `<h3 class="boxcat">${esc(catName.charAt(0).toUpperCase() + catName.slice(1))}</h3>` : '';
      return `${title}<div class="scroll"><table class="tbl" data-key="${key}"><thead><tr><th>Player</th>${labels.map((l, i) => `<th data-col="${i}" class="${boxSort && boxSort.key === key && boxSort.col === i ? 'sorted' : ''}" title="Sort">${esc(l)}</th>`).join('')}</tr></thead>
      <tbody>${played.map(row).join('')}
      ${(st.totals || []).some(v => v !== '' && v != null) ? `<tr class="tot"><td>Team</td>${st.totals.map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>` : ''}
      ${dnp.map(a => `<tr><td><span class="pname">${headshot(a.athlete)}<span>${esc(a.athlete?.shortName || a.athlete?.displayName)}</span></span></td><td class="dnp" colspan="${labels.length}">${esc(a.reason || 'Did not play')}</td></tr>`).join('')}
      </tbody></table></div>`;
    }).join('');
    return `<section class="card box"><h2 style="display:flex;gap:10px;align-items:center">${teamLogo(p.team)}${esc(p.team?.displayName)}</h2>${tables}</section>`;
  }).join('') + `<p class="muted small">Tap a column heading to sort.${NFL ? '' : ' S = starter.'}</p>`;
}
function wireSort(el) {
  el.querySelectorAll('th[data-col]').forEach(th => th.onclick = () => {
    const key = th.closest('table').dataset.key, col = +th.dataset.col;
    boxSort = boxSort && boxSort.key === key && boxSort.col === col ? null : { key, col };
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
// Leaf groups that hold entries, wherever ESPN nests them (conference, or conference -> division).
function standGroups(d) {
  const out = [];
  const walk = n => {
    if ((n?.standings?.entries || []).length) out.push({ name: n.name || n.abbreviation || '', entries: n.standings.entries });
    (n?.children || []).forEach(walk);
  };
  walk(d);  // single-table leagues like the NBL put the entries at the top level, with no children
  return out;
}
const seedOf = e => +stat(e, 'playoffSeed') || +stat(e, 'rank') || 99;  // football tables use "rank"
const allEntries = d => standGroups(d).flatMap(g => g.entries);
async function viewStandings() {
  const token = ++renderToken;
  $main.innerHTML = '<h1>Standings</h1><p class="loading">Loading standings…</p>';
  let d;
  try { d = await api.standings(); }
  catch (e) { if (token === renderToken) showError(e.message, viewStandings); return; }
  if (token !== renderToken) return;
  const fav = follows();
  const groups = standGroups(d);
  const season = d.seasons?.[0]?.displayName || d.standings?.seasonDisplayName || d.children?.[0]?.standings?.seasonDisplayName || '';
  const cols = SOC
    ? [['P', 'gamesPlayed', 'GP'], ['W', 'wins'], ['D', 'ties'], ['L', 'losses'], ['GF', 'pointsFor'], ['GA', 'pointsAgainst'], ['GD', 'pointDifferential'], ['Pts', 'points']]
    : NFL
    ? [['W', 'wins'], ['L', 'losses'], ['T', 'ties'], ['PCT', 'winPercent', 'PCT'], ['PF', 'pointsFor', 'PF'], ['PA', 'pointsAgainst', 'PA'], ['DIFF', 'differential', 'DIFF'], ['Strk', 'streak', 'STRK']]
    : LG.key === 'nbl'
    ? [['W', 'wins'], ['L', 'losses'], ['PCT', 'winPercent', 'PCT'], ['GB', 'gamesBehind', 'GB'], ['PPG', 'avgPointsFor', 'PPG'], ['OPP', 'avgPointsAgainst', 'OPP PPG'], ['DIFF', 'differential', 'DIFF'], ['Strk', 'streak', 'STRK']]
    : [['W', 'wins'], ['L', 'losses'], ['PCT', 'winPercent', 'PCT'], ['GB', 'gamesBehind', 'GB'], ['L10', 'Last Ten Games', 'lasttengames', 'L10'], ['Strk', 'streak', 'STRK']];
  const seedCls = n => n <= LG.seeds ? 'po' : LG.playIn && n <= LG.playIn ? 'pi' : '';
  const fixedZones = (LG.zones || []).map(([lo, hi, color, description], k) => ({ lo, hi, color, description, rank: k }));
  const zoneFor = (e, seed) => e.note?.color ? e.note : fixedZones.find(z => seed >= z.lo && seed <= z.hi);
  const zones = !SOC ? [] : fixedZones.length && !groups.some(c => c.entries.some(e => e.note?.color)) ? fixedZones
    : [...new Map(groups.flatMap(c => c.entries).filter(e => e.note?.description).map(e => [e.note.description, e.note])).values()]
    .sort((a, b) => (a.rank || 0) - (b.rank || 0));
  $main.innerHTML = `<h1>${SOC ? 'Table' : 'Standings'}</h1>${season ? `<p class="muted" style="margin-top:-8px">${esc(season)}${SOC ? '' : ' regular season'}</p>` : ''}
  ${standTabs('table')}
  <div class="cols">${groups.map(c => {
    const entries = c.entries.slice().sort((a, b) => seedOf(a) - seedOf(b));
    return `<section class="card box"><h2>${esc(c.name)}</h2><div class="scroll"><table class="tbl st-tbl">
      <thead><tr><th>#</th><th style="text-align:left">Team</th>${cols.map(x => `<th>${x[0]}</th>`).join('')}</tr></thead>
      <tbody>${entries.map((e, i) => {
        const seed = seedOf(e) < 99 ? seedOf(e) : i + 1;
        const t = e.team || {};
        const z = SOC ? zoneFor(e, seed) : null;
        const zone = z ? ` style="background:${esc(z.color)};color:#0b0f1a" title="${esc(z.description || '')}"` : '';
        return `<tr><td><span class="seed ${SOC ? '' : seedCls(seed)}"${zone}>${seed}</span></td>
          <td style="position:static"><a class="pname" href="#team-${esc(t.id)}">${teamLogo(t)}<span>${esc(t.shortDisplayName || t.displayName)}${fav.has(String(t.id)) ? ' <span style="color:var(--accent)">★</span>' : ''}</span></a></td>
          ${cols.map(x => `<td class="num">${esc(stat(e, ...x.slice(1)))}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div></section>`;
  }).join('') || '<p class="empty">Standings are not available right now.</p>'}</div>
  ${SOC ? `<div class="legend">${zones.map(z => `<span><i style="background:${esc(z.color)}"></i>${esc(z.description)}</span>`).join('')}</div>` : `<div class="legend"><span><i style="background:var(--playoff)"></i>${LG.poLabel || 'Playoff spot'} (1–${LG.seeds})</span>${LG.playIn ? `<span><i style="background:var(--playin)"></i>${LG.piLabel || 'Play-in'} (${LG.seeds + 1}–${LG.playIn})</span>` : ''}
    ${NFL ? '<span class="muted">Number = seed in the conference</span>' : ''}</div>`}`;
}

const standTabs = on => `<div class="subtabs" role="tablist">${[['table', 'Table', '#standings'], ['ranks', SOC ? 'Attack & defence' : 'Offence & defence', '#standings-ranks']]
  .map(([k, l, h]) => `<a class="btn ${k === on ? 'on' : ''}" href="${h}" role="tab" aria-selected="${k === on}">${l}</a>`).join('')}</div>`;
async function viewRanks(sortKey) {
  const token = ++renderToken;
  $main.innerHTML = `<h1>${SOC ? 'Table' : 'Standings'}</h1>${standTabs('ranks')}<p class="loading">Loading rankings…</p>`;
  let m;
  try { m = await leagueRanks(await api.standings().catch(() => null)); }
  catch (e) { m = null; }
  if (token !== renderToken) return;
  if (!m) { showError('Team scoring numbers are not available right now.', () => viewRanks(sortKey)); return; }
  const key = { off: 'ppg', def: 'opp', net: 'net' }[sortKey];
  const rows = m._list.slice().sort((a, b) => a[key + 'Rank'] - b[key + 'Rank']);
  const fav = follows(), n = m._n;
  const cell = (val, rank) => { const t = rankTier(rank, n);
    return `<td class="num rk">${val}<span class="chip ${t.k}">${ord(rank)}</span></td>`; };
  const th = (k, label) => `<th class="num"><a class="sortlink ${k === sortKey ? 'on' : ''}" href="#standings-ranks-${k}">${label}${k === sortKey ? ' ▾' : ''}</a></th>`;
  $main.innerHTML = `<h1>${SOC ? 'Table' : 'Standings'}</h1>${standTabs('ranks')}
    <section class="card box"><h2>${SOC ? 'Attack' : 'Offence'} &amp; defence rankings</h2>
    <p class="muted small" style="margin:4px 0 12px">${SOC ? 'Attack' : 'Offence'} = ${UNIT} scored per game. Defence = ${UNIT} ${SOC ? 'conceded' : 'allowed'} per game (fewer is better). Net = the difference.
      Tap a heading to sort.${LG.pace ? ' Not adjusted for pace, so fast-paced teams score and allow a little more.' : ''}</p>
    <div class="scroll"><table class="tbl st-tbl rk-tbl">
      <thead><tr><th>#</th><th style="text-align:left">Team</th>${th('off', SOC ? 'Attack' : 'Offence')}${th('def', 'Defence')}${th('net', 'Net')}</tr></thead>
      <tbody>${rows.map((x, i) => `<tr><td class="num">${i + 1}</td>
        <td style="position:static"><a class="pname" href="#team-${esc(x.id)}">${teamLogo(x.team)}<span>${esc(x.team.shortDisplayName || x.team.name || x.team.displayName)}${fav.has(x.id) ? ' <span style="color:var(--accent)">★</span>' : ''}</span></a></td>
        ${cell(x.ppg.toFixed(DP), x.ppgRank)}${cell(x.opp.toFixed(DP), x.oppRank)}${cell(sign(x.net), x.netRank)}</tr>`).join('')}</tbody>
    </table></div></section>
    <div class="legend"><span><i class="chipdot easy"></i>Top ${tierSize(n)}</span><span><i class="chipdot mid"></i>Middle</span><span><i class="chipdot hard"></i>Bottom ${tierSize(n)}</span></div>`;
}

// ------------------------------------------------------------------ view: team
function winPctMap(standings) {
  const m = {};
  for (const e of allEntries(standings)) {
    const w = parseFloat(stat(e, 'wins')), l = parseFloat(stat(e, 'losses')), t = parseFloat(stat(e, 'ties')) || 0;
    let p = parseFloat(stat(e, 'winPercent', 'PCT'));
    if (!isFinite(p) && w + l + t > 0) p = (w + t / 2) / (w + l + t);
    if (isFinite(p)) m[String(e.team?.id)] = { pct: p, seed: seedOf(e), rec: `${w}-${l}` };
  }
  return m;
}
const fmtPct = p => (isFinite(p) ? p.toFixed(3).replace(/^0/, '') : '—');

// ---- offence / defence rankings (points scored / allowed per game, all 30 teams)
const num = v => parseFloat(String(v ?? '').replace(/[^\d.+-]/g, ''));
function rankBy(list, key, asc) {
  const sorted = list.filter(x => isFinite(x[key])).sort((a, b) => asc ? a[key] - b[key] : b[key] - a[key]);
  sorted.forEach((x, i) => { x[key + 'Rank'] = i > 0 && sorted[i - 1][key] === x[key] ? sorted[i - 1][key + 'Rank'] : i + 1; });
}
function finishRanks(list) {
  list.forEach(x => { x.net = Math.round((x.ppg - x.opp) * 10) / 10; });
  rankBy(list, 'ppg', false); rankBy(list, 'opp', true); rankBy(list, 'net', false);
  const m = {}; list.forEach(x => { m[x.id] = x; }); m._list = list; m._n = list.length;
  return m;
}
// From standings (ESPN includes PPG / OPP PPG there). Returns null if those columns are missing.
function ranksFromStandings(standings) {
  const list = [];
  for (const e of allEntries(standings)) {
    const w = num(stat(e, 'wins')), l = num(stat(e, 'losses')), gp = w + l + (num(stat(e, 'ties')) || 0);
    let ppg = num(stat(e, 'avgPointsFor', 'PPG')), opp = num(stat(e, 'avgPointsAgainst', 'OPP PPG'));
    if (!isFinite(ppg) && gp > 0) ppg = num(stat(e, 'pointsFor', 'PF')) / gp;
    if (!isFinite(opp) && gp > 0) opp = num(stat(e, 'pointsAgainst', 'PA')) / gp;
    if (isFinite(ppg) && isFinite(opp) && ppg > 0 && opp > 0) list.push({ id: String(e.team?.id), team: e.team || {}, ppg, opp, gp });
  }
  return list.length >= Math.min(20, LG.teams - 2) ? finishRanks(list) : null;
}
// Fallback: work it out from every team's completed games.
async function ranksFromSchedules() {
  const teams = await allTeams();
  const r = await Promise.allSettled(teams.map(t => api.schedule(t.id)));
  const list = [];
  r.forEach((x, i) => {
    if (x.status !== 'fulfilled') return;
    const gs = teamGames(x.value, teams[i].id, {}).filter(g => g.done && isFinite(g.ms) && isFinite(g.os));
    if (gs.length) list.push({ id: String(teams[i].id), team: teams[i], ppg: avg(gs.map(g => g.ms)), opp: avg(gs.map(g => g.os)), gp: gs.length });
  });
  return list.length >= Math.min(20, LG.teams - 2) ? finishRanks(list) : null;
}
let leagueRanksCache = null;
async function leagueRanks(standings) {
  const fromStand = ranksFromStandings(standings);
  if (fromStand) return fromStand;
  if (leagueRanksCache && Date.now() - leagueRanksCache.t < 600000) return leagueRanksCache.m;
  const m = await ranksFromSchedules().catch(() => null);
  if (m) leagueRanksCache = { t: Date.now(), m };
  return m;
}
const ord = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const tierSize = n => Math.min(10, Math.round(n / 3));  // top/bottom 10 of 30-32 teams, top/bottom 3 of 10
function rankTier(r, n = 30) {
  if (!isFinite(r)) return { k: 'na', t: '—' };
  const k = tierSize(n);
  if (r <= k) return { k: 'easy', t: `Top ${k}` };
  if (r > n - k) return { k: 'hard', t: `Bottom ${k}` };
  return { k: 'mid', t: 'Middle' };
}
const DP = SOC ? 2 : 1;  // goals per game need two decimals
const sign = v => (v >= 0 ? '+' : '') + v.toFixed(DP);
const UNIT = SOC ? 'goals' : 'points';
function rankCard(me, n) {
  if (!me) return '';
  const tile = (label, rank, val, sub) => { const t = rankTier(rank, n);
    return `<div class="tile"><span>${label}</span><b class="num">${isFinite(rank) ? ord(rank) : '—'}<small class="of"> of ${n}</small></b>
      <em><span class="chip ${t.k}">${t.t}</span> ${val} ${sub}</em></div>`; };
  return `<section class="card box"><h2>${SOC ? 'Attack' : 'Offence'} &amp; defence</h2>
    <p class="muted small" style="margin:4px 0 12px">League rank. ${SOC ? 'Attack' : 'Offence'} = ${UNIT} scored per game, defence = ${UNIT} ${SOC ? 'conceded' : 'allowed'} per game (fewer is better).</p>
    <div class="tiles">
      ${tile(SOC ? 'Attack' : 'Offence', me.ppgRank, me.ppg.toFixed(DP), SOC ? 'goals/game' : 'pts/game')}
      ${tile('Defence', me.oppRank, me.opp.toFixed(DP), SOC ? 'conceded' : 'allowed')}
      ${tile('Overall (net)', me.netRank, sign(me.net), 'per game')}
    </div><p class="small" style="margin:10px 0 0"><a href="#standings-ranks">See all ${n} teams ›</a></p></section>`;
}
function difficulty(p) {
  if (!isFinite(p)) return { k: 'na', t: '—' };
  if (p >= 0.6) return { k: 'hard', t: 'Hard' };
  if (p >= 0.45) return { k: 'mid', t: 'Medium' };
  return { k: 'easy', t: 'Easy' };
}
function sosLabel(p) {
  if (!isFinite(p)) return 'Not enough data';
  if (p >= 0.53) return 'Tough';
  if (p >= 0.515) return 'Slightly tough';
  if (p > 0.485) return 'Average';
  if (p > 0.47) return 'Slightly easy';
  return 'Easy';
}
const isPreseason = e => { const t = e.seasonType || e.competitions?.[0]?.seasonType || {}; return t.type == 1 || /^pre/i.test(t.abbreviation || t.name || ''); };
function teamGames(sched, id, wp) {
  let evs = sched?.events || [];
  // Leave out preseason games (ESPN's NBL schedule mixes them in) unless that's all there is.
  if (evs.some(e => !isPreseason(e))) evs = evs.filter(e => !isPreseason(e));
  return evs.map(e => {
    const g = game(e);
    const me = String(g.home.team?.id) === String(id) ? g.home : g.away;
    const opp = me === g.home ? g.away : g.home;
    const ms = parseFloat(scoreOf(me.score)), os = parseFloat(scoreOf(opp.score));
    const draw = g.state === 'post' && isFinite(ms) && isFinite(os) && ms === os;
    return { g, me, opp, home: me === g.home, done: g.state === 'post', draw, win: !draw && (me.winner === true || (isFinite(ms) && isFinite(os) && ms > os)),
      ms, os, oppPct: wp[String(opp.team?.id)]?.pct, oppSeed: wp[String(opp.team?.id)]?.seed };
  })
  // A game that started over 8 hours ago but never got a final score (postponed, or ESPN never updated it) is not upcoming.
    .filter(x => DEMO || x.done || !(x.g.date < Date.now() - 8 * 36e5))
    .sort((a, b) => a.g.date - b.g.date);
}
const avg = xs => { const v = xs.filter(x => isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : NaN; };
function backToBacks(gs) {
  let n = 0;
  for (let i = 1; i < gs.length; i++) if ((gs[i].g.date - gs[i - 1].g.date) / 36e5 < 30) n++;
  return n;
}
function schedRow(x, id) {
  const d = difficulty(x.oppPct);
  const res = x.done ? `<span class="res ${x.win ? 'w' : x.draw ? 'd' : 'l'}">${x.win ? 'W' : x.draw ? 'D' : 'L'}</span> <span class="num">${esc(scoreOf(x.me.score))}–${esc(scoreOf(x.opp.score))}</span>`
    : `<span class="muted small">${esc(timeFmt.format(x.g.date))}</span>`;
  return `<a class="g srow" href="#game-${esc(x.g.id)}"><div class="st">${esc(shortDateFmt.format(x.g.date))}</div>
    <div class="t">${teamLogo(x.opp.team)}<span class="nm">${x.home ? 'vs' : '@'} ${esc(x.opp.team?.shortDisplayName || x.opp.team?.displayName)}</span>
      <span class="rec">${fmtPct(x.oppPct)}</span></div>
    <span class="chip ${d.k}" title="Opponent win %">${d.t}</span><div class="sc" style="display:block;font-size:1.05rem">${res}</div></a>`;
}
function findCategories(o, depth = 0) {
  if (!o || typeof o !== 'object' || depth > 6) return null;
  if (Array.isArray(o) && o.length && o.every(c => c && Array.isArray(c.stats) && c.stats.some(s => s && 'displayValue' in s))) return o;
  for (const v of Object.values(o)) { const r = findCategories(v, depth + 1); if (r) return r; }
  return null;
}
// W-L, or W-D-L for football
const split0 = gs => SOC ? `${gs.filter(x => x.win).length}-${gs.filter(x => x.draw).length}-${gs.filter(x => !x.win && !x.draw).length}`
  : `${gs.filter(x => x.win).length}-${gs.filter(x => !x.win).length}`;
let teamTab = 'overview';
async function viewTeam(id, tab) {
  if (tab) teamTab = tab;
  const token = ++renderToken;
  $main.innerHTML = '<p class="loading">Loading team…</p>';
  let t, sched, roster, stand, tstats;
  try {
    const r = await Promise.allSettled([api.team(id), api.schedule(id), api.roster(id), api.standings(), api.teamStats(id)]);
    if (r[0].status === 'rejected') throw r[0].reason;
    [t, sched, roster, stand, tstats] = r.map(x => x.status === 'fulfilled' ? x.value : null);
  } catch (e) { if (token === renderToken) showError(e.message, () => viewTeam(id)); return; }
  if (token !== renderToken) return;
  const team = t.team || {};
  const wp = winPctMap(stand);
  const ranks = await leagueRanks(stand).catch(() => null);
  if (token !== renderToken) return;
  const rCard = ranks ? rankCard(ranks[String(id)], ranks._n) : '';
  const games = teamGames(sched, id, wp);
  const done = games.filter(x => x.done), left = games.filter(x => !x.done);
  const record = team.record?.items?.find(r => r.type === 'total')?.summary || team.record?.items?.[0]?.summary || (done.length ? split0(done) : '');
  const on = follows().has(String(id));
  const tabs = [['overview', 'Overview'], ['schedule', 'Schedule'], ['stats', 'Stats'], ['roster', 'Roster']];

  // schedule difficulty
  const N = LG.recent;
  const sosPast = avg(done.map(x => x.oppPct)), sosLeft = avg(left.map(x => x.oppPct)), sosNext = avg(left.slice(0, N).map(x => x.oppPct));
  const strip = left.slice(0, N).map(x => { const d = difficulty(x.oppPct);
    return `<a class="blk ${d.k}" href="#game-${esc(x.g.id)}" title="${esc(x.opp.team?.displayName)} (${fmtPct(x.oppPct)})"><b>${x.home ? '' : '@'}${esc(x.opp.team?.abbreviation)}</b><span>${esc(shortDateFmt.format(x.g.date))}</span></a>`; }).join('');
  const sosCard = `<section class="card box"><h2>Schedule difficulty</h2>
    <p class="muted small" style="margin:4px 0 12px">Based on opponents' current win %. A league-average schedule is .500.</p>
    <div class="tiles">
      <div class="tile"><span>Remaining games</span><b class="num">${fmtPct(sosLeft)}</b><em>${esc(sosLabel(sosLeft))} · ${left.length} games</em></div>
      <div class="tile"><span>Next ${N} games</span><b class="num">${fmtPct(sosNext)}</b><em>${esc(sosLabel(sosNext))}</em></div>
      <div class="tile"><span>Played so far</span><b class="num">${fmtPct(sosPast)}</b><em>${esc(sosLabel(sosPast))} · ${done.length} games</em></div>
      <div class="tile"><span>Still to come</span><b class="num sm">${left.filter(x => x.home).length} home · ${left.filter(x => !x.home).length} away</b>
        <em>${NFL || SOC ? '' : `${backToBacks(left)} back-to-backs · `}${left.filter(x => x.oppSeed <= LG.seeds).length} vs top-${LG.seeds} teams</em></div>
    </div>
    ${strip ? `<h2 style="margin:16px 0 8px;font-size:.9rem">Next ${N}</h2><div class="strip">${strip}</div>
      <div class="legend" style="margin:8px 0 0"><span><i class="chipdot hard"></i>Hard (opponent .600+)</span><span><i class="chipdot mid"></i>Medium</span><span><i class="chipdot easy"></i>Easy (under .450)</span></div>` : ''}
  </section>`;

  // computed stats
  const pf = avg(done.map(x => x.ms)), pa = avg(done.map(x => x.os));
  const split = split0;
  const last10 = done.slice(-N);
  let streak = '';
  const res1 = x => x.win ? 'W' : x.draw ? 'D' : 'L';
  if (done.length) { const last = res1(done[done.length - 1]); let n = 0; for (let i = done.length - 1; i >= 0 && res1(done[i]) === last; i--) n++; streak = last + n; }
  const calc = done.length ? `<section class="card box"><h2>Season so far</h2><div class="tiles" style="margin-top:12px">
      <div class="tile"><span>${SOC ? 'Goals' : 'Points'} per game</span><b class="num">${pf.toFixed(DP)}</b></div>
      <div class="tile"><span>${SOC ? 'Goals conceded' : 'Points allowed'} per game</span><b class="num">${pa.toFixed(DP)}</b></div>
      <div class="tile"><span>${SOC ? 'Goal difference' : 'Point differential'}</span><b class="num">${SOC ? sign(done.reduce((a, x) => a + (x.ms - x.os), 0)).replace('.00', '') : (pf - pa >= 0 ? '+' : '') + (pf - pa).toFixed(1)}</b></div>
      ${SOC ? `<div class="tile"><span>Clean sheets</span><b class="num">${done.filter(x => x.os === 0).length}</b></div>` : ''}
      <div class="tile"><span>Home / away</span><b class="num">${split(done.filter(x => x.home))} · ${split(done.filter(x => !x.home))}</b></div>
      <div class="tile"><span>Last ${N}</span><b class="num">${split(last10)}</b><em>Streak ${esc(streak)}</em></div>
      <div class="tile"><span>Vs top-${LG.seeds} teams</span><b class="num">${split(done.filter(x => x.oppSeed <= LG.seeds))}</b></div>
    </div></section>` : '';
  const cats = findCategories(tstats);
  const espnStats = cats ? cats.slice(0, 4).map(c => `<section class="card box"><h2>${esc(c.displayName || c.name || 'Stats')}</h2><div class="scroll"><table class="tbl">
      <thead><tr><th>Stat</th><th>Value</th><th>League rank</th></tr></thead><tbody>
      ${c.stats.filter(x => x.displayValue != null).slice(0, 14).map(x => `<tr><td>${esc(x.displayName || x.label || x.name)}</td><td class="num">${esc(x.displayValue)}</td><td class="num">${esc(x.rankDisplayValue || (x.rank ? '#' + x.rank : '—'))}</td></tr>`).join('')}
      </tbody></table></div></section>`).join('') : '';

  const players = (roster?.athletes || []).flatMap(a => a.items || [a]);
  const views = {
    overview: `<div class="panel">${rCard}${sosCard}<div class="cols">
        <section class="group sched"><h2>Upcoming</h2><div class="list">${left.slice(0, 5).map(x => schedRow(x, id)).join('') || '<p class="empty">No upcoming games.</p>'}</div></section>
        <section class="group sched"><h2>Recent results</h2><div class="list">${done.slice(-5).reverse().map(x => schedRow(x, id)).join('') || '<p class="empty">No results yet.</p>'}</div></section></div></div>`,
    schedule: (() => {
      const months = {};
      games.forEach(x => { const k = x.g.date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }); (months[k] ||= []).push(x); });
      return `<div class="panel">${Object.entries(months).map(([m, gs]) => `<section class="group sched"><h2>${esc(m)} · ${gs.filter(x => x.done).length ? split(gs.filter(x => x.done)) : gs.length + ' games'}</h2>
        <div class="list">${gs.map(x => schedRow(x, id)).join('')}</div></section>`).join('') || '<p class="empty">No schedule available.</p>'}</div>`;
    })(),
    stats: `<div class="panel">${rCard}${calc}${espnStats || (calc ? '' : '<p class="empty">No stats yet this season.</p>')}</div>`,
    roster: players.length ? `<section class="card box"><div class="scroll"><table class="tbl">
      <thead><tr><th>Player</th><th>No.</th><th>Pos</th><th>Ht</th><th>Age</th></tr></thead>
      <tbody>${players.map(p => `<tr><td><a class="pname" href="#player-${esc(p.id)}">${headshot(p)}<span>${esc(p.displayName)}${(p.injuries || []).length ? ` <small style="color:var(--live)">${esc(p.injuries[0].status || 'Injured')}</small>` : ''}</span></a></td>
        <td class="num">${esc(p.jersey)}</td><td>${esc(p.position?.abbreviation)}</td><td>${esc(p.displayHeight)}</td><td class="num">${esc(p.age)}</td></tr>`).join('')}</tbody></table></div></section>
      <p class="muted small">Tap a player for their stats and game log.</p>` : '<p class="empty">Roster not available.</p>',
  };
  $main.innerHTML = `<a class="back" href="javascript:history.back()">‹ Back</a>
    <section class="card thero" style="background:${hex(team.color)}">${teamLogo(team, 'big')}
      <div><h1>${esc(team.displayName)}</h1><div class="muted">${esc(record)}${team.standingSummary ? ' · ' + esc(team.standingSummary) : ''}</div></div>
      <button class="star ${on ? 'on' : ''}" id="fav" aria-pressed="${on}" aria-label="${on ? 'Unfollow' : 'Follow'} team" title="${on ? 'Unfollow' : 'Follow'}">${STAR}</button></section>
    <div class="subtabs" role="tablist">${tabs.map(([k, l]) => `<a class="btn ${k === teamTab ? 'on' : ''}" href="#team-${esc(id)}-${k}" role="tab" aria-selected="${k === teamTab}">${l}</a>`).join('')}</div>
    ${views[teamTab]}`;
  document.getElementById('fav').onclick = () => { toggleFollow(id); viewTeam(id); };
}

// ------------------------------------------------------------------ player index + search
// Built-in list so team search works even if ESPN's team list doesn't load.
const NBA_TEAMS = [[1,'ATL','Atlanta','Hawks','c8102e'],[2,'BOS','Boston','Celtics','008348'],[3,'NO','New Orleans','Pelicans','0a2240'],
  [4,'CHI','Chicago','Bulls','ce1141'],[5,'CLE','Cleveland','Cavaliers','860038'],[6,'DAL','Dallas','Mavericks','0064b1'],
  [7,'DEN','Denver','Nuggets','0e2240'],[8,'DET','Detroit','Pistons','1d428a'],[9,'GS','Golden State','Warriors','1d428a'],
  [10,'HOU','Houston','Rockets','ce1141'],[11,'IND','Indiana','Pacers','002d62'],[12,'LAC','LA','Clippers','c8102e'],
  [13,'LAL','Los Angeles','Lakers','552583'],[14,'MIA','Miami','Heat','98002e'],[15,'MIL','Milwaukee','Bucks','00471b'],
  [16,'MIN','Minnesota','Timberwolves','0c2340'],[17,'BKN','Brooklyn','Nets','000000'],[18,'NY','New York','Knicks','1d428a'],
  [19,'ORL','Orlando','Magic','0077c0'],[20,'PHI','Philadelphia','76ers','1d428a'],[21,'PHX','Phoenix','Suns','29127a'],
  [22,'POR','Portland','Trail Blazers','e03a3e'],[23,'SAC','Sacramento','Kings','5a2d81'],[24,'SA','San Antonio','Spurs','c4ced4'],
  [25,'OKC','Oklahoma City','Thunder','007ac1'],[26,'UTAH','Utah','Jazz','002b5c'],[27,'WSH','Washington','Wizards','002b5c'],
  [28,'TOR','Toronto','Raptors','ce1141'],[29,'MEM','Memphis','Grizzlies','5d76a9'],[30,'CHA','Charlotte','Hornets','1d1160']]
  .map(([id, abbreviation, location, name, color]) => ({ id: String(id), abbreviation, location, name, shortDisplayName: name,
    displayName: `${location} ${name}`, color, logo: `https://a.espncdn.com/i/teamlogos/nba/500/${abbreviation.toLowerCase()}.png` }));
const NFL_TEAMS = [[1,'ATL','Atlanta','Falcons','a71930'],[2,'BUF','Buffalo','Bills','00338d'],[3,'CHI','Chicago','Bears','0b162a'],
  [4,'CIN','Cincinnati','Bengals','fb4f14'],[5,'CLE','Cleveland','Browns','311d00'],[6,'DAL','Dallas','Cowboys','041e42'],
  [7,'DEN','Denver','Broncos','fb4f14'],[8,'DET','Detroit','Lions','0076b6'],[9,'GB','Green Bay','Packers','203731'],
  [10,'TEN','Tennessee','Titans','4b92db'],[11,'IND','Indianapolis','Colts','002c5f'],[12,'KC','Kansas City','Chiefs','e31837'],
  [13,'LV','Las Vegas','Raiders','000000'],[14,'LAR','Los Angeles','Rams','003594'],[15,'MIA','Miami','Dolphins','008e97'],
  [16,'MIN','Minnesota','Vikings','4f2683'],[17,'NE','New England','Patriots','002244'],[18,'NO','New Orleans','Saints','d3bc8d'],
  [19,'NYG','New York','Giants','0b2265'],[20,'NYJ','New York','Jets','125740'],[21,'PHI','Philadelphia','Eagles','004c54'],
  [22,'ARI','Arizona','Cardinals','97233f'],[23,'PIT','Pittsburgh','Steelers','000000'],[24,'LAC','Los Angeles','Chargers','0080c6'],
  [25,'SF','San Francisco','49ers','aa0000'],[26,'SEA','Seattle','Seahawks','002244'],[27,'TB','Tampa Bay','Buccaneers','d50a0a'],
  [28,'WSH','Washington','Commanders','5a1414'],[29,'CAR','Carolina','Panthers','0085ca'],[30,'JAX','Jacksonville','Jaguars','006778'],
  [33,'BAL','Baltimore','Ravens','241773'],[34,'HOU','Houston','Texans','03202f']]
  .map(([id, abbreviation, location, name, color]) => ({ id: String(id), abbreviation, location, name, shortDisplayName: name,
    displayName: `${location} ${name}`, color, logo: `https://a.espncdn.com/i/teamlogos/nfl/500/${abbreviation.toLowerCase()}.png` }));
const NBL_TEAMS = [['1','ADL','Adelaide','36ers','ed302e'],['2','BRI','Brisbane','Bullets','1f4fa2'],['3','CNS','Cairns','Taipans','f69138'],
  ['4','HWK','Illawarra','Hawks','ce202f'],['5','MEL','Melbourne','United','4370b7'],['6','NZL','New Zealand','Breakers','e33c95'],
  ['7','PER','Perth','Wildcats','ec1c23'],['8','PNX','South East Melbourne','Phoenix','69bf29'],['9','SYD','Sydney','Kings','552583'],
  ['10','TAS','Tasmania','JackJumpers','008b45']]
  .map(([id, abbreviation, location, name, color]) => ({ id, abbreviation, location, name, shortDisplayName: name,
    displayName: `${location} ${name}`, color, logo: `https://a.espncdn.com/i/teamlogos/nbl/500/${abbreviation.toLowerCase()}.png` }));
async function allTeams() {
  try {
    const list = ((await api.teams()).sports?.[0]?.leagues?.[0]?.teams || []).map(x => x.team).filter(t => t?.id);
    if (list.length >= LG.teams) return list;
  } catch {}
  return NFL ? NFL_TEAMS : LG.key === 'nbl' ? NBL_TEAMS : LG.key === 'nba' ? NBA_TEAMS : [];
}
let playerIndex = null;
async function loadPlayerIndex() {
  if (playerIndex) return playerIndex;
  const saved = !DEMO && store.get('players', null);
  if (saved && Date.now() - saved.t < 12 * 36e5) return (playerIndex = saved.list);
  const teams = await allTeams();
  const rosters = await Promise.allSettled(teams.map(t => api.roster(t.id)));
  const list = [];
  rosters.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    const t = teams[i];
    for (const p of (r.value.athletes || []).flatMap(a => a.items || [a])) {
      list.push({ id: String(p.id), name: p.displayName, pos: p.position?.abbreviation || '', jersey: p.jersey || '',
        teamId: String(t.id), team: t.displayName, abbr: t.abbreviation, color: t.color, head: p.headshot?.href || '',
        ht: p.displayHeight || '', wt: p.displayWeight || '', age: p.age || '' });
    }
  });
  if (!list.length) throw new Error(`couldn't load team rosters (${rosters.find(r => r.status === 'rejected')?.reason?.message || 'no data'})`);
  if (!DEMO) store.set('players', { t: Date.now(), list });
  return (playerIndex = list);
}
const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function rankMatch(name, q) {
  const n = norm(name);
  if (!n) return 9;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  const words = n.split(/[\s.'-]+/).filter(Boolean);
  const qs = q.split(/\s+/).filter(Boolean);
  if (qs.every(x => words.some(w => w.startsWith(x)))) return 2;
  if (n.replace(/[\s.'-]/g, '').includes(q.replace(/[\s.'-]/g, ''))) return 3;
  return 9;
}
let searchQuery = '';
async function viewSearch() {
  const token = ++renderToken;
  $main.innerHTML = `<h1>Search</h1>
    <div class="searchbox"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>
      <input id="q" type="search" placeholder="Search players or teams" autocomplete="off" value="${esc(searchQuery)}" aria-label="Search players or teams"></div>
    <div id="results"><p class="muted small">Type a player's or team's name. Try ${LG.example}.</p></div>`;
  const input = document.getElementById('q');
  input.focus();
  const teams = await allTeams();
  let index = null, indexErr = null;
  const indexP = loadPlayerIndex().then(l => (index = l)).catch(e => { index = []; indexErr = e; });
  let timer;
  const run = async () => {
    const q = norm(input.value.trim());
    searchQuery = input.value;
    const out = document.getElementById('results');
    if (!out || token !== renderToken) return;
    if (q.length < 2) { out.innerHTML = '<p class="muted small">Type at least 2 letters.</p>'; return; }
    const tm = teams.map(t => ({ t, r: Math.min(rankMatch(t.displayName, q), rankMatch(t.abbreviation, q) === 0 ? 0 : 9,
        rankMatch(t.location, q), rankMatch(t.name || t.shortDisplayName, q)) }))
      .filter(x => x.r < 9).sort((a, b) => a.r - b.r).slice(0, 5);
    if (!index) { out.innerHTML = '<p class="loading">Loading player list…</p>'; await indexP; if (token !== renderToken) return; }
    let pl = index.map(p => ({ p, r: rankMatch(p.name, q) })).filter(x => x.r < 9).sort((a, b) => a.r - b.r || a.p.name.localeCompare(b.p.name)).slice(0, 20).map(x => x.p);
    if (pl.length < 5 && q.length >= 3) {  // ESPN search finds players not on a current roster
      try {
        const d = await api.search(input.value.trim());
        const items = (d.items || []).concat((d.results || []).flatMap(r => r.contents || []));
        for (const it of items) {
          const isPlayer = it.type === 'player' || /~a:/.test(it.uid || '');
          const nba = [it.league, it.defaultLeagueSlug].concat(NFL ? [] : [it.sport]).some(v => LG.searchRe.test(String(v || '')));
          const pid = it.id || (it.uid || '').match(/a:(\d+)/)?.[1];
          if (isPlayer && nba && pid && !pl.some(p => p.id === String(pid)))
            pl.push({ id: String(pid), name: it.displayName, team: it.subtitle || '', pos: '', head: it.image?.default || '' });
        }
      } catch {}
      if (token !== renderToken) return;
    }
    out.innerHTML = (tm.length ? `<section class="group"><h2>Teams</h2><div class="list">${tm.map(({ t }) => `<a class="g res-row" href="#team-${esc(t.id)}">
        ${teamLogo(t, 'mid')}<div><b>${esc(t.displayName)}</b><div class="muted small">Schedule, difficulty, stats, roster</div></div><span class="muted">›</span></a>`).join('')}</div></section>` : '')
      + (pl.length ? `<section class="group"><h2>Players</h2><div class="list">${pl.map(p => `<a class="g res-row" href="#player-${esc(p.id)}">
        ${headshot({ headshot: p.head })}<div><b>${esc(p.name)}</b><div class="muted small">${esc([p.pos, p.team].filter(Boolean).join(' · '))}</div></div><span class="muted">›</span></a>`).join('')}</div></section>` : '')
      || `<p class="empty">No players or teams match “${esc(input.value)}”.</p>`;
    if (indexErr) out.insertAdjacentHTML('beforeend', `<div class="err" style="margin-top:12px"><p><b>Player search isn't available right now.</b><br>
      <span class="muted small">The player list ${esc(indexErr.message)}.</span></p><button class="btn" id="retry-idx">Try again</button></div>`);
    document.getElementById('retry-idx')?.addEventListener('click', () => { playerIndex = null; viewSearch(); });
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 180); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { const a = document.querySelector('#results a.g'); if (a) location.hash = a.getAttribute('href'); } });
  if (searchQuery) run();
}

// ------------------------------------------------------------------ view: player
const CAT_SHORT = { passing: 'PASS', rushing: 'RUSH', receiving: 'REC', defensive: 'DEF', defense: 'DEF', kicking: 'KICK', punting: 'PUNT',
  returning: 'RET', kickreturns: 'KR', puntreturns: 'PR', fumbles: 'FUM', interceptions: 'INT', scoring: 'SCR' };
function parseGamelog(d) {
  let labels = d?.labels || d?.displayNames || [];
  // NFL logs join several categories (passing, rushing...) so labels like YDS repeat: prefix them.
  if (new Set(labels.map(String)).size < labels.length) {
    const cats = d?.categories || [];
    const owner = [];
    if (cats.length && cats.reduce((a, c) => a + (c.count || 0), 0) === labels.length)
      cats.forEach(c => { for (let k = 0; k < c.count; k++) owner.push(CAT_SHORT[String(c.name || '').toLowerCase()] || String(c.displayName || c.name || '').toUpperCase()); });
    const seen = {};
    labels = labels.map((l, i) => {
      const L = String(l);
      seen[L] = (seen[L] || 0) + 1;
      if (owner[i]) return `${owner[i]} ${L}`;
      return seen[L] > 1 ? `${L} (${seen[L]})` : L;
    });
  }
  const meta = d?.events || {};
  const rows = [], seen = new Set();
  for (const st of d?.seasonTypes || []) for (const cat of st.categories || []) {
    if (cat.type && cat.type !== 'event') continue;
    for (const ev of cat.events || []) {
      if (!ev.stats || seen.has(ev.eventId)) continue;
      seen.add(ev.eventId);
      const m = meta[ev.eventId] || {};
      rows.push({ id: ev.eventId, date: new Date(m.gameDate || m.date), opp: m.opponent || {}, atVs: m.atVs || '',
        result: m.gameResult || '', score: m.score || '', stats: ev.stats, type: st.displayName || '' });
    }
  }
  rows.sort((a, b) => b.date - a.date);
  return { labels, rows };
}
// ESPN keeps no game logs for some leagues (the NBL). Build one from the player's team box scores instead.
async function gamelogFromBoxScores(pid, teamId) {
  const sched = await api.schedule(teamId);
  const evs = (sched?.events || []).filter(e => !isPreseason(e) && e.competitions?.[0]?.status?.type?.completed);
  const sums = await Promise.allSettled(evs.map(e => api.summary(e.id)));
  let labels = [];
  const rows = [];
  sums.forEach((r, i) => {
    if (r.status !== 'fulfilled') return;
    const e = evs[i], g = game(e);
    for (const p of r.value?.boxscore?.players || []) for (const st of p.statistics || []) {
      const a = (st.athletes || []).find(x => String(x.athlete?.id) === String(pid));
      if (!a || a.didNotPlay || !(a.stats || []).length) continue;
      if (!labels.length) labels = st.labels || st.names || [];
      const mine = String(g.home.team?.id) === String(p.team?.id) ? g.home : g.away;
      const opp = mine === g.home ? g.away : g.home;
      const ms = parseFloat(scoreOf(mine.score)), os = parseFloat(scoreOf(opp.score));
      rows.push({ id: e.id, date: g.date, opp: opp.team || {}, atVs: mine === g.home ? 'vs' : '@',
        result: isFinite(ms) && isFinite(os) ? (ms > os ? 'W' : 'L') : '', score: isFinite(ms) && isFinite(os) ? `${ms}-${os}` : '',
        stats: a.stats, type: 'Regular Season' });
    }
  });
  rows.sort((a, b) => b.date - a.date);
  return { labels, rows };
}
function colIdx(labels, ...names) {
  const L = labels.map(l => String(l).toUpperCase());
  for (const n of names) { const i = L.indexOf(n); if (i >= 0) return i; }
  return -1;
}
function seasonAverages(labels, rows) {
  const vals = i => rows.map(r => r.stats[i]);
  const made = i => vals(i).map(v => String(v).split('-').map(Number));
  const out = {};
  labels.forEach((lab, i) => {
    const L = String(lab).toUpperCase();
    if (L.endsWith('%')) return;
    if (vals(i).some(v => /^\d+-\d+$/.test(String(v)))) {
      const ms = made(i); const m = ms.reduce((a, x) => a + (x[0] || 0), 0), a = ms.reduce((s, x) => s + (x[1] || 0), 0);
      out[L] = `${(m / rows.length).toFixed(1)}-${(a / rows.length).toFixed(1)}`;
      out[L === '3PT' ? '3P%' : L + '%'] = a ? (100 * m / a).toFixed(1) : '0.0';
    } else {
      const v = avg(vals(i).map(parseFloat));
      out[L] = isFinite(v) ? v.toFixed(1) : '—';
    }
  });
  return out;
}
const NFL_WORDS = { PASS: 'Passing', RUSH: 'Rushing', REC: 'Receiving', DEF: 'Defence', KICK: 'Kicking', PUNT: 'Punting', RET: 'Returns',
  YDS: 'yards', TD: 'TDs', CMP: 'completions', ATT: 'attempts', INT: 'interceptions', CAR: 'carries', TGTS: 'targets', TOT: 'tackles',
  SOLO: 'solo tackles', SACK: 'sacks', SACKS: 'sacks', RTG: 'rating', QBR: 'QBR', FUM: 'fumbles', LOST: 'fumbles lost', PD: 'passes defended' };
const SOC_WORDS = { G: 'Goals', A: 'Assists', SHOT: 'Shots', SOG: 'On target', FC: 'Fouls', FA: 'Fouled', OFF: 'Offsides', YC: 'Yellow cards',
  RC: 'Red cards', SV: 'Saves', GA: 'Goals against', CS: 'Clean sheets', STRT: 'Starts', SUB: 'Sub apps' };
// Football: season totals matter more than per-game averages, so show the total with the per-game rate under it.
function socTiles(labels, rows) {
  const tile = (label, big, sub) => `<div class="tile"><span>${label}</span><b class="num">${esc(big)}</b>${sub ? `<em>${esc(sub)}</em>` : ''}</div>`;
  const out = [tile('Appearances', rows.length)];
  labels.forEach((l, i) => {
    const L = String(l).toUpperCase();
    if (!SOC_WORDS[L] || L === 'FA' || L === 'OFF') return;
    const tot = rows.reduce((a, r) => a + (parseFloat(r.stats[i]) || 0), 0);
    out.push(tile(SOC_WORDS[L], tot, rows.length ? `${(tot / rows.length).toFixed(2)} per game` : ''));
  });
  return out.join('');
}
function nflTiles(labels, tile) {
  const want = labels.map(l => String(l).toUpperCase()).filter(l => /(YDS|TD|REC|CAR|CMP|ATT|INT|TOT|SACKS?|RTG|TGTS)$/.test(l) && !/AVG|LNG/.test(l)).slice(0, 10);
  return want.map(l => tile(l, /RTG$/.test(l) ? 'Passer rating' : l.split(' ').map(w => NFL_WORDS[w] || w).join(' ').replace(/^./, c => c.toUpperCase()) + ' per game')).join('');
}
let playerType = null, playerStat = 'PTS';
async function viewPlayer(id) {
  const token = ++renderToken;
  $main.innerHTML = '<p class="loading">Loading player…</p>';
  const [a, gl, cs, idx] = await Promise.allSettled([api.athlete(id), api.gamelog(id), api.athleteStats(id), loadPlayerIndex()]);
  if (token !== renderToken) return;
  if (gl.status === 'rejected' && a.status === 'rejected') { showError(gl.reason?.message || 'Player not found', () => viewPlayer(id)); return; }
  const ath = a.status === 'fulfilled' ? (a.value.athlete || a.value) : {};
  const fromIdx = (idx.value || []).find(p => p.id === String(id)) || {};
  const name = ath.displayName || fromIdx.name || 'Player';
  const team = ath.team || (fromIdx.teamId ? { id: fromIdx.teamId, displayName: fromIdx.team, color: fromIdx.color } : null);
  const color = hex(team?.color || fromIdx.color);
  const bio = [ath.position?.displayName || fromIdx.pos, ath.jersey || fromIdx.jersey ? '#' + (ath.jersey || fromIdx.jersey) : '',
    ath.displayHeight || fromIdx.ht, ath.displayWeight || fromIdx.wt, (ath.age || fromIdx.age) ? `Age ${ath.age || fromIdx.age}` : ''].filter(Boolean);
  let { labels, rows: allRows } = parseGamelog(gl.value);
  let fromBox = false;
  if (!allRows.length && !NFL && !SOC && team?.id) {
    const b = await gamelogFromBoxScores(id, team.id).catch(() => null);
    if (token !== renderToken) return;
    if (b?.rows.length) { ({ labels, rows: allRows } = b); fromBox = true; }
  }
  const types = [...new Set(allRows.map(r => r.type).filter(Boolean))];
  if (!types.includes(playerType)) playerType = types.find(t => /regular/i.test(t)) || types[0] || null;
  const rows = playerType ? allRows.filter(r => r.type === playerType) : allRows;
  const av = rows.length ? seasonAverages(labels, rows) : {};
  const tile = (k, label) => av[k] != null ? `<div class="tile"><span>${label}</span><b class="num">${esc(av[k])}</b></div>` : '';
  const chartStats = SOC ? ['G', 'A', 'SHOT', 'SOG', 'SV', 'GA'].filter(k => colIdx(labels, k) >= 0) : NFL ? labels.map(l => String(l).toUpperCase()).filter(l => /(YDS|TD|REC|TOT|SACK|CAR|CMP)$/.test(l) && !/AVG|LNG/.test(l)).slice(0, 7)
    : ['PTS', 'REB', 'AST', '3PT', 'STL', 'BLK', 'MIN'].filter(k => colIdx(labels, k) >= 0);
  if (!chartStats.includes(playerStat)) playerStat = chartStats.find(k => /YDS$/.test(k)) || (SOC && chartStats.includes('G') ? 'G' : chartStats[0]);

  // career by season (if ESPN returns it in the expected shape)
  const ccats = (cs.value?.categories || []).filter(c => (c.statistics || []).length && (c.labels || []).length);
  const careerCats = NFL ? ccats.slice(0, 3) : ccats.filter(c => /average/i.test(c.name || c.displayName || '')).slice(0, 1);
  const career = careerCats.map(cat => `<section class="card box"><h2>Career by season${careerCats.length > 1 || NFL ? ' · ' + esc(cat.displayName || cat.name) : ''}</h2><div class="scroll"><table class="tbl">
      <thead><tr><th>Season</th>${cat.labels.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead>
      <tbody>${cat.statistics.slice().reverse().map(s => `<tr><td>${esc(s.season?.displayName || s.season?.year || '')}${s.teamSlug ? ` <small class="muted">${esc(String(s.teamSlug).toUpperCase())}</small>` : ''}</td>${(s.stats || []).map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div></section>`).join('');

  const glTable = rows.length ? `<section class="card box"><h2>Game log</h2><div class="scroll"><table class="tbl">
      <thead><tr><th>Date</th><th style="text-align:left">Opp</th><th>Result</th>${labels.map(l => `<th>${esc(l)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr><td><a href="#game-${esc(r.id)}">${isFinite(r.date) ? esc(shortDateFmt.format(r.date)) : ''}</a></td>
        <td style="text-align:left"><a class="pname" style="min-width:0" href="#team-${esc(r.opp.id)}">${esc(r.atVs)} ${esc(r.opp.abbreviation || r.opp.displayName || '')}</a></td>
        <td><a href="#game-${esc(r.id)}"><span class="res ${/^w/i.test(r.result) ? 'w' : 'l'}">${esc(r.result)}</span> <span class="num">${esc(r.score)}</span></a></td>
        ${r.stats.map(v => `<td class="num">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="muted small" style="margin:8px 0 0">Tap a date or result to open that game's box score.</p></section>` : '<p class="empty">No games played this season yet.</p>';

  $main.innerHTML = `<a class="back" href="javascript:history.back()">‹ Back</a>
    <section class="card phero" style="--tc:${color}">
      ${ath.headshot?.href && !DEMO ? `<img class="phead" src="${esc(ath.headshot.href)}" alt="" onerror="this.style.visibility='hidden'">` : `<span class="phead"></span>`}
      <div><h1>${esc(name)}</h1>
        ${team ? `<a class="pteam" href="#team-${esc(team.id)}">${esc(team.displayName)} ›</a>` : ''}
        <div class="muted small">${esc(bio.join(' · '))}</div></div></section>
    ${types.length > 1 ? `<div class="subtabs">${types.map(t => `<button class="btn ${t === playerType ? 'on' : ''}" data-type="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
    ${rows.length ? `<section class="card box" style="margin-top:14px"><h2>${esc(playerType || 'Season')}${SOC ? '' : ' averages'} · ${rows.length} games</h2>${fromBox ? '<p class="muted small" style="margin:4px 0 0">Worked out from this season\'s box scores (ESPN has no game log for this league).</p>' : ''}
      <div class="tiles big" style="margin-top:12px">${SOC ? socTiles(labels, rows) : NFL ? nflTiles(labels, tile)
        : `${tile('PTS', 'Points')}${tile('REB', 'Rebounds')}${tile('AST', 'Assists')}${tile('FG%', 'Field goal %')}
        ${tile('3P%', '3-point %')}${tile('FT%', 'Free throw %')}${tile('STL', 'Steals')}${tile('BLK', 'Blocks')}${tile('TO', 'Turnovers')}${tile('MIN', 'Minutes')}`}</div></section>
    <section class="card box"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h2>Game by game</h2>
      <div class="filters" style="margin:0">${chartStats.map(k => `<button class="btn ${k === playerStat ? 'on' : ''}" data-stat="${esc(k)}">${k === '3PT' ? '3PM' : esc(k)}</button>`).join('')}</div></div>
      <svg id="pchart" class="pchart" role="img" aria-label="${esc(playerStat)} in each game"></svg></section>` : ''}
    ${glTable}${career}`;
  $main.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { playerType = b.dataset.type; viewPlayer(id); });
  $main.querySelectorAll('[data-stat]').forEach(b => b.onclick = () => { playerStat = b.dataset.stat; viewPlayer(id); });
  const svg = document.getElementById('pchart');
  if (svg && rows.length) {
    const i = colIdx(labels, playerStat);
    const chrono = rows.slice().reverse();
    const vals = chrono.map(r => parseFloat(String(r.stats[i]).split('-')[0]) || 0);
    const mean = avg(vals);
    const draw = () => {
      const W = svg.clientWidth || 600, H = 200, top = 18, bot = 22;
      const max = Math.max(1, ...vals) * 1.1;
      const bw = W / vals.length;
      const y = v => top + (1 - v / max) * (H - top - bot);
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      svg.innerHTML = vals.map((v, k) => `<a href="#game-${esc(chrono[k].id)}"><rect x="${(k * bw + bw * 0.15).toFixed(1)}" y="${y(v).toFixed(1)}" width="${Math.max(1, bw * 0.7).toFixed(1)}" height="${(H - bot - y(v)).toFixed(1)}" rx="2" fill="${color}">
          <title>${esc(isFinite(chrono[k].date) ? shortDateFmt.format(chrono[k].date) : '')} ${esc(chrono[k].atVs)} ${esc(chrono[k].opp.abbreviation || '')}: ${v} ${esc(playerStat)}</title></rect></a>`).join('')
        + `<line x1="0" x2="${W}" y1="${y(mean)}" y2="${y(mean)}" stroke="currentColor" stroke-dasharray="4 4" opacity=".6"/>
           <text x="${W - 4}" y="${y(mean) - 5}" text-anchor="end" font-size="12" fill="currentColor">avg ${mean.toFixed(1)}</text>
           <text x="0" y="${H - 6}" font-size="11" fill="currentColor" opacity=".6">${esc(isFinite(chrono[0].date) ? shortDateFmt.format(chrono[0].date) : '')}</text>
           <text x="${W}" y="${H - 6}" text-anchor="end" font-size="11" fill="currentColor" opacity=".6">${esc(isFinite(chrono[chrono.length - 1].date) ? shortDateFmt.format(chrono[chrono.length - 1].date) : '')}</text>`;
    };
    draw();
    const chartObserver = new ResizeObserver(draw);
    chartObserver.observe(svg);
  }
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
  const teams = (await allTeams()).slice().sort((a, b) => a.displayName.localeCompare(b.displayName));
  if (token !== renderToken) return;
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
document.title = `Courtside · ${LG.name} ${SOC ? 'results' : 'scores'}`;
document.documentElement.dataset.league = LG.key;
document.querySelectorAll('.lg-name').forEach(x => x.textContent = LG.name);
if (SOC) document.querySelectorAll('[data-nav="standings"]').forEach(a => { const t = [...a.childNodes].reverse().find(n => n.nodeType === 3 && n.textContent.trim()); if (t) t.textContent = 'Table'; });
document.querySelectorAll('[data-league]').forEach(b => {
  const on = b.dataset.league === LG.key;
  b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
  b.onclick = () => {
    if (on) return;
    try { localStorage.setItem('courtside.league', b.dataset.league); } catch {}
    const q = new URLSearchParams(location.search); q.set('league', b.dataset.league);
    location.href = `${location.pathname}?${q}`;  // reload with the other league's data, back on the Games page
  };
});
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden && refreshTimer) route(); });
route();
}

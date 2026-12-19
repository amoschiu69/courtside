# 🏀🏈⚽ Courtside: NBA, NFL, NBL, Premier League, Champions League and A-League scores, FotMob-style

A fast, mobile-first NBA app: live scores, box scores, play-by-play, win probability, standings, team pages, news and followed teams. Plain HTML/CSS/JavaScript, no build step, hosted free on GitHub Pages.

**Live site:** see the Vercel link in the repo's About box · **Demo with sample data:** https://amoschiu69.github.io/courtside/?demo=1

| Games | Game page (phone) | Box score |
|---|---|---|
| ![](screenshots/games.png) | ![](screenshots/phone-game.png) | ![](screenshots/box-score.png) |

*(Screenshots use demo mode's made-up sample data.)*

## Features

- **League switch** in the header: NBA, NFL, NBL, Premier League (EPL), Champions League (UCL) and A-League Men (ALM). The site remembers your choice; links can force one with `?league=nba`, `nfl`, `nbl`, `epl`, `ucl` or `alm`.
- **Football pages**: goal scorers on the results list, match stats, lineups with formations, goals and cards, live commentary, the league table with zones (Champions League places, relegation), and W-D-L records.
- **Games by day:** date strip in *your* time zone (ESPN groups games by US Eastern date; the app merges and re-splits them so an Australian visitor sees Sunday-night US games on Monday). Live games pulse and refresh every 20 seconds.
- **Game page:** score, quarter-by-quarter line score, venue/TV/attendance, then tabs:
  - *Summary:* game leaders, win-probability chart, key team stats, latest plays (pre-game: preview and injuries)
  - *Box score:* both teams, sortable by any column, starters marked, DNP reasons
  - *Play-by-play:* filter by quarter or scoring plays only
  - *Team stats:* every team stat as a head-to-head bar
- **Standings:** East and West with seeds, playoff (1–6) and play-in (7–10) markers, GB, last 10, streak
- **Search** players and teams (top-right search button). Uses all 30 current rosters, plus ESPN search for players not on a roster.
- **Player pages:** season averages (points, rebounds, assists, FG%/3P%/FT%, steals, blocks, turnovers, minutes), a game-by-game chart (PTS/REB/AST/3PM…), the full game log linked to each box score, regular season vs playoffs, and career averages by season
- **Team pages** with tabs:
  - *Overview:* schedule difficulty and the next 10 games rated Hard / Medium / Easy, upcoming games and recent results
  - *Schedule:* every game by month, each with the opponent's win % and a difficulty label
  - *Stats:* points for/against, differential, home/away, last 10, streak, record vs top-6 teams, plus ESPN team stats with league ranks
  - *Roster:* linked to player pages
- **Schedule difficulty** = average current win % of opponents (remaining, next 10, played so far), with home/away split, back-to-backs and games vs top-6 teams
- **Following:** star your teams; their games are pinned to the top. Saved in your browser.
- **News** from ESPN.
- Light and dark mode follow the device setting.

## How it works
- `index.html`: page shell and navigation (top tabs on desktop, bottom bar on phones)
- `style.css`: all styling
- `app.js`: data fetching, a small hash router (`#game-ID`, `#team-ID`, `#standings`…) and the views
- `demo/`: sample data in ESPN's JSON format (made by `tools/make_demo.py`, `tools/make_demo_nfl.py` for `demo/nfl/` `tools/make_demo_nbl.py` for `demo/nbl/` and `tools/make_demo_soccer.py` for `demo/epl/`, `demo/ucl/` and `demo/alm/`), used with `?demo=1`

Data comes from ESPN's public JSON endpoints (`site.api.espn.com`), fetched directly in the visitor's browser, so no server is needed. These endpoints are unofficial and undocumented, so they could change; the app shows a friendly error with a retry button if a request fails.

## Hosting and live data
Browsers block web pages from reading ESPN's JSON directly (ESPN doesn't send the CORS permission header), so ESPN requests must be forwarded through the site's own server.

**Recommended: Vercel (free).** `vercel.json` forwards `/proxy/site.api.espn.com/...` and `/proxy/site.web.api.espn.com/...` to ESPN, so data comes from the same site and nothing is blocked. `config.js` switches this on automatically on `*.vercel.app`. Import the GitHub repo at vercel.com (framework preset: Other) and deploy.

**Alternative:** a Cloudflare Worker (`worker/worker.js`), with its address in `config.js`, lets the GitHub Pages copy load live data too.

## Run locally
```bash
python3 -m http.server 8000
# open http://localhost:8000  (or http://localhost:8000/?demo=1)
```

Independent fan project. Not affiliated with the NBA or ESPN. Team names and logos belong to their owners.

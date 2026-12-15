"""Generate sample data in ESPN's JSON shape for Courtside's demo mode (?demo=1).

All players and results are made up. Team names and ESPN team ids are real so
the layout looks right. Run:  python tools/make_demo.py
"""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "demo"
OUT.mkdir(exist_ok=True)
rng = random.Random(11)

TEAMS = [  # id, abbr, location, name, color, conference
    (1, "ATL", "Atlanta", "Hawks", "c8102e", "E"), (2, "BOS", "Boston", "Celtics", "008348", "E"),
    (3, "NO", "New Orleans", "Pelicans", "0a2240", "W"), (4, "CHI", "Chicago", "Bulls", "ce1141", "E"),
    (5, "CLE", "Cleveland", "Cavaliers", "860038", "E"), (6, "DAL", "Dallas", "Mavericks", "0064b1", "W"),
    (7, "DEN", "Denver", "Nuggets", "0e2240", "W"), (8, "DET", "Detroit", "Pistons", "1d428a", "E"),
    (9, "GS", "Golden State", "Warriors", "1d428a", "W"), (10, "HOU", "Houston", "Rockets", "ce1141", "W"),
    (11, "IND", "Indiana", "Pacers", "002d62", "E"), (12, "LAC", "LA", "Clippers", "c8102e", "W"),
    (13, "LAL", "Los Angeles", "Lakers", "552583", "W"), (14, "MIA", "Miami", "Heat", "98002e", "E"),
    (15, "MIL", "Milwaukee", "Bucks", "00471b", "E"), (16, "MIN", "Minnesota", "Timberwolves", "0c2340", "W"),
    (17, "BKN", "Brooklyn", "Nets", "000000", "E"), (18, "NY", "New York", "Knicks", "1d428a", "E"),
    (19, "ORL", "Orlando", "Magic", "0077c0", "E"), (20, "PHI", "Philadelphia", "76ers", "1d428a", "E"),
    (21, "PHX", "Phoenix", "Suns", "29127a", "W"), (22, "POR", "Portland", "Trail Blazers", "e03a3e", "W"),
    (23, "SAC", "Sacramento", "Kings", "5a2d81", "W"), (24, "SA", "San Antonio", "Spurs", "c4ced4", "W"),
    (25, "OKC", "Oklahoma City", "Thunder", "007ac1", "W"), (26, "UTAH", "Utah", "Jazz", "002b5c", "W"),
    (27, "WSH", "Washington", "Wizards", "002b5c", "E"), (28, "TOR", "Toronto", "Raptors", "ce1141", "E"),
    (29, "MEM", "Memphis", "Grizzlies", "5d76a9", "W"), (30, "CHA", "Charlotte", "Hornets", "1d1160", "E"),
]
T = {t[0]: t for t in TEAMS}
FIRST = ["Jalen", "Marcus", "Theo", "Andre", "Kofi", "Luca", "Dante", "Reggie", "Malik", "Owen", "Isaiah", "Nico",
         "Darius", "Caleb", "Jonah", "Tyrese", "Elijah", "Mateo", "Quentin", "Rafael"]
LAST = ["Brooks", "Okafor", "Vance", "Kowalski", "Mensah", "Fischer", "Reyes", "Whitfield", "Abara", "Lindqvist",
        "Carver", "Ndiaye", "Holloway", "Sato", "Pryce", "Dunmore", "Ellery", "Varga", "Quill", "Hartman"]
POS = ["PG", "SG", "SF", "PF", "C", "G", "F", "F", "G", "C", "SG", "PF", "SF"]


def team_obj(tid):
    i, ab, loc, nm, col, _ = T[tid]
    return {"id": str(i), "abbreviation": ab, "location": loc, "name": nm, "displayName": f"{loc} {nm}",
            "shortDisplayName": nm, "color": col, "alternateColor": "ffffff",
            "logo": f"https://a.espncdn.com/i/teamlogos/nba/500/{ab.lower()}.png"}


def roster(tid):
    r = random.Random(tid)
    return [{"id": str(tid * 100 + k), "displayName": f"{r.choice(FIRST)} {r.choice(LAST)}",
             "jersey": str(r.randint(0, 45)), "position": {"abbreviation": POS[k]},
             "displayHeight": f"6' {r.randint(1, 11)}\"", "age": r.randint(20, 35)} for k in range(13)]


def short(name):
    f, l = name.split(" ", 1)
    return f"{f[0]}. {l}"


LABELS = ["MIN", "PTS", "FG", "3PT", "FT", "REB", "AST", "TO", "STL", "BLK", "OREB", "DREB", "PF", "+/-"]


def box_for(tid, team_pts, minutes_scale=1.0):
    ps = roster(tid)
    weights = [rng.uniform(0.5, 1.6) for _ in ps[:10]]
    tot = sum(weights)
    lines, totals = [], dict(fgm=0, fga=0, tpm=0, tpa=0, ftm=0, fta=0, reb=0, ast=0, to=0, stl=0, blk=0, oreb=0, dreb=0, pf=0)
    pts_left = team_pts
    for k, p in enumerate(ps):
        if k >= 10:
            lines.append({"athlete": {"id": p["id"], "displayName": p["displayName"], "shortName": short(p["displayName"]),
                                      "position": p["position"]}, "starter": False, "didNotPlay": True,
                          "reason": "Coach's decision", "stats": []})
            continue
        pts = round(team_pts * weights[k] / tot) if k < 9 else max(pts_left, 0)
        pts_left -= pts
        tpm = min(pts // 3, rng.randint(0, 4)); ftm = rng.randint(0, 4) if pts > 6 else 0
        fgm = max((pts - 3 * tpm - ftm) // 2 + tpm, tpm)
        fga = fgm + rng.randint(2, 9); tpa = tpm + rng.randint(0, 4); fta = ftm + rng.randint(0, 2)
        oreb, dreb = rng.randint(0, 3), rng.randint(1, 8)
        ast, to, stl, blk, pf = rng.randint(0, 9), rng.randint(0, 4), rng.randint(0, 3), rng.randint(0, 2), rng.randint(0, 4)
        mins = round((34 if k < 5 else 18) * minutes_scale + rng.randint(-4, 4))
        for key, v in dict(fgm=fgm, fga=fga, tpm=tpm, tpa=tpa, ftm=ftm, fta=fta, reb=oreb + dreb, ast=ast, to=to, stl=stl,
                           blk=blk, oreb=oreb, dreb=dreb, pf=pf).items():
            totals[key] += v
        actual_pts = 2 * (fgm - tpm) + 3 * tpm + ftm
        lines.append({"athlete": {"id": p["id"], "displayName": p["displayName"], "shortName": short(p["displayName"]),
                                  "position": p["position"]},
                      "starter": k < 5, "didNotPlay": False,
                      "stats": [str(mins), str(actual_pts), f"{fgm}-{fga}", f"{tpm}-{tpa}", f"{ftm}-{fta}", str(oreb + dreb),
                                str(ast), str(to), str(stl), str(blk), str(oreb), str(dreb), str(pf), f"{rng.randint(-12, 14):+d}"]})
    real_pts = sum(int(l["stats"][1]) for l in lines if l["stats"])
    t = totals
    tot_row = ["", str(real_pts), f"{t['fgm']}-{t['fga']}", f"{t['tpm']}-{t['tpa']}", f"{t['ftm']}-{t['fta']}", str(t["reb"]),
               str(t["ast"]), str(t["to"]), str(t["stl"]), str(t["blk"]), str(t["oreb"]), str(t["dreb"]), str(t["pf"]), ""]
    stats = [
        {"name": "fieldGoalsMade-fieldGoalsAttempted", "label": "FG", "displayValue": f"{t['fgm']}-{t['fga']}"},
        {"name": "fieldGoalPct", "label": "Field Goal %", "displayValue": f"{100 * t['fgm'] / max(t['fga'], 1):.1f}"},
        {"name": "threePointFieldGoalPct", "label": "Three Point %", "displayValue": f"{100 * t['tpm'] / max(t['tpa'], 1):.1f}"},
        {"name": "freeThrowPct", "label": "Free Throw %", "displayValue": f"{100 * t['ftm'] / max(t['fta'], 1):.1f}"},
        {"name": "totalRebounds", "label": "Rebounds", "displayValue": str(t["reb"])},
        {"name": "assists", "label": "Assists", "displayValue": str(t["ast"])},
        {"name": "steals", "label": "Steals", "displayValue": str(t["stl"])},
        {"name": "blocks", "label": "Blocks", "displayValue": str(t["blk"])},
        {"name": "turnovers", "label": "Turnovers", "displayValue": str(t["to"])},
        {"name": "pointsInPaint", "label": "Points in Paint", "displayValue": str(rng.randint(34, 62))},
        {"name": "fastBreakPoints", "label": "Fast Break Points", "displayValue": str(rng.randint(6, 24))},
        {"name": "largestLead", "label": "Largest Lead", "displayValue": str(rng.randint(2, 19))},
    ]
    return lines, tot_row, stats, real_pts


def quarters(total, n):
    parts = [rng.randint(22, 34) for _ in range(n)]
    parts[-1] += total - sum(parts)
    return parts


# (away, home, state, local_hour, extra)
GAMES = [
    (2, 18, "post", 11, {}), (13, 9, "post", 12, {}), (25, 7, "post", 12.5, {}),
    (14, 15, "in", 13, {"period": 3, "clock": "5:21"}), (21, 6, "in", 13.5, {"period": 4, "clock": "1:48"}),
    (5, 20, "pre", 14, {}), (10, 23, "pre", 14.5, {}), (16, 29, "pre", 15, {}),
]
TV = ["ESPN", "TNT", "NBA TV", "ABC", "League Pass"]
events = []
for gi, (aid, hid, state, hr, extra) in enumerate(GAMES):
    gid = str(401800000 + gi)
    date = (datetime(2025, 12, 25, 0, 0, tzinfo=timezone.utc) + timedelta(hours=hr)).isoformat().replace("+00:00", "Z")
    comp = {"id": gid, "date": date, "venue": {"fullName": f"{T[hid][2]} Arena"},
            "broadcasts": [{"market": "national", "names": [TV[gi % len(TV)]]}], "competitors": []}
    summary = {"header": {"competitions": [comp]}, "gameInfo": {"venue": {"fullName": f"{T[hid][2]} Arena"}}}
    periods = 4 if state == "post" else extra.get("period", 0)
    a_pts = rng.randint(98, 128) if state == "post" else (rng.randint(70, 92) if periods == 3 else rng.randint(95, 112)) if state == "in" else 0
    h_pts = rng.randint(98, 128) if state == "post" else (a_pts + rng.randint(-6, 6)) if state == "in" else 0
    if state == "post" and a_pts == h_pts:
        h_pts += 3
    box_players, box_teams, leaders = [], [], []
    for side, tid, pts in (("away", aid, a_pts), ("home", hid, h_pts)):
        c = {"id": str(tid), "homeAway": side, "team": team_obj(tid),
             "records": [{"name": "overall", "type": "total", "summary": f"{rng.randint(8, 22)}-{rng.randint(6, 20)}"}]}
        if state != "pre":
            lines, tot_row, tstats, real = box_for(tid, pts, 1.0 if state == "post" else periods / 4)
            pts = real
            c["score"] = str(real)
            c["linescores"] = [{"value": q, "displayValue": str(q)} for q in quarters(real, periods)]
            box_players.append({"team": team_obj(tid), "statistics": [{"labels": LABELS, "athletes": lines, "totals": tot_row}]})
            box_teams.append({"team": team_obj(tid), "homeAway": side, "statistics": tstats})
            played = [l for l in lines if l["stats"]]
            def lead(idx, name, disp, unit):
                best = max(played, key=lambda l: int(l["stats"][idx]))
                return {"name": name, "displayName": disp, "leaders": [{"displayValue": f"{best['stats'][idx]} {unit}", "athlete": best["athlete"]}]}
            tl = [lead(1, "points", "Points", "PTS"), lead(5, "rebounds", "Rebounds", "REB"), lead(6, "assists", "Assists", "AST")]
            leaders.append({"team": {"id": str(tid), "abbreviation": T[tid][1]}, "leaders": tl})
            c["leaders"] = tl
        else:
            c["score"] = ""
        if side == "away":
            a_pts = pts
        else:
            h_pts = pts
        comp["competitors"].append(c)
    if state == "post":
        for c in comp["competitors"]:
            c["winner"] = (c["homeAway"] == "home") == (h_pts > a_pts)
        st = {"type": {"state": "post", "completed": True, "description": "Final", "detail": "Final", "shortDetail": "Final"}}
    elif state == "in":
        p, clk = extra["period"], extra["clock"]
        st = {"period": p, "displayClock": clk, "type": {"state": "in", "completed": False, "description": "In Progress",
                                                         "detail": f"{clk} - {['1st', '2nd', '3rd', '4th'][p - 1]} Quarter",
                                                         "shortDetail": f"{clk} - {['1st', '2nd', '3rd', '4th'][p - 1]}"}}
    else:
        st = {"type": {"state": "pre", "completed": False, "description": "Scheduled", "detail": "Thu, December 25th",
                       "shortDetail": "12/25 - 7:00 PM EST"}}
    comp["status"] = st
    events.append({"id": gid, "date": date, "name": f"{T[aid][2]} {T[aid][3]} at {T[hid][2]} {T[hid][3]}",
                   "shortName": f"{T[aid][1]} @ {T[hid][1]}", "status": st, "competitions": [comp]})
    if state != "pre":
        summary["boxscore"] = {"players": box_players, "teams": box_teams}
        summary["leaders"] = leaders
        summary["gameInfo"]["attendance"] = rng.randint(15000, 20000)
        # plays + win probability
        plays, wp = [], []
        sa = sh = 0
        n_periods = periods
        target_a, target_h = a_pts, h_pts
        steps = 60 * n_periods
        names = {tid: [p["displayName"] for p in roster(tid)[:9]] for tid in (aid, hid)}
        for k in range(steps):
            per = k // 60 + 1
            secs = 720 - (k % 60) * 12
            side_tid = aid if rng.random() < 0.5 else hid
            rem_a, rem_h = target_a - sa, target_h - sh
            left = steps - k
            scoring = False
            val = 0
            if side_tid == aid and rem_a > 0 and rng.random() < min(1, rem_a / (left * 1.1)) * 2:
                val = min(rng.choice([2, 2, 3, 1]), rem_a); sa += val; scoring = True
            elif side_tid == hid and rem_h > 0 and rng.random() < min(1, rem_h / (left * 1.1)) * 2:
                val = min(rng.choice([2, 2, 3, 1]), rem_h); sh += val; scoring = True
            if k == steps - 1:
                sa, sh = target_a, target_h
            who = rng.choice(names[side_tid])
            text = (f"{who} makes {'three point jumper' if val == 3 else 'free throw' if val == 1 else 'driving layup'}"
                    if scoring else rng.choice([f"{who} misses jumper", f"{who} defensive rebound", f"{who} bad pass (turnover)",
                                                f"{who} personal foul", f"{who} misses three point jumper"]))
            plays.append({"id": f"{gid}{k}", "text": text, "period": {"number": per, "displayValue": f"{per} Quarter"},
                          "clock": {"displayValue": f"{secs // 60}:{secs % 60:02d}"}, "scoringPlay": scoring,
                          "scoreValue": val, "team": {"id": str(side_tid)}, "awayScore": sa, "homeScore": sh})
            frac = (k + 1) / (240)
            diff = sh - sa
            pwin = 1 / (1 + pow(2.718, -(diff * (0.08 + 0.25 * frac))))
            wp.append({"playId": f"{gid}{k}", "homeWinPercentage": round(pwin, 3)})
        if state == "post":
            wp[-1]["homeWinPercentage"] = 1.0 if h_pts > a_pts else 0.0
        summary["plays"] = plays
        summary["winprobability"] = wp
    else:
        summary["boxscore"] = {"players": [], "teams": []}
        summary["injuries"] = [{"team": {"abbreviation": T[aid][1]}, "injuries": [
            {"athlete": {"displayName": roster(aid)[2]["displayName"]}, "status": "Questionable"}]}]
    (OUT / f"summary_{gid}.json").write_text(json.dumps(summary))

(OUT / "scoreboard.json").write_text(json.dumps({"events": events}))

# standings
def score_stats(tid, w):
    ppg = round(106 + 14 * w / 28 + (tid % 5) * 0.7, 1)
    opp = round(121 - 14 * w / 28 + (tid % 3) * 0.8, 1)
    return [{"name": "avgPointsFor", "abbreviation": "PPG", "displayValue": f"{ppg:.1f}", "value": ppg},
            {"name": "avgPointsAgainst", "abbreviation": "OPP PPG", "displayValue": f"{opp:.1f}", "value": opp},
            {"name": "differential", "abbreviation": "DIFF", "displayValue": f"{ppg - opp:+.1f}", "value": ppg - opp}]

def conf(code, name):
    ts = [t for t in TEAMS if t[5] == code]
    recs = sorted(((rng.randint(6, 24), t) for t in ts), key=lambda x: -x[0])
    lead_w = recs[0][0]
    entries = []
    for seed, (w, t) in enumerate(recs, 1):
        l = 28 - w
        entries.append({"team": team_obj(t[0]) | {"logos": [{"href": team_obj(t[0])["logo"]}]}, "stats": [
            {"name": "wins", "displayValue": str(w), "value": w}, {"name": "losses", "displayValue": str(l), "value": l},
            {"name": "winPercent", "displayValue": f"{w / 28:.3f}".lstrip("0"), "value": w / 28},
            {"name": "gamesBehind", "displayValue": "-" if seed == 1 else f"{(lead_w - w):.1f}", "value": lead_w - w},
            {"name": "playoffSeed", "displayValue": str(seed), "value": seed},
            {"name": "streak", "displayValue": rng.choice(["W", "L"]) + str(rng.randint(1, 5))},
            {"name": "Last Ten Games", "type": "lasttengames", "abbreviation": "L10", "displayValue": f"{min(w, 10) - rng.randint(0, 3)}-{10 - (min(w, 10) - rng.randint(0, 3))}"},
        ] + score_stats(t[0], w)})
    return {"name": name, "abbreviation": code, "standings": {"entries": entries}}

(OUT / "standings.json").write_text(json.dumps({"seasons": [{"displayName": "2025-26"}],
                                                "children": [conf("E", "Eastern Conference"), conf("W", "Western Conference")]}))
(OUT / "teams.json").write_text(json.dumps({"sports": [{"leagues": [{"teams": [{"team": team_obj(t[0])} for t in TEAMS]}]}]}))

# per-team pages (all 30)
for t in TEAMS:
    tid = t[0]
    (OUT / f"team_{tid}.json").write_text(json.dumps({"team": team_obj(tid) | {
        "record": {"items": [{"type": "total", "summary": f"{rng.randint(8, 22)}-{rng.randint(6, 20)}"}]},
        "standingSummary": f"{rng.randint(1, 15)}th in {'Eastern' if t[5] == 'E' else 'Western'} Conference".replace("1th", "1st").replace("2th", "2nd").replace("3th", "3rd").replace("11st", "11th").replace("12nd", "12th").replace("13rd", "13th")}}))
    evs = []
    opps = [x[0] for x in TEAMS if x[0] != tid]
    start = datetime(2025, 10, 22, 0, 30, tzinfo=timezone.utc)
    day = 0
    for k in range(82):
        day += rng.choice([1, 2, 2, 2, 3])          # some back-to-backs
        opp = opps[(k * 7 + tid) % len(opps)]
        home = rng.random() < 0.5
        date = (start + timedelta(days=day)).isoformat().replace("+00:00", "Z")
        done = k < 30
        ms, os_ = rng.randint(95, 130), rng.randint(95, 130)
        if ms == os_: ms += 2
        def comp_(i, ha, sc, win):
            c = {"id": str(i), "homeAway": ha, "team": team_obj(i)}
            if done:
                c["score"] = {"value": float(sc), "displayValue": str(sc)}; c["winner"] = win
            return c
        evs.append({"id": str(401700000 + tid * 100 + k), "date": date, "competitions": [{"date": date,
                    "status": {"type": {"state": "post" if done else "pre", "completed": done, "shortDetail": "Final" if done else ""}},
                    "competitors": [comp_(tid, "home" if home else "away", ms, ms > os_), comp_(opp, "away" if home else "home", os_, os_ > ms)]}]})
    (OUT / f"schedule_{tid}.json").write_text(json.dumps({"events": evs}))
    (OUT / f"roster_{tid}.json").write_text(json.dumps({"athletes": roster(tid)}))

(OUT / "news.json").write_text(json.dumps({"articles": [
    {"headline": h, "description": d, "published": f"2025-12-2{i}T10:00:00Z", "links": {"web": {"href": "#news"}}}
    for i, (h, d) in enumerate([
        ("Sample headline: Christmas Day slate preview", "Demo article. Live news from ESPN appears here when demo mode is off."),
        ("Sample headline: Rookie watch, December", "Demo article used to show the layout of the news page."),
        ("Sample headline: Trade deadline primer", "Demo article. Tap a real article to open it on ESPN."),
        ("Sample headline: Injury report roundup", "Demo article used to show the layout of the news page."),
    ], 1)]}))
# player game log (ESPN gamelog shape) used for every player in demo mode
GL_LABELS = ["MIN", "FG", "FG%", "3PT", "3P%", "FT", "FT%", "REB", "AST", "BLK", "STL", "PF", "TO", "PTS"]
gl_events, gl_rows = {}, []
for k in range(28):
    eid = str(401750000 + k)
    opp = TEAMS[(k * 5) % 30]
    fgm, fga = rng.randint(5, 13), 0; fga = fgm + rng.randint(4, 10)
    tpm = rng.randint(0, 6); tpa = tpm + rng.randint(1, 6); tpm = min(tpm, fgm)
    ftm = rng.randint(1, 9); fta = ftm + rng.randint(0, 3)
    pts = 2 * (fgm - tpm) + 3 * tpm + ftm
    win = rng.random() < 0.55
    a, b = rng.randint(100, 128), rng.randint(95, 122)
    hi, lo = max(a, b), min(a, b)
    gl_events[eid] = {"id": eid, "gameDate": (datetime(2025, 10, 23, 0, 30, tzinfo=timezone.utc) + timedelta(days=2 * k)).isoformat().replace("+00:00", "Z"),
                      "atVs": "vs" if k % 2 else "@", "opponent": {"id": str(opp[0]), "abbreviation": opp[1], "displayName": f"{opp[2]} {opp[3]}"},
                      "gameResult": "W" if win else "L", "score": f"{hi}-{lo}" if win else f"{lo}-{hi}"}
    gl_rows.append({"eventId": eid, "stats": [str(rng.randint(28, 38)), f"{fgm}-{fga}", f"{100 * fgm / fga:.1f}", f"{tpm}-{tpa}",
                    f"{100 * tpm / tpa:.1f}", f"{ftm}-{fta}", f"{100 * ftm / max(fta, 1):.1f}", str(rng.randint(2, 11)),
                    str(rng.randint(1, 10)), str(rng.randint(0, 2)), str(rng.randint(0, 3)), str(rng.randint(0, 4)), str(rng.randint(0, 5)), str(pts)]})
(OUT / "gamelog.json").write_text(json.dumps({"labels": GL_LABELS, "events": gl_events, "seasonTypes": [
    {"displayName": "2025-26 Regular Season", "categories": [{"type": "event", "displayName": "season", "events": gl_rows[::-1]}]}]}))
(OUT / "athlete_stats.json").write_text(json.dumps({"categories": [{"name": "averages", "displayName": "Averages",
    "labels": ["GP", "MIN", "PTS", "REB", "AST", "FG%", "3P%", "FT%"],
    "statistics": [{"season": {"year": y, "displayName": f"{y - 1}-{str(y)[2:]}"}, "teamSlug": "sample",
                    "stats": [str(rng.randint(55, 80)), f"{rng.uniform(26, 36):.1f}", f"{rng.uniform(12, 27):.1f}", f"{rng.uniform(3, 9):.1f}",
                              f"{rng.uniform(2, 8):.1f}", f"{rng.uniform(43, 52):.1f}", f"{rng.uniform(32, 40):.1f}", f"{rng.uniform(75, 90):.1f}"]}
                   for y in range(2021, 2026)]}]}))
(OUT / "team_stats.json").write_text(json.dumps({"results": {"stats": {"categories": [
    {"name": "offensive", "displayName": "Offense", "stats": [
        {"name": "avgPoints", "displayName": "Points per game", "displayValue": "116.2", "rankDisplayValue": "8th"},
        {"name": "fieldGoalPct", "displayName": "Field goal %", "displayValue": "47.9", "rankDisplayValue": "6th"},
        {"name": "threePointPct", "displayName": "3-point %", "displayValue": "36.8", "rankDisplayValue": "11th"},
        {"name": "avgAssists", "displayName": "Assists per game", "displayValue": "27.4", "rankDisplayValue": "5th"}]},
    {"name": "defensive", "displayName": "Defense", "stats": [
        {"name": "avgDefensiveRebounds", "displayName": "Defensive rebounds", "displayValue": "33.9", "rankDisplayValue": "14th"},
        {"name": "avgSteals", "displayName": "Steals per game", "displayValue": "8.1", "rankDisplayValue": "9th"},
        {"name": "avgBlocks", "displayName": "Blocks per game", "displayValue": "5.6", "rankDisplayValue": "7th"}]}]}}}))
print("demo files:", len(list(OUT.glob("*.json"))))

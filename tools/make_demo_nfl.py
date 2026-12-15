"""Generate NFL sample data in ESPN's JSON shape for Courtside's demo mode (?demo=1&league=nfl).

All players and results are made up. Team names and ESPN team ids are real so
the layout looks right. Run:  python tools/make_demo_nfl.py
"""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "demo" / "nfl"
OUT.mkdir(parents=True, exist_ok=True)
rng = random.Random(7)

TEAMS = [  # id, abbr, location, name, color, conference, division
    (1, "ATL", "Atlanta", "Falcons", "a71930", "NFC", "South"), (2, "BUF", "Buffalo", "Bills", "00338d", "AFC", "East"),
    (3, "CHI", "Chicago", "Bears", "0b162a", "NFC", "North"), (4, "CIN", "Cincinnati", "Bengals", "fb4f14", "AFC", "North"),
    (5, "CLE", "Cleveland", "Browns", "311d00", "AFC", "North"), (6, "DAL", "Dallas", "Cowboys", "041e42", "NFC", "East"),
    (7, "DEN", "Denver", "Broncos", "fb4f14", "AFC", "West"), (8, "DET", "Detroit", "Lions", "0076b6", "NFC", "North"),
    (9, "GB", "Green Bay", "Packers", "203731", "NFC", "North"), (10, "TEN", "Tennessee", "Titans", "4b92db", "AFC", "South"),
    (11, "IND", "Indianapolis", "Colts", "002c5f", "AFC", "South"), (12, "KC", "Kansas City", "Chiefs", "e31837", "AFC", "West"),
    (13, "LV", "Las Vegas", "Raiders", "000000", "AFC", "West"), (14, "LAR", "Los Angeles", "Rams", "003594", "NFC", "West"),
    (15, "MIA", "Miami", "Dolphins", "008e97", "AFC", "East"), (16, "MIN", "Minnesota", "Vikings", "4f2683", "NFC", "North"),
    (17, "NE", "New England", "Patriots", "002244", "AFC", "East"), (18, "NO", "New Orleans", "Saints", "d3bc8d", "NFC", "South"),
    (19, "NYG", "New York", "Giants", "0b2265", "NFC", "East"), (20, "NYJ", "New York", "Jets", "125740", "AFC", "East"),
    (21, "PHI", "Philadelphia", "Eagles", "004c54", "NFC", "East"), (22, "ARI", "Arizona", "Cardinals", "97233f", "NFC", "West"),
    (23, "PIT", "Pittsburgh", "Steelers", "000000", "AFC", "North"), (24, "LAC", "Los Angeles", "Chargers", "0080c6", "AFC", "West"),
    (25, "SF", "San Francisco", "49ers", "aa0000", "NFC", "West"), (26, "SEA", "Seattle", "Seahawks", "002244", "NFC", "West"),
    (27, "TB", "Tampa Bay", "Buccaneers", "d50a0a", "NFC", "South"), (28, "WSH", "Washington", "Commanders", "5a1414", "NFC", "East"),
    (29, "CAR", "Carolina", "Panthers", "0085ca", "NFC", "South"), (30, "JAX", "Jacksonville", "Jaguars", "006778", "AFC", "South"),
    (33, "BAL", "Baltimore", "Ravens", "241773", "AFC", "North"), (34, "HOU", "Houston", "Texans", "03202f", "AFC", "South"),
]
T = {t[0]: t for t in TEAMS}
FIRST = ["Jalen", "Marcus", "Theo", "Andre", "Kofi", "Luca", "Dante", "Reggie", "Malik", "Owen", "Isaiah", "Nico",
         "Darius", "Caleb", "Jonah", "Tyrese", "Elijah", "Mateo", "Quentin", "Rafael"]
LAST = ["Brooks", "Okafor", "Vance", "Kowalski", "Mensah", "Fischer", "Reyes", "Whitfield", "Abara", "Lindqvist",
        "Carver", "Ndiaye", "Holloway", "Sato", "Pryce", "Dunmore", "Ellery", "Varga", "Quill", "Hartman"]
OFF = ["QB", "RB", "WR", "WR", "WR", "TE", "OT", "OT", "G", "G", "C"]
DEF = ["DE", "DE", "DT", "DT", "LB", "LB", "LB", "CB", "CB", "S", "S"]
ST = ["K", "P"]


def team_obj(tid):
    i, ab, loc, nm, col, _, _ = T[tid]
    return {"id": str(i), "abbreviation": ab, "location": loc, "name": nm, "displayName": f"{loc} {nm}",
            "shortDisplayName": nm, "color": col, "alternateColor": "ffffff",
            "logo": f"https://a.espncdn.com/i/teamlogos/nfl/500/{ab.lower()}.png"}


def roster(tid):
    r = random.Random(tid * 3)
    out = []
    for k, pos in enumerate(OFF + DEF + ST):
        out.append({"id": str(tid * 1000 + k), "displayName": f"{r.choice(FIRST)} {r.choice(LAST)}", "jersey": str(r.randint(1, 99)),
                    "position": {"abbreviation": pos}, "displayHeight": f"6' {r.randint(0, 6)}\"", "displayWeight": f"{r.randint(185, 320)} lbs",
                    "age": r.randint(21, 34)})
    return out


def short(n):
    f, l = n.split(" ", 1)
    return f"{f[0]}. {l}"


def ath(p):
    return {"id": p["id"], "displayName": p["displayName"], "shortName": short(p["displayName"]), "position": p["position"]}


def box_for(tid, pts):
    ps = roster(tid)
    qb, rb, wrs, te, defs = ps[0], ps[1], ps[2:5], ps[5], ps[11:22]
    cmp_, att = rng.randint(16, 28), 0
    att = cmp_ + rng.randint(5, 12)
    pyds = rng.randint(170, 340)
    ptd, ints = min(pts // 7, rng.randint(0, 3)), rng.randint(0, 2)
    car, ryds = rng.randint(12, 24), rng.randint(45, 140)
    rtd = max(0, min(pts // 7 - ptd, rng.randint(0, 2)))
    rec_split = [rng.uniform(.5, 1.5) for _ in range(4)]
    s = sum(rec_split)
    recs = [(p, max(1, round(cmp_ * w / s)), round(pyds * w / s)) for p, w in zip(wrs + [te], rec_split)]
    cats = [
        {"name": "passing", "text": f"{T[tid][3]} Passing", "labels": ["C/ATT", "YDS", "AVG", "TD", "INT", "SACKS", "QBR", "RTG"],
         "athletes": [{"athlete": ath(qb), "stats": [f"{cmp_}/{att}", str(pyds), f"{pyds / att:.1f}", str(ptd), str(ints),
                                                     f"{rng.randint(0, 4)}-{rng.randint(0, 25)}", f"{rng.uniform(30, 85):.1f}", f"{rng.uniform(70, 125):.1f}"]}],
         "totals": [f"{cmp_}/{att}", str(pyds), f"{pyds / att:.1f}", str(ptd), str(ints), "", "", ""]},
        {"name": "rushing", "text": f"{T[tid][3]} Rushing", "labels": ["CAR", "YDS", "AVG", "TD", "LONG"],
         "athletes": [{"athlete": ath(rb), "stats": [str(car), str(ryds), f"{ryds / car:.1f}", str(rtd), str(rng.randint(8, 40))]},
                      {"athlete": ath(qb), "stats": ["3", str(rng.randint(0, 25)), "4.0", "0", "11"]}],
         "totals": [str(car + 3), str(ryds), f"{ryds / car:.1f}", str(rtd), ""]},
        {"name": "receiving", "text": f"{T[tid][3]} Receiving", "labels": ["REC", "YDS", "AVG", "TD", "LONG", "TGTS"],
         "athletes": [{"athlete": ath(p), "stats": [str(c), str(y), f"{y / max(c, 1):.1f}", str(1 if i < ptd else 0), str(rng.randint(10, 45)), str(c + rng.randint(1, 4))]}
                      for i, (p, c, y) in enumerate(recs)], "totals": [str(cmp_), str(pyds), "", str(ptd), "", ""]},
        {"name": "defensive", "text": f"{T[tid][3]} Defense", "labels": ["TOT", "SOLO", "SACKS", "TFL", "PD", "QB HTS", "TD"],
         "athletes": [{"athlete": ath(p), "stats": [str(t), str(max(0, t - rng.randint(0, 3))), str(rng.choice([0, 0, 0, 1, 1.5])), str(rng.randint(0, 2)),
                                                    str(rng.randint(0, 2)), str(rng.randint(0, 2)), "0"]} for p, t in ((p, rng.randint(1, 9)) for p in defs[:8])],
         "totals": []},
    ]
    tstats = [
        {"name": "firstDowns", "label": "1st Downs", "displayValue": str(rng.randint(14, 27))},
        {"name": "thirdDownEff", "label": "3rd down efficiency", "displayValue": f"{rng.randint(3, 8)}-{rng.randint(10, 15)}"},
        {"name": "totalYards", "label": "Total Yards", "displayValue": str(pyds + ryds)},
        {"name": "netPassingYards", "label": "Passing", "displayValue": str(pyds)},
        {"name": "rushingYards", "label": "Rushing", "displayValue": str(ryds)},
        {"name": "turnovers", "label": "Turnovers", "displayValue": str(ints + rng.randint(0, 1))},
        {"name": "totalPenaltiesYards", "label": "Penalties", "displayValue": f"{rng.randint(3, 9)}-{rng.randint(20, 80)}"},
        {"name": "possessionTime", "label": "Possession", "displayValue": f"{rng.randint(26, 34)}:{rng.randint(0, 59):02d}"},
    ]
    leaders = [
        {"name": "passingYards", "displayName": "Passing Yards", "leaders": [{"displayValue": f"{cmp_}/{att}, {pyds} YDS, {ptd} TD, {ints} INT", "athlete": ath(qb)}]},
        {"name": "rushingYards", "displayName": "Rushing Yards", "leaders": [{"displayValue": f"{car} CAR, {ryds} YDS, {rtd} TD", "athlete": ath(rb)}]},
        {"name": "receivingYards", "displayName": "Receiving Yards",
         "leaders": [{"displayValue": f"{max(recs, key=lambda r: r[2])[1]} REC, {max(recs, key=lambda r: r[2])[2]} YDS", "athlete": ath(max(recs, key=lambda r: r[2])[0])}]},
    ]
    return {"team": team_obj(tid), "statistics": cats}, tstats, leaders


def quarters(total, n):
    pts = [0] * n
    left = total
    for _ in range(40):
        if left <= 0:
            break
        v = min(rng.choice([7, 7, 3, 3, 6, 2]), left)
        pts[rng.randrange(n)] += v
        left -= v
    pts[-1] += left
    return pts


GAMES = [(17, 2, "post", 5, {}), (6, 21, "post", 5, {}), (12, 7, "in", 8, {"period": 3, "clock": "6:12"}),
         (25, 26, "in", 8.4, {"period": 2, "clock": "0:48"}), (8, 9, "pre", 12.3, {}), (14, 22, "pre", 12.3, {})]
TV = ["CBS", "FOX", "NBC", "ESPN", "Prime Video"]
events = []
SCORES = [3, 6, 7, 10, 13, 14, 17, 20, 21, 23, 24, 27, 28, 30, 31, 34]
for gi, (aid, hid, state, hr, extra) in enumerate(GAMES):
    gid = str(401900000 + gi)
    date = (datetime(2026, 12, 20, 0, 0, tzinfo=timezone.utc) + timedelta(hours=hr)).isoformat().replace("+00:00", "Z")
    comp = {"id": gid, "date": date, "venue": {"fullName": f"{T[hid][2]} Stadium"},
            "broadcasts": [{"market": "national", "names": [TV[gi % len(TV)]]}], "competitors": []}
    summary = {"header": {"competitions": [comp]}, "gameInfo": {"venue": {"fullName": f"{T[hid][2]} Stadium"}}}
    periods = 4 if state == "post" else extra.get("period", 0)
    a_pts = rng.choice(SCORES) if state != "pre" else 0
    h_pts = rng.choice(SCORES) if state != "pre" else 0
    if state == "post" and a_pts == h_pts:
        h_pts += 3
    if state == "in":
        a_pts, h_pts = round(a_pts * periods / 4), round(h_pts * periods / 4)
    box_players, box_teams, leaders = [], [], []
    for side, tid, pts in (("away", aid, a_pts), ("home", hid, h_pts)):
        w = rng.randint(4, 11)
        c = {"id": str(tid), "homeAway": side, "team": team_obj(tid), "records": [{"type": "total", "summary": f"{w}-{14 - w}"}]}
        if state != "pre":
            bp, ts, ld = box_for(tid, pts)
            c["score"] = str(pts)
            c["linescores"] = [{"value": q, "displayValue": str(q)} for q in quarters(pts, periods)]
            box_players.append(bp)
            box_teams.append({"team": team_obj(tid), "homeAway": side, "statistics": ts})
            leaders.append({"team": {"id": str(tid), "abbreviation": T[tid][1]}, "leaders": ld})
            c["leaders"] = ld
        else:
            c["score"] = ""
        comp["competitors"].append(c)
    if state == "post":
        for c in comp["competitors"]:
            c["winner"] = (c["homeAway"] == "home") == (h_pts > a_pts)
        st = {"type": {"state": "post", "completed": True, "detail": "Final", "shortDetail": "Final"}}
    elif state == "in":
        p, clk = extra["period"], extra["clock"]
        st = {"period": p, "displayClock": clk, "type": {"state": "in", "completed": False,
              "detail": f"{clk} - {['1st', '2nd', '3rd', '4th'][p - 1]} Quarter", "shortDetail": f"{clk} - {['1st', '2nd', '3rd', '4th'][p - 1]}"}}
    else:
        st = {"type": {"state": "pre", "completed": False, "detail": "Sun, December 20th", "shortDetail": "12/20 - 8:20 PM EST"}}
    comp["status"] = st
    events.append({"id": gid, "date": date, "shortName": f"{T[aid][1]} @ {T[hid][1]}", "status": st, "competitions": [comp]})
    if state != "pre":
        summary["boxscore"] = {"players": box_players, "teams": box_teams}
        summary["leaders"] = leaders
        summary["gameInfo"]["attendance"] = rng.randint(60000, 80000)
        # drives with plays (NFL summaries have drives, not a flat plays list)
        drives, wp = [], []
        sa = sh = 0
        a_q = comp["competitors"][0]["linescores"]
        h_q = comp["competitors"][1]["linescores"]
        k = 0
        for per in range(1, periods + 1):
            need = [(aid, a_q[per - 1]["value"]), (hid, h_q[per - 1]["value"])]
            pieces = []
            for tid, v in need:
                while v > 0:
                    x = 7 if v >= 7 else 3 if v >= 3 else v
                    pieces.append((tid, x)); v -= x
            n_drives = max(len(pieces) + 2, 4)
            for d in range(n_drives):
                tid = pieces[d][0] if d < len(pieces) else rng.choice([aid, hid])
                val = pieces[d][1] if d < len(pieces) else 0
                who = rng.choice(roster(tid)[:6])["displayName"]
                plays = []
                n = rng.randint(3, 8)
                for j in range(n):
                    k += 1
                    secs = max(0, 900 - int((d * n + j) * 900 / (n_drives * n + 1)))
                    last = j == n - 1
                    scoring = last and val > 0
                    if scoring:
                        if tid == aid: sa += val
                        else: sh += val
                    text = (f"{who} {'pass complete, TOUCHDOWN' if val >= 6 else 'field goal is GOOD'}" if scoring
                            else rng.choice([f"{who} rush for {rng.randint(-2, 12)} yards", f"{who} pass complete for {rng.randint(3, 25)} yards",
                                             f"{who} pass incomplete", "Punt, fair catch" if last else f"{who} rush for 3 yards"]))
                    plays.append({"id": f"{gid}{k}", "text": text, "period": {"number": per}, "clock": {"displayValue": f"{secs // 60}:{secs % 60:02d}"},
                                  "scoringPlay": scoring, "awayScore": sa, "homeScore": sh})
                    diff = sh - sa
                    frac = ((per - 1) + (900 - secs) / 900) / 4
                    wp.append({"playId": f"{gid}{k}", "homeWinPercentage": round(1 / (1 + 2.718 ** (-(diff * (0.05 + 0.25 * frac)))), 3)})
                drives.append({"id": f"{gid}d{len(drives)}", "team": {"id": str(tid), "abbreviation": T[tid][1]},
                               "description": f"{n} plays, {rng.randint(5, 75)} yards", "result": "Touchdown" if val >= 6 else "Field Goal" if val == 3 else "Punt",
                               "plays": plays})
        if state == "post":
            wp[-1]["homeWinPercentage"] = 1.0 if h_pts > a_pts else 0.0
        summary["drives"] = {"previous": drives[:-1], "current": drives[-1]} if state == "in" else {"previous": drives}
        summary["winprobability"] = wp
    else:
        summary["boxscore"] = {"players": [], "teams": []}
        summary["injuries"] = [{"team": {"abbreviation": T[aid][1]}, "injuries": [
            {"athlete": {"displayName": roster(aid)[2]["displayName"]}, "status": "Questionable"}]}]
    (OUT / f"summary_{gid}.json").write_text(json.dumps(summary))
(OUT / "scoreboard.json").write_text(json.dumps({"events": events}))

# standings: conference -> division -> entries (ESPN can nest like this; the app handles both)
rec_by = {}
def entry(t, seed):
    w = rec_by[t[0]]
    l = 14 - w
    pf = round(22 * 14 + (w - 7) * 25 + rng.randint(-30, 30))
    pa = round(22 * 14 - (w - 7) * 25 + rng.randint(-30, 30))
    return {"team": team_obj(t[0]), "stats": [
        {"name": "wins", "displayValue": str(w), "value": w}, {"name": "losses", "displayValue": str(l), "value": l},
        {"name": "ties", "displayValue": "0", "value": 0}, {"name": "winPercent", "displayValue": f"{w / 14:.3f}".lstrip("0"), "value": w / 14},
        {"name": "playoffSeed", "displayValue": str(seed), "value": seed},
        {"name": "pointsFor", "abbreviation": "PF", "displayValue": str(pf), "value": pf},
        {"name": "pointsAgainst", "abbreviation": "PA", "displayValue": str(pa), "value": pa},
        {"name": "differential", "abbreviation": "DIFF", "displayValue": f"{pf - pa:+d}", "value": pf - pa},
        {"name": "streak", "displayValue": rng.choice(["W", "L"]) + str(rng.randint(1, 4))}]}
for t in TEAMS:
    rec_by[t[0]] = rng.randint(2, 12)
children = []
for conf in ("AFC", "NFC"):
    ct = sorted([t for t in TEAMS if t[5] == conf], key=lambda t: -rec_by[t[0]])
    seed = {t[0]: i + 1 for i, t in enumerate(ct)}
    divs = []
    for dv in ("East", "North", "South", "West"):
        dt = sorted([t for t in ct if t[6] == dv], key=lambda t: -rec_by[t[0]])
        divs.append({"name": f"{conf} {dv}", "standings": {"entries": [entry(t, seed[t[0]]) for t in dt]}})
    children.append({"name": f"{'American' if conf == 'AFC' else 'National'} Football Conference", "abbreviation": conf, "children": divs})
(OUT / "standings.json").write_text(json.dumps({"seasons": [{"displayName": "2026"}], "children": children}))
(OUT / "teams.json").write_text(json.dumps({"sports": [{"leagues": [{"teams": [{"team": team_obj(t[0])} for t in TEAMS]}]}]}))

for t in TEAMS:
    tid = t[0]
    w = rec_by[tid]
    (OUT / f"team_{tid}.json").write_text(json.dumps({"team": team_obj(tid) | {
        "record": {"items": [{"type": "total", "summary": f"{w}-{14 - w}"}]}, "standingSummary": f"in {t[5]} {t[6]}"}}))
    opps = [x[0] for x in TEAMS if x[0] != tid]
    evs = []
    start = datetime(2026, 9, 11, 17, 0, tzinfo=timezone.utc)
    for k in range(17):
        opp = opps[(k * 5 + tid) % len(opps)]
        home = k % 2 == 0
        date = (start + timedelta(days=7 * k + (k >= 9) * 7)).isoformat().replace("+00:00", "Z")
        done = k < 14
        ms, os_ = rng.choice(SCORES), rng.choice(SCORES)
        if ms == os_: ms += 3
        def comp_(i, ha, sc, win):
            c = {"id": str(i), "homeAway": ha, "team": team_obj(i)}
            if done:
                c["score"] = {"value": float(sc), "displayValue": str(sc)}; c["winner"] = win
            return c
        evs.append({"id": str(401800000 + tid * 100 + k), "date": date, "competitions": [{"date": date,
                    "status": {"type": {"state": "post" if done else "pre", "completed": done, "shortDetail": "Final" if done else ""}},
                    "competitors": [comp_(tid, "home" if home else "away", ms, ms > os_), comp_(opp, "away" if home else "home", os_, os_ > ms)]}]})
    (OUT / f"schedule_{tid}.json").write_text(json.dumps({"events": evs}))
    ps = roster(tid)
    (OUT / f"roster_{tid}.json").write_text(json.dumps({"athletes": [
        {"position": "offense", "items": ps[:11]}, {"position": "defense", "items": ps[11:22]}, {"position": "specialTeam", "items": ps[22:]}]}))

(OUT / "news.json").write_text(json.dumps({"articles": [
    {"headline": h, "description": "Demo article. Live NFL news from ESPN appears here when demo mode is off.",
     "published": f"2026-12-1{i}T10:00:00Z", "links": {"web": {"href": "#news"}}}
    for i, h in enumerate(["Sample headline: Week 16 playoff picture", "Sample headline: MVP race tightens",
                           "Sample headline: Injury report roundup", "Sample headline: Rookie of the Year watch"], 1)]}))

# quarterback game log: labels span two categories (passing, rushing), so some labels repeat
GL_LABELS = ["CMP", "ATT", "YDS", "CMP%", "AVG", "TD", "INT", "LNG", "SACK", "RTG", "CAR", "YDS", "AVG", "TD", "LNG"]
gl_events, gl_rows = {}, []
for k in range(14):
    eid = str(401850000 + k)
    opp = TEAMS[(k * 3) % 32]
    c = rng.randint(15, 30); a = c + rng.randint(5, 12); y = rng.randint(160, 360); td = rng.randint(0, 4)
    car = rng.randint(1, 8); ry = rng.randint(-2, 45)
    win = rng.random() < 0.6
    s1, s2 = rng.choice(SCORES), rng.choice(SCORES)
    hi, lo = max(s1, s2) + (s1 == s2) * 3, min(s1, s2)
    gl_events[eid] = {"id": eid, "gameDate": (datetime(2026, 9, 13, 17, 0, tzinfo=timezone.utc) + timedelta(days=7 * k)).isoformat().replace("+00:00", "Z"),
                      "atVs": "vs" if k % 2 else "@", "opponent": {"id": str(opp[0]), "abbreviation": opp[1]},
                      "gameResult": "W" if win else "L", "score": f"{hi}-{lo}" if win else f"{lo}-{hi}"}
    gl_rows.append({"eventId": eid, "stats": [str(c), str(a), str(y), f"{100 * c / a:.1f}", f"{y / a:.1f}", str(td), str(rng.randint(0, 2)),
                                              str(rng.randint(20, 60)), str(rng.randint(0, 4)), f"{rng.uniform(70, 125):.1f}",
                                              str(car), str(ry), f"{ry / car:.1f}", str(rng.choice([0, 0, 0, 1])), str(rng.randint(2, 20))]})
(OUT / "gamelog.json").write_text(json.dumps({"labels": GL_LABELS, "events": gl_events,
    "categories": [{"name": "passing", "displayName": "Passing", "count": 10}, {"name": "rushing", "displayName": "Rushing", "count": 5}],
    "seasonTypes": [{"displayName": "2026 Regular Season", "categories": [{"type": "event", "events": gl_rows[::-1]}]}]}))
(OUT / "athlete_stats.json").write_text(json.dumps({"categories": [
    {"name": "passing", "displayName": "Passing", "labels": ["GP", "CMP", "ATT", "CMP%", "YDS", "TD", "INT", "RTG"],
     "statistics": [{"season": {"year": y, "displayName": str(y)}, "stats": [str(rng.randint(12, 17)), str(rng.randint(250, 420)), str(rng.randint(400, 620)),
                     f"{rng.uniform(60, 70):.1f}", f"{rng.randint(2800, 4800):,}", str(rng.randint(15, 40)), str(rng.randint(4, 15)), f"{rng.uniform(85, 110):.1f}"]}
                    for y in range(2022, 2027)]},
    {"name": "rushing", "displayName": "Rushing", "labels": ["GP", "CAR", "YDS", "AVG", "TD"],
     "statistics": [{"season": {"year": y, "displayName": str(y)}, "stats": [str(rng.randint(12, 17)), str(rng.randint(30, 90)), str(rng.randint(100, 500)),
                     f"{rng.uniform(3, 6):.1f}", str(rng.randint(0, 6))]} for y in range(2022, 2027)]}]}))
(OUT / "team_stats.json").write_text(json.dumps({"results": {"stats": {"categories": [
    {"name": "passing", "displayName": "Passing", "stats": [
        {"displayName": "Passing yards per game", "displayValue": "241.3", "rankDisplayValue": "9th"},
        {"displayName": "Passing touchdowns", "displayValue": "24", "rankDisplayValue": "7th"}]},
    {"name": "rushing", "displayName": "Rushing", "stats": [
        {"displayName": "Rushing yards per game", "displayValue": "118.6", "rankDisplayValue": "12th"}]}]}}}))
print("nfl demo files:", len(list(OUT.glob("*.json"))))

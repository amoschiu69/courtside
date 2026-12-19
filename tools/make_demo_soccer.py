"""Generate Premier League and Champions League sample data in ESPN's JSON shape for Courtside's
demo mode (?demo=1&league=epl or ?league=ucl). Players and results are made up. Run:
    python tools/make_demo_soccer.py
"""
import json
import random
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "demo"

EPL = [(359, "ARS", "Arsenal", "ef0107"), (362, "AVL", "Aston Villa", "670e36"), (349, "BOU", "Bournemouth", "da291c"),
       (337, "BRE", "Brentford", "e30613"), (331, "BHA", "Brighton", "0057b8"), (363, "CHE", "Chelsea", "034694"),
       (388, "COV", "Coventry City", "75aadb"), (384, "CRY", "Crystal Palace", "1b458f"), (368, "EVE", "Everton", "003399"),
       (370, "FUL", "Fulham", "000000"), (357, "LEE", "Leeds United", "1d428a"), (364, "LIV", "Liverpool", "c8102e"),
       (382, "MNC", "Manchester City", "6cabdd"), (360, "MAN", "Manchester United", "da291c"), (361, "NEW", "Newcastle United", "241f20"),
       (393, "NFO", "Nottingham Forest", "dd0000"), (366, "SUN", "Sunderland", "eb172b"), (367, "TOT", "Tottenham Hotspur", "132257"),
       (371, "WHU", "West Ham United", "7a263a"), (380, "WOL", "Wolverhampton", "fdb913")]
UCL = EPL[:6] + [(83, "BAR", "Barcelona", "a50044"), (86, "RMA", "Real Madrid", "febe10"), (1068, "ATM", "Atlético Madrid", "cb3524"),
       (132, "BAY", "Bayern Munich", "dc052d"), (124, "BVB", "Borussia Dortmund", "fde100"), (160, "PSG", "Paris Saint-Germain", "004170"),
       (110, "INT", "Internazionale", "010e80"), (103, "MIL", "AC Milan", "fb090b"), (111, "JUV", "Juventus", "000000"),
       (114, "NAP", "Napoli", "12a0d7"), (2672, "LEV", "Bayer Leverkusen", "e32221"), (437, "BEN", "Benfica", "e83030"),
       (2250, "POR", "FC Porto", "00428c"), (2526, "SPO", "Sporting CP", "008057"), (139, "AJX", "Ajax", "d2122e"),
       (142, "PSV", "PSV Eindhoven", "ed1c24"), (256, "CEL", "Celtic", "018749"), (11420, "MON", "Monaco", "e7313d"),
       (1817, "GAL", "Galatasaray", "a90432"), (3243, "CLB", "Club Brugge", "0059a6"), (176, "MAR", "Marseille", "2faee0"),
       (178, "LIL", "Lille", "e01e13"), (8448, "SLA", "Slavia Prague", "c8102e"), (2541, "STU", "Stuttgart", "e32219"),
       (4911, "BOD", "Bodø/Glimt", "f9dc0c"), (559, "OLY", "Olympiacos", "e2001a"), (3207, "ATA", "Atalanta", "1e71b8"),
       (2533, "COP", "Copenhagen", "1a3c8f"), (5776, "UNI", "Union Saint-Gilloise", "fdd30d"), (1037, "QAR", "Qarabag", "000000")]

FIRST = ["Kai", "Bukayo", "Martin", "Leandro", "Declan", "Gabriel", "Jurriën", "Mikel", "Noni", "Ethan", "Rico", "Morgan",
         "Lucas", "Mateo", "Rayan", "Joško", "Dominik", "Pedro", "Tino", "Jamal", "Florian", "Alexis", "Désiré", "Nico"]
LAST = ["Havertz", "Saka", "Ødegaard", "Trossard", "Rice", "Martinelli", "Timber", "Merino", "Madueke", "Nwaneri", "Lewis",
        "Rogers", "Bergvall", "Kovač", "Cherki", "Gvardiol", "Szoboszlai", "Porro", "Kessler", "Musiala", "Wirtz", "Mac Allister", "Doué", "Paz"]
POS = [("G", "Goalkeeper"), ("RB", "Defender"), ("CD-R", "Defender"), ("CD-L", "Defender"), ("LB", "Defender"), ("DM", "Midfielder"),
       ("CM", "Midfielder"), ("AM", "Midfielder"), ("RW", "Forward"), ("LW", "Forward"), ("F", "Forward"),
       ("G", "Goalkeeper"), ("CD", "Defender"), ("M", "Midfielder"), ("M", "Midfielder"), ("F", "Forward"), ("F", "Forward"), ("D", "Defender")]


def team_obj(t, league):
    i, ab, name, col = t
    return {"id": str(i), "abbreviation": ab, "location": name, "name": name, "displayName": name, "shortDisplayName": name,
            "color": col, "alternateColor": "ffffff", "logo": f"https://a.espncdn.com/i/teamlogos/soccer/500/{i}.png"}


def squad(tid):
    r = random.Random(tid)
    return [{"id": str(tid * 100 + k), "displayName": f"{r.choice(FIRST)} {r.choice(LAST)}", "jersey": str(k + 1 if k < 11 else 12 + k),
             "position": {"abbreviation": p, "displayName": d}, "displayHeight": f"{r.randint(5, 6)}' {r.randint(0, 11)}\"",
             "displayWeight": f"{r.randint(150, 200)} lbs", "age": r.randint(18, 34)} for k, (p, d) in enumerate(POS)]


def ath(p):
    n = p["displayName"]
    return {"id": p["id"], "displayName": n, "shortName": f"{n[0]}. {n.split(' ', 1)[1]}", "position": p["position"]}


def build(key, teams, league_name, zones):
    rng = random.Random(key)
    out = ROOT / key
    out.mkdir(parents=True, exist_ok=True)
    T = {t[0]: t for t in teams}
    form = {t[0]: "".join(rng.choice("WWDLW") for _ in range(5)) for t in teams}
    recs = {}
    for t in teams:
        if key in ("epl", "alm"):
            w, d = rng.randint(2, 11), rng.randint(0, 4); recs[t[0]] = (w, d, 15 - w - d)
        else:  # six league-phase games played
            w = rng.randint(0, 6); d = rng.randint(0, 6 - w); recs[t[0]] = (w, d, 6 - w - d)
    # ---- scoreboard + summaries
    fixtures = [(teams[0], teams[3], "post", 2), (teams[1], teams[4], "post", 2), (teams[2], teams[5], "in", 5, "67'"),
                (teams[6], teams[7], "in", 5.2, "HT"), (teams[8], teams[9], "pre", 8), (teams[10], teams[11], "pre", 8)]
    events = []
    for gi, f in enumerate(fixtures):
        home, away, state, hr = f[:4]
        gid = str(401870000 + gi + (100 if key == "ucl" else 0))
        date = (datetime(2026, 12, 20, 0, 0, tzinfo=timezone.utc) + timedelta(hours=hr + (8 if key == "alm" else 0))).isoformat().replace("+00:00", "Z")
        hs, as_ = (rng.randint(0, 3), rng.randint(0, 3)) if state != "pre" else (0, 0)
        details, key_events, comm = [], [{"type": {"text": "Kickoff"}, "clock": {"displayValue": ""}, "text": "First Half begins."}], []
        minute_cap = 90 if state == "post" else (67 if f[4:] == ("67'",) else 45)
        goals = [(home, k) for k in range(hs)] + [(away, k) for k in range(as_)]
        mins = sorted(rng.sample(range(3, minute_cap), len(goals))) if goals else []
        rng.shuffle(goals)
        sh = sa = 0
        for (tm, _), m in zip(goals, mins):
            sq = squad(tm[0])
            sc, asst = rng.choice(sq[6:11]), rng.choice(sq[5:11])
            pen = rng.random() < 0.15
            if tm is home: sh += 1
            else: sa += 1
            txt = "Penalty - Scored" if pen else rng.choice(["Goal", "Goal - Header", "Goal - Volley"])
            details.append({"type": {"text": txt}, "clock": {"displayValue": f"{m}'"}, "team": {"id": str(tm[0])}, "scoringPlay": True,
                            "penaltyKick": pen, "ownGoal": False, "redCard": False, "yellowCard": False, "athletesInvolved": [ath(sc)]})
            key_events.append({"type": {"text": txt}, "clock": {"displayValue": f"{m}'"}, "team": {"id": str(tm[0])},
                               "participants": [{"athlete": ath(sc)}] + ([] if pen else [{"athlete": ath(asst)}]),
                               "text": f"Goal! {home[2]} {sh}, {away[2]} {sa}. {sc['displayName']} ({tm[2]})."})
            comm.append({"time": {"displayValue": f"{m}'"}, "play": {"type": {"text": "Goal"}}, "text": f"Goal! {home[2]} {sh}, {away[2]} {sa}. {sc['displayName']} ({tm[2]}) finishes."})
        if state != "pre":
            for _ in range(rng.randint(1, 4)):
                tm = rng.choice([home, away]); p = rng.choice(squad(tm[0])[1:11]); m = rng.randint(10, minute_cap)
                key_events.append({"type": {"text": "Yellow Card"}, "clock": {"displayValue": f"{m}'"}, "team": {"id": str(tm[0])},
                                   "participants": [{"athlete": ath(p)}], "text": f"{p['displayName']} ({tm[2]}) is shown the yellow card."})
                comm.append({"time": {"displayValue": f"{m}'"}, "play": {"type": {"text": "Yellow Card"}}, "text": f"{p['displayName']} ({tm[2]}) is shown the yellow card for a bad foul."})
            for m in range(1, minute_cap, 4):
                comm.append({"time": {"displayValue": f"{m}'"}, "text": rng.choice(["Attempt missed. Shot from outside the box goes wide.", "Corner conceded.",
                                                                                   "Foul by a defender.", "Attempt saved. Header from the centre of the box."])})
            key_events.sort(key=lambda k: int((k["clock"]["displayValue"] or "0'").rstrip("'") or 0))
            comm.sort(key=lambda c: int(c["time"]["displayValue"].rstrip("'")))
        if state == "post":
            st = {"period": 2, "displayClock": "90'+4'", "type": {"state": "post", "completed": True, "detail": "FT", "shortDetail": "FT"}}
        elif state == "in":
            clk = f[4]
            st = {"period": 1 if clk == "HT" else 2, "displayClock": clk, "type": {"state": "in", "completed": False, "detail": clk, "shortDetail": clk}}
        else:
            st = {"period": 0, "displayClock": "0'", "type": {"state": "pre", "completed": False, "detail": "Scheduled", "shortDetail": "Scheduled"}}
        comps = []
        for side, tm, g in (("home", home, hs), ("away", away, as_)):
            w, d, l = recs[tm[0]]
            c = {"id": str(tm[0]), "homeAway": side, "team": team_obj(tm, key), "score": str(g) if state != "pre" else "0",
                 "records": [{"summary": f"{w}-{d}-{l}"}], "form": form[tm[0]]}
            if state == "post":
                c["winner"] = (hs > as_) if side == "home" else (as_ > hs)
            comps.append(c)
        comp = {"id": gid, "date": date, "venue": {"fullName": f"{home[2]} Stadium"}, "broadcasts": [{"names": [{"ucl": "Stan Sport", "alm": "Paramount+"}.get(key, "Optus Sport")]}],
                "status": st, "competitors": comps, "details": details}
        events.append({"id": gid, "date": date, "shortName": f"{away[1]} @ {home[1]}", "status": st, "competitions": [comp]})
        summ = {"header": {"competitions": [comp]}, "gameInfo": {"venue": {"fullName": f"{home[2]} Stadium"}}}
        if state != "pre":
            def tstats(g, other):
                shots = g * 3 + rng.randint(4, 12)
                return [{"name": "possessionPct", "displayValue": str(rng.randint(35, 65))}, {"name": "totalShots", "displayValue": str(shots)},
                        {"name": "shotsOnTarget", "displayValue": str(g + rng.randint(1, 5))}, {"name": "wonCorners", "displayValue": str(rng.randint(1, 9))},
                        {"name": "accuratePasses", "displayValue": str(rng.randint(250, 560))}, {"name": "saves", "displayValue": str(other + rng.randint(0, 4))},
                        {"name": "foulsCommitted", "displayValue": str(rng.randint(6, 15))}, {"name": "yellowCards", "displayValue": str(rng.randint(0, 3))},
                        {"name": "redCards", "displayValue": "0"}, {"name": "offsides", "displayValue": str(rng.randint(0, 4))}]
            summ["boxscore"] = {"teams": [{"team": team_obj(home, key), "homeAway": "home", "statistics": tstats(hs, as_)},
                                          {"team": team_obj(away, key), "homeAway": "away", "statistics": tstats(as_, hs)}]}
            rosters = []
            for side, tm in (("home", home), ("away", away)):
                sq = squad(tm[0])
                scored = {}
                for dd in details:
                    if dd["team"]["id"] == str(tm[0]):
                        pid = dd["athletesInvolved"][0]["id"]; scored[pid] = scored.get(pid, 0) + 1
                ro = []
                for k, p in enumerate(sq):
                    starter = k < 11
                    sub_in = (not starter) and k < 14 and state == "post"
                    ro.append({"athlete": ath(p), "jersey": p["jersey"], "position": p["position"], "starter": starter,
                               "subbedIn": sub_in, "subbedOut": starter and k in (8, 9, 10) and state == "post",
                               "stats": [{"name": "totalGoals", "value": scored.get(p["id"], 0), "displayValue": str(scored.get(p["id"], 0))},
                                         {"name": "goalAssists", "value": 0, "displayValue": "0"},
                                         {"name": "totalShots", "value": rng.randint(0, 4) if (starter or sub_in) else 0, "displayValue": "0"},
                                         {"name": "yellowCards", "value": 0, "displayValue": "0"}, {"name": "redCards", "value": 0, "displayValue": "0"}]})
                rosters.append({"homeAway": side, "team": team_obj(tm, key), "formation": rng.choice(["4-3-3", "4-2-3-1", "3-4-2-1"]), "roster": ro})
            summ["rosters"] = rosters
            summ["keyEvents"] = key_events
            summ["commentary"] = comm
        else:
            summ["boxscore"] = {"teams": []}
        (out / f"summary_{gid}.json").write_text(json.dumps(summ))
    (out / "scoreboard.json").write_text(json.dumps({"events": events}))
    # ---- table
    ents = []
    for t in teams:
        w, d, l = recs[t[0]]
        gp = w + d + l
        gf = w * 2 + d + rng.randint(0, 6); ga = l * 2 + d + rng.randint(0, 5)
        ents.append((w * 3 + d, gf - ga, gf, t, w, d, l, gp, ga))
    ents.sort(key=lambda x: (-x[0], -x[1], -x[2]))
    entries = []
    for rank, (pts, gd, gf, t, w, d, l, gp, ga) in enumerate(ents, 1):
        note = next(({"color": c, "description": desc, "rank": rank} for lo, hi, c, desc in zones if lo <= rank <= hi), None)
        e = {"team": team_obj(t, key), "stats": [
            {"name": "gamesPlayed", "abbreviation": "GP", "displayValue": str(gp)}, {"name": "losses", "displayValue": str(l)},
            {"name": "pointDifferential", "displayValue": f"{gd:+d}"}, {"name": "points", "displayValue": str(pts)},
            {"name": "pointsAgainst", "displayValue": str(ga)}, {"name": "pointsFor", "displayValue": str(gf)},
            {"name": "ties", "displayValue": str(d)}, {"name": "wins", "displayValue": str(w)}, {"name": "rank", "displayValue": str(rank)},
            {"name": "overall", "displayValue": f"{w}-{d}-{l}"}]}
        if note:
            e["note"] = note
        entries.append(e)
    (out / "standings.json").write_text(json.dumps({"name": league_name, "seasons": [{"displayName": "2026-27"}],
        "children": [{"name": f"2026-27 {league_name}" if key != "ucl" else "League Phase", "standings": {"entries": entries}}]}))
    (out / "teams.json").write_text(json.dumps({"sports": [{"leagues": [{"teams": [{"team": team_obj(t, key)} for t in teams]}]}]}))
    # ---- team pages
    for t in teams:
        w, d, l = recs[t[0]]
        (out / f"team_{t[0]}.json").write_text(json.dumps({"team": team_obj(t, key) | {"record": {"items": [{"type": "total", "summary": f"{w}-{d}-{l}"}]}}}))
        others = [x for x in teams if x[0] != t[0]]
        n_games = {"epl": 38, "alm": 26}.get(key, 8)
        evs = []
        start = datetime(2026, 8, 15, 14, 0, tzinfo=timezone.utc)
        for k in range(n_games):
            opp = others[(k * 7 + t[0]) % len(others)]
            date = (start + timedelta(days=7 * k)).isoformat().replace("+00:00", "Z")
            done = k < (6 if key == "ucl" else 15)
            ms, os_ = rng.randint(0, 4), rng.randint(0, 3)
            hm = k % 2 == 0
            def c(tm, ha, sc, win):
                x = {"id": str(tm[0]), "homeAway": ha, "team": team_obj(tm, key)}
                if done:
                    x["score"] = {"value": float(sc), "displayValue": str(sc)}; x["winner"] = win
                return x
            evs.append({"id": str(401860000 + t[0] * 100 + k), "date": date, "seasonType": {"type": 14308, "name": league_name, "abbreviation": league_name},
                        "competitions": [{"date": date, "status": {"type": {"state": "post" if done else "pre", "completed": done, "shortDetail": "FT" if done else ""}},
                                          "competitors": [c(t, "home" if hm else "away", ms, ms > os_), c(opp, "away" if hm else "home", os_, os_ > ms)]}]})
        (out / f"schedule_{t[0]}.json").write_text(json.dumps({"events": evs}))
        (out / f"roster_{t[0]}.json").write_text(json.dumps({"athletes": squad(t[0])}))
    (out / "news.json").write_text(json.dumps({"articles": [{"headline": f"Sample headline: {h}", "description": "Demo article. Live news from ESPN appears here when demo mode is off.",
        "published": f"2026-12-1{i}T10:00:00Z", "links": {"web": {"href": "#news"}}} for i, h in enumerate(["Title race heats up", "Injury roundup", "Transfer window preview"], 1)]}))
    # ---- player game log (outfielder)
    labels = ["G", "A", "SHOT", "SOG", "FC", "FA", "OFF", "YC", "RC"]
    gl_ev, rows = {}, []
    for k in range(12):
        eid = str(401850000 + k)
        opp = teams[(k * 3 + 1) % len(teams)]
        g = rng.choice([0, 0, 0, 1, 1, 2]); res = rng.choice(["W", "W", "D", "L"])
        gl_ev[eid] = {"id": eid, "gameDate": (datetime(2026, 8, 16, 14, 0, tzinfo=timezone.utc) + timedelta(days=7 * k)).isoformat().replace("+00:00", "Z"),
                      "atVs": "vs" if k % 2 else "@", "opponent": {"id": str(opp[0]), "abbreviation": opp[1], "displayName": opp[2]},
                      "gameResult": res, "score": rng.choice(["2-1", "1-1", "0-1", "3-0"])}
        rows.append({"eventId": eid, "stats": [str(g), str(rng.choice([0, 0, 1])), str(g + rng.randint(0, 4)), str(g + rng.randint(0, 2)),
                                               str(rng.randint(0, 3)), str(rng.randint(0, 4)), str(rng.randint(0, 2)), str(rng.choice([0, 0, 0, 1])), "0"]})
    (out / "gamelog.json").write_text(json.dumps({"labels": labels, "events": gl_ev,
        "seasonTypes": [{"displayName": f"2026-27 {league_name}", "categories": [{"type": "event", "events": rows[::-1]}]}]}))
    (out / "team_stats.json").write_text("{}")  # ESPN returns no team stats for football
    (out / "athlete_stats.json").write_text('{"categories": []}')  # nor career stats
    print(key, len(list(out.glob("*.json"))), "files")


ALM = [(5321, "ADL", "Adelaide United FC", "ea413c"), (22344, "AUC", "Auckland FC", "000000"), (5326, "BRI", "Brisbane Roar FC", "f5a12d"),
       (5325, "CCM", "Central Coast Mariners FC", "f5fe05"), (19340, "MAC", "Macarthur FC", "dbc242"), (11143, "MBC", "Melbourne City FC", "87cefa"),
       (5328, "MBV", "Melbourne Victory", "104c94"), (5323, "NEW", "Newcastle Jets", "0000dd"), (5322, "PER", "Perth Glory FC", "562d84"),
       (5327, "SYD", "Sydney FC", "87cefa"), (8352, "WEL", "Wellington Phoenix", "f5fe05"), (13696, "WSW", "Western Sydney Wanderers FC", "c60000")]

build("epl", EPL, "English Premier League",
      [(1, 4, "#81D6AC", "Champions League"), (5, 5, "#B2D7F5", "Europa League"), (6, 6, "#FEDF8A", "Conference League qualifying"),
       (18, 20, "#FF7F84", "Relegation")])
build("ucl", UCL, "UEFA Champions League",
      [(1, 8, "#81D6AC", "Round of 16"), (9, 24, "#B2D7F5", "Knockout round play-offs"), (25, 36, "#FF7F84", "Eliminated")])
build("alm", ALM, "A-League", [])  # ESPN gives no zone notes for the A-League; the app adds the finals places

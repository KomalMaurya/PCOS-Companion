from datetime import date, timedelta
from statistics import mean
import json

import numpy as np

SYMPTOMS = ["acne", "hair_fall", "excess_hair", "bloating", "fatigue", "cramps", "mood_swings",
            "cravings", "headache", "skin_darkening", "pelvic_pain", "anxiety"]
SYMPTOM_LABELS = {"acne": "Acne", "hair_fall": "Hair fall", "excess_hair": "Excess hair growth", "bloating": "Bloating",
                  "fatigue": "Fatigue", "cramps": "Cramps", "mood_swings": "Mood swings", "cravings": "Sugar cravings",
                  "headache": "Headache", "skin_darkening": "Skin darkening", "pelvic_pain": "Pelvic pain", "anxiety": "Anxiety"}


def row_to_checkin(r) -> dict:
    return {"day": r["day"], "mood": r["mood"], "energy": r["energy"], "stress": r["stress"],
            "sleep_hours": r["sleep_hours"], "water": r["water"], "exercise_min": r["exercise_min"],
            "symptoms": json.loads(r["symptoms"]), "note": r["note"]}


def _avg(vals):
    vals = [v for v in vals if v is not None]
    return round(mean(vals), 1) if vals else None


def _delta(cur, prev):
    return None if cur is None or prev is None else round(cur - prev, 1)


def _corr(xs, ys):
    pairs = [(x, y) for x, y in zip(xs, ys) if x is not None and y is not None]
    if len(pairs) < 10:
        return None
    a, b = np.array(pairs, dtype=float).T
    if a.std() == 0 or b.std() == 0:
        return None
    return round(float(np.corrcoef(a, b)[0, 1]), 2)


def build_insights(rows: list[dict], days: int, today: date) -> dict:
    start = today - timedelta(days=days - 1)
    cur = [r for r in rows if r["day"] >= start.isoformat()]
    wk = [r for r in rows if r["day"] >= (today - timedelta(days=6)).isoformat()]
    prev_wk = [r for r in rows if (today - timedelta(days=13)).isoformat() <= r["day"] < (today - timedelta(days=6)).isoformat()]
    n = len(cur)
    freq = {s: sum(1 for r in cur if s in r["symptoms"]) for s in SYMPTOMS}
    top = sorted(((s, c) for s, c in freq.items() if c), key=lambda t: -t[1])
    count = [len(r["symptoms"]) for r in cur]
    corr = {
        "sleep_vs_symptoms": _corr([r["sleep_hours"] for r in cur], count),
        "stress_vs_symptoms": _corr([r["stress"] for r in cur], count),
        "exercise_vs_mood": _corr([r["exercise_min"] for r in cur], [r["mood"] for r in cur]),
        "sleep_vs_energy": _corr([r["sleep_hours"] for r in cur], [r["energy"] for r in cur]),
    }
    msgs = []
    if corr["sleep_vs_symptoms"] is not None and corr["sleep_vs_symptoms"] <= -0.3:
        msgs.append("On days you slept less, you tended to log more symptoms.")
    if corr["stress_vs_symptoms"] is not None and corr["stress_vs_symptoms"] >= 0.3:
        msgs.append("Higher-stress days tended to come with more symptoms.")
    if corr["exercise_vs_mood"] is not None and corr["exercise_vs_mood"] >= 0.3:
        msgs.append("Your mood tended to be better on days you were more active.")
    if corr["sleep_vs_energy"] is not None and corr["sleep_vs_energy"] >= 0.3:
        msgs.append("You tended to have more energy after longer sleep.")
    if top:
        msgs.append(f"Your most frequent symptom was {SYMPTOM_LABELS[top[0][0]].lower()} ({top[0][1]} of {n} days logged).")
    if n < 10:
        msgs.insert(0, "Log at least 10 days to unlock pattern insights. Keep going!")
    msgs.append("These are patterns in your own notes, not proof of cause. Share them with your doctor.")
    summary = {
        "mood": _avg([r["mood"] for r in cur]), "energy": _avg([r["energy"] for r in cur]),
        "stress": _avg([r["stress"] for r in cur]), "sleep": _avg([r["sleep_hours"] for r in cur]),
        "water": _avg([r["water"] for r in cur]), "exercise": _avg([r["exercise_min"] for r in cur]),
        "symptoms_per_day": _avg(count),
    }
    week = {k: _avg([r[f] for r in wk]) for k, f in
            (("mood", "mood"), ("energy", "energy"), ("stress", "stress"), ("sleep", "sleep_hours"))}
    prevw = {k: _avg([r[f] for r in prev_wk]) for k, f in
             (("mood", "mood"), ("energy", "energy"), ("stress", "stress"), ("sleep", "sleep_hours"))}
    week["symptoms"] = _avg([len(r["symptoms"]) for r in wk]); prevw["symptoms"] = _avg([len(r["symptoms"]) for r in prev_wk])
    return {
        "days": days, "logged_days": n, "consistency": round(n / days * 100), "summary": summary,
        "week": week, "week_change": {k: _delta(week[k], prevw[k]) for k in week},
        "symptom_frequency": [{"key": s, "label": SYMPTOM_LABELS[s], "days": c, "percent": round(c / n * 100) if n else 0} for s, c in top],
        "correlations": corr, "messages": msgs,
        "series": [{"day": r["day"], "mood": r["mood"], "energy": r["energy"], "stress": r["stress"],
                    "sleep": r["sleep_hours"], "symptoms": len(r["symptoms"])} for r in cur],
    }


def streak(days_logged: set[str], today: date) -> int:
    d = today if today.isoformat() in days_logged else today - timedelta(days=1)
    s = 0
    while d.isoformat() in days_logged:
        s += 1; d -= timedelta(days=1)
    return s


def month_summary_text(entries: list[dict]) -> str:
    if not entries:
        return "No check-ins this month yet."
    top = {}
    for e in entries:
        for s in e["symptoms"]: top[s] = top.get(s, 0) + 1
    t = sorted(top.items(), key=lambda x: -x[1])[:3]
    parts = [f"You logged {len(entries)} day(s)."]
    m = _avg([e["mood"] for e in entries]); sl = _avg([e["sleep_hours"] for e in entries])
    if m is not None: parts.append(f"Average mood was {m}/5.")
    if sl is not None: parts.append(f"Average sleep was {sl} hours.")
    if t: parts.append("Most frequent symptoms: " + ", ".join(f"{SYMPTOM_LABELS[s].lower()} ({c} days)" for s, c in t) + ".")
    notes = sum(1 for e in entries if e["note"])
    if notes: parts.append(f"You wrote {notes} journal note(s).")
    return " ".join(parts)

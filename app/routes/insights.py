import json
from calendar import monthrange
from datetime import date, timedelta

from fastapi import APIRouter, Depends

from app.auth import current_user
from app.db import get_db
from app.logic import content
from app.logic.cycles import cycle_stats
from app.logic.insights import build_insights, month_summary_text, row_to_checkin, streak

router = APIRouter(prefix="/api", tags=["insights"])


def _checkins(conn, uid, since: str | None = None):
    q, a = "SELECT * FROM checkins WHERE user_id=?", [uid]
    if since: q += " AND day>=?"; a.append(since)
    return [row_to_checkin(r) for r in conn.execute(q + " ORDER BY day", a)]


@router.get("/insights")
def insights(days: int = 30, user=Depends(current_user), conn=Depends(get_db)):
    days = min(max(days, 7), 180)
    rows = _checkins(conn, user["id"], (date.today() - timedelta(days=days + 14)).isoformat())
    return build_insights(rows, days, date.today())


@router.get("/journal")
def journal(month: str | None = None, user=Depends(current_user), conn=Depends(get_db)):
    today = date.today()
    y, m = (int(month[:4]), int(month[5:7])) if month else (today.year, today.month)
    a, b = date(y, m, 1).isoformat(), date(y, m, monthrange(y, m)[1]).isoformat()
    rows = [r for r in _checkins(conn, user["id"], a) if r["day"] <= b]
    return {"month": f"{y:04d}-{m:02d}", "summary": month_summary_text(rows),
            "entries": [r for r in reversed(rows) if r["note"] or r["symptoms"] or r["mood"]]}


BADGES = [("first_checkin", "First check-in", "You logged your first day."), ("streak_7", "7-day streak", "A full week of check-ins."),
          ("streak_30", "30-day streak", "A whole month of consistency."), ("days_30", "30 days logged", "30 check-ins in total."),
          ("first_cycle", "Cycle started", "You logged a period."), ("first_screening", "Screened", "You completed a risk screening."),
          ("first_report", "Report decoded", "You explained a lab report.")]


@router.get("/home")
def home(user=Depends(current_user), conn=Depends(get_db)):
    today, uid = date.today(), user["id"]
    days = {r["day"] for r in conn.execute("SELECT day FROM checkins WHERE user_id=?", (uid,))}
    st = streak(days, today)
    cyc = cycle_stats(conn.execute("SELECT * FROM cycles WHERE user_id=? ORDER BY start_date", (uid,)).fetchall(), today)
    scr = conn.execute("SELECT * FROM screenings WHERE user_id=? ORDER BY created_at DESC LIMIT 1", (uid,)).fetchone()
    counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t} WHERE user_id=?", (uid,)).fetchone()[0] for t in ("cycles", "screenings", "lab_reports")}
    earned = {"first_checkin": len(days) >= 1, "streak_7": st >= 7, "streak_30": st >= 30, "days_30": len(days) >= 30,
              "first_cycle": counts["cycles"] > 0, "first_screening": counts["screenings"] > 0, "first_report": counts["lab_reports"] > 0}
    rem = conn.execute("SELECT * FROM reminders WHERE user_id=? AND done=0 AND due_date>=? ORDER BY due_date, due_time LIMIT 5",
                       (uid, (today - timedelta(days=3)).isoformat())).fetchall()
    week = _checkins(conn, uid, (today - timedelta(days=6)).isoformat())
    return {"user": {"name": user["name"]}, "today_logged": today.isoformat() in days, "streak": st, "total_checkins": len(days),
            "cycle": cyc, "latest_screening": {"risk_percent": round(scr["risk"] * 100, 1), "band": scr["band"], "date": scr["created_at"][:10], "tier": scr["tier"]} if scr else None,
            "reminders": [dict(r) for r in rem], "tip": content.TIPS[today.toordinal() % len(content.TIPS)],
            "badges": [{"key": k, "title": t, "text": x, "earned": earned[k]} for k, t, x in BADGES],
            "week": [{"day": r["day"], "mood": r["mood"], "sleep": r["sleep_hours"], "symptoms": len(r["symptoms"])} for r in week]}


@router.get("/journey")
def journey(months: int = 6, user=Depends(current_user), conn=Depends(get_db)):
    months, uid, today = min(max(months, 1), 24), user["id"], date.today()
    out = []
    for i in range(months):
        y, m = today.year, today.month - i
        while m <= 0: m += 12; y -= 1
        a, b = date(y, m, 1), date(y, m, monthrange(y, m)[1])
        span = (min(b, today) - a).days + 1
        rows = [r for r in _checkins(conn, uid, a.isoformat()) if r["day"] <= b.isoformat()]
        freq = {}
        for r in rows:
            for s in r["symptoms"]: freq[s] = freq.get(s, 0) + 1
        ev = []
        for r in conn.execute("SELECT * FROM cycles WHERE user_id=? AND start_date BETWEEN ? AND ?", (uid, a.isoformat(), b.isoformat())):
            ev.append({"date": r["start_date"], "type": "period", "title": "Period started"})
        for r in conn.execute("SELECT * FROM screenings WHERE user_id=? AND substr(created_at,1,10) BETWEEN ? AND ?", (uid, a.isoformat(), b.isoformat())):
            ev.append({"date": r["created_at"][:10], "type": "screening", "title": f"Risk screening: {round(r['risk']*100)}% ({r['band']})"})
        for r in conn.execute("SELECT * FROM lab_reports WHERE user_id=? AND report_date BETWEEN ? AND ?", (uid, a.isoformat(), b.isoformat())):
            ev.append({"date": r["report_date"], "type": "report", "title": f"Lab report: {len(json.loads(r['vals']))} values"})
        for r in conn.execute("SELECT * FROM visits WHERE user_id=? AND day BETWEEN ? AND ?", (uid, a.isoformat(), b.isoformat())):
            ev.append({"date": r["day"], "type": "visit", "title": "Doctor visit" + (f": {r['doctor']}" if r["doctor"] else "")})
        for r in rows:
            if r["note"]: ev.append({"date": r["day"], "type": "note", "title": "Journal: " + (r["note"][:80] + ("..." if len(r["note"]) > 80 else ""))})
        ev.sort(key=lambda e: e["date"], reverse=True)
        mood = [r["mood"] for r in rows if r["mood"]]; sleep = [r["sleep_hours"] for r in rows if r["sleep_hours"] is not None]
        out.append({"month": f"{y:04d}-{m:02d}", "days_logged": len(rows), "consistency": round(len(rows) / max(span, 1) * 100),
                    "avg_mood": round(sum(mood) / len(mood), 1) if mood else None, "avg_sleep": round(sum(sleep) / len(sleep), 1) if sleep else None,
                    "symptom_days": sum(1 for r in rows if r["symptoms"]), "top_symptoms": sorted(freq, key=freq.get, reverse=True)[:3], "events": ev})
    return {"months": out}

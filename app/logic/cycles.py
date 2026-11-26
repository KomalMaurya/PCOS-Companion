from datetime import date, timedelta
from statistics import mean, pstdev


def _d(s): return date.fromisoformat(s)


def cycle_stats(rows, today: date) -> dict:
    starts = sorted({_d(r["start_date"]) for r in rows})
    if not starts:
        return {"has_data": False, "regularity": "no_data", "lengths": []}
    lengths = [(b - a).days for a, b in zip(starts, starts[1:])]
    recent = lengths[-6:]
    plen = [(_d(r["end_date"]) - _d(r["start_date"])).days + 1 for r in rows if r["end_date"]]
    period_len = round(mean(plen)) if plen else 5
    last = starts[-1]
    out = {"has_data": True, "last_start": last.isoformat(), "lengths": lengths[-12:],
           "cycles_logged": len(starts), "period_length": period_len,
           "day_of_cycle": (today - last).days + 1}
    if len(recent) < 2:
        out.update(regularity="not_enough_data", avg_length=round(mean(recent)) if recent else None)
    else:
        irregular = any(l < 21 or l > 35 for l in recent) or (max(recent) - min(recent) > 7)
        out.update(regularity="irregular" if irregular else "regular", avg_length=round(mean(recent)),
                   shortest=min(recent), longest=max(recent), variation=round(pstdev(recent), 1))
    avg = out.get("avg_length")
    if avg:
        nxt = last + timedelta(days=avg)
        out["next_start"] = nxt.isoformat()
        out["days_until_next"] = (nxt - today).days
        ov = avg - 14
        out["phases"] = {"menstrual": [1, period_len], "ovulation": [max(period_len + 1, ov - 2), ov + 2], "length": avg}
    if out["day_of_cycle"] > 35:
        out["long_gap"] = True
    return out

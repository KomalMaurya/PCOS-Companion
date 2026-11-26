import json
from datetime import date, datetime, timedelta, timezone
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app import deps
from app.auth import current_user
from app.db import get_db
from app.logic import content, labs, lifestyle
from app.logic.cycles import cycle_stats
from app.logic.insights import row_to_checkin
from app.logic.summary_pdf import build_summary
from app.schemas import PredictRequest

router = APIRouter(prefix="/api", tags=["features"])
now = lambda: datetime.now(timezone.utc).isoformat(timespec="seconds")  # noqa: E731


# ---------- Screening history ----------
@router.post("/screenings")
def save_screening(req: PredictRequest, user=Depends(current_user), conn=Depends(get_db)):
    values = req.model_dump()
    res = deps.predictor.predict(req.tier, values)
    conn.execute("INSERT INTO screenings(user_id,created_at,tier,risk,band,inputs,factors) VALUES(?,?,?,?,?,?,?)",
                 (user["id"], now(), req.tier, res["risk"], res["band"], json.dumps(values), json.dumps(res["factors"])))
    conn.commit()
    return res


@router.get("/screenings")
def list_screenings(user=Depends(current_user), conn=Depends(get_db)):
    return [{"id": r["id"], "date": r["created_at"][:10], "tier": r["tier"], "risk_percent": round(r["risk"] * 100, 1), "band": r["band"]}
            for r in conn.execute("SELECT * FROM screenings WHERE user_id=? ORDER BY created_at DESC LIMIT 50", (user["id"],))]


# ---------- Lab report explainer ----------
class PdfIn(BaseModel):
    data: str = Field(max_length=15_000_000)


class LabValue(BaseModel):
    value: float = Field(ge=0, le=100000)
    lab_low: float | None = None
    lab_high: float | None = None


class LabIn(BaseModel):
    report_date: date
    lab_name: str = Field("", max_length=80)
    values: dict[str, LabValue]


@router.get("/labs/parameters")
def lab_parameters():
    return [{k: p[k] for k in ("key", "label", "unit", "low", "high")} for p in labs.CATALOG]


@router.post("/labs/parse")
def parse_pdf(body: PdfIn, user=Depends(current_user)):
    try:
        text = labs.extract_pdf_text(body.data)
    except RuntimeError as e:
        raise HTTPException(501, str(e))
    except Exception:
        raise HTTPException(422, "Could not read this PDF. Try typing the values in manually.")
    if len(text.strip()) < 20:
        raise HTTPException(422, "This PDF has no readable text (it may be a scanned image). Please type the values in manually.")
    return {"values": labs.parse_text(text)}


def _vals(row): return json.loads(row["vals"])


def _explained(conn, uid, row):
    prev = conn.execute("SELECT * FROM lab_reports WHERE user_id=? AND report_date<? ORDER BY report_date DESC LIMIT 1", (uid, row["report_date"])).fetchone()
    res = labs.explain(_vals(row), _vals(prev) if prev else None)
    res.update(id=row["id"], report_date=row["report_date"], lab_name=row["lab_name"], compared_with=prev["report_date"] if prev else None)
    return res


@router.post("/labs")
def save_lab(body: LabIn, user=Depends(current_user), conn=Depends(get_db)):
    vals = {k: v.model_dump() for k, v in body.values.items() if k in labs.P}
    if not vals: raise HTTPException(422, "Enter at least one value.")
    cur = conn.execute("INSERT INTO lab_reports(user_id,report_date,lab_name,vals) VALUES(?,?,?,?)",
                       (user["id"], body.report_date.isoformat(), body.lab_name, json.dumps(vals)))
    conn.commit()
    return _explained(conn, user["id"], conn.execute("SELECT * FROM lab_reports WHERE id=?", (cur.lastrowid,)).fetchone())


@router.get("/labs")
def list_labs(user=Depends(current_user), conn=Depends(get_db)):
    rows = conn.execute("SELECT * FROM lab_reports WHERE user_id=? ORDER BY report_date DESC", (user["id"],)).fetchall()
    return [{"id": r["id"], "report_date": r["report_date"], "lab_name": r["lab_name"], "count": len(_vals(r)),
             "flagged": sum(1 for k, v in _vals(r).items() if k in labs.P and labs.status(k, v["value"], v.get("lab_low"), v.get("lab_high")) != "normal")} for r in rows]


@router.get("/labs/trends")
def lab_trends(user=Depends(current_user), conn=Depends(get_db)):
    out = {}
    for r in conn.execute("SELECT * FROM lab_reports WHERE user_id=? ORDER BY report_date", (user["id"],)):
        for k, v in _vals(r).items():
            if k in labs.P: out.setdefault(k, {"label": labs.P[k]["label"], "unit": labs.P[k]["unit"], "points": []})["points"].append({"date": r["report_date"], "value": v["value"]})
    return {k: v for k, v in out.items() if len(v["points"]) >= 2}


@router.get("/labs/{lid}")
def get_lab(lid: int, user=Depends(current_user), conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM lab_reports WHERE id=? AND user_id=?", (lid, user["id"])).fetchone()
    if not row: raise HTTPException(404, "Not found.")
    return _explained(conn, user["id"], row)


@router.delete("/labs/{lid}")
def delete_lab(lid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM lab_reports WHERE id=? AND user_id=?", (lid, user["id"])); conn.commit()
    return {"ok": True}


# ---------- Lifestyle planner ----------
@router.get("/plan/meals")
def meals(diet: Literal["veg", "egg", "nonveg"] = "veg", budget: int = Query(2, ge=1, le=3), seed: int = 1, user=Depends(current_user)):
    return lifestyle.meal_plan(diet, max(1, min(budget, 3)), seed)


@router.get("/plan/exercise")
def exercise(level: Literal["beginner", "intermediate"] = "beginner", user=Depends(current_user)):
    return lifestyle.exercise_plan(level)


@router.get("/plan/progress")
def progress(user=Depends(current_user), conn=Depends(get_db)):
    since = (date.today() - timedelta(days=6)).isoformat()
    rows = conn.execute("SELECT * FROM checkins WHERE user_id=? AND day>=?", (user["id"], since)).fetchall()
    return lifestyle.goal_progress(json.loads(user["goals"]), [dict(r) for r in rows])


# ---------- Care companion ----------
class VisitIn(BaseModel):
    day: date
    doctor: str = Field("", max_length=80); clinic: str = Field("", max_length=120)
    notes: str = Field("", max_length=1500); advice: str = Field("", max_length=1500)


class ReminderIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    kind: Literal["appointment", "test", "medication", "other"] = "other"
    due_date: date; due_time: str = Field("", max_length=5)


class QuestionIn(BaseModel):
    text: str = Field(min_length=3, max_length=300)


@router.get("/visits")
def visits(user=Depends(current_user), conn=Depends(get_db)):
    return [dict(r) for r in conn.execute("SELECT * FROM visits WHERE user_id=? ORDER BY day DESC", (user["id"],))]


@router.post("/visits")
def add_visit(b: VisitIn, user=Depends(current_user), conn=Depends(get_db)):
    c = conn.execute("INSERT INTO visits(user_id,day,doctor,clinic,notes,advice) VALUES(?,?,?,?,?,?)",
                     (user["id"], b.day.isoformat(), b.doctor, b.clinic, b.notes, b.advice)); conn.commit()
    return {"id": c.lastrowid}


@router.delete("/visits/{vid}")
def del_visit(vid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM visits WHERE id=? AND user_id=?", (vid, user["id"])); conn.commit(); return {"ok": True}


@router.get("/reminders")
def reminders(user=Depends(current_user), conn=Depends(get_db)):
    return [dict(r) for r in conn.execute("SELECT * FROM reminders WHERE user_id=? ORDER BY done, due_date, due_time", (user["id"],))]


@router.post("/reminders")
def add_reminder(b: ReminderIn, user=Depends(current_user), conn=Depends(get_db)):
    c = conn.execute("INSERT INTO reminders(user_id,title,kind,due_date,due_time) VALUES(?,?,?,?,?)",
                     (user["id"], b.title, b.kind, b.due_date.isoformat(), b.due_time)); conn.commit()
    return {"id": c.lastrowid}


@router.post("/reminders/{rid}/toggle")
def toggle_reminder(rid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("UPDATE reminders SET done=1-done WHERE id=? AND user_id=?", (rid, user["id"])); conn.commit(); return {"ok": True}


@router.delete("/reminders/{rid}")
def del_reminder(rid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM reminders WHERE id=? AND user_id=?", (rid, user["id"])); conn.commit(); return {"ok": True}


@router.get("/questions")
def questions(user=Depends(current_user), conn=Depends(get_db)):
    return [dict(r) for r in conn.execute("SELECT * FROM questions WHERE user_id=? ORDER BY asked, created_at DESC", (user["id"],))]


@router.post("/questions")
def add_question(b: QuestionIn, user=Depends(current_user), conn=Depends(get_db)):
    c = conn.execute("INSERT INTO questions(user_id,text,created_at) VALUES(?,?,?)", (user["id"], b.text, now())); conn.commit()
    return {"id": c.lastrowid}


@router.post("/questions/{qid}/toggle")
def toggle_question(qid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("UPDATE questions SET asked=1-asked WHERE id=? AND user_id=?", (qid, user["id"])); conn.commit(); return {"ok": True}


@router.delete("/questions/{qid}")
def del_question(qid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM questions WHERE id=? AND user_id=?", (qid, user["id"])); conn.commit(); return {"ok": True}


@router.get("/care/summary.pdf")
def summary_pdf(user=Depends(current_user), conn=Depends(get_db)):
    pdf = build_summary(conn, user)
    return Response(pdf, media_type="application/pdf", headers={"Content-Disposition": 'attachment; filename="pcos_doctor_summary.pdf"'})


# ---------- Learning hub ----------
@router.get("/learn")
def learn():
    return {"articles": [{k: a[k] for k in ("slug", "title", "topic", "minutes", "summary")} for a in content.ARTICLES], "myths": content.MYTHS}


@router.get("/learn/{slug}")
def article(slug: str):
    for a in content.ARTICLES:
        if a["slug"] == slug: return a
    raise HTTPException(404, "Article not found.")

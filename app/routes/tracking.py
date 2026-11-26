import json
from datetime import date, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator, model_validator

from app.auth import current_user
from app.db import get_db
from app.logic.cycles import cycle_stats
from app.logic.insights import SYMPTOMS, row_to_checkin
from app.logic.safety import SUPPORT, needs_support

router = APIRouter(prefix="/api", tags=["tracking"])


def _day(s: str) -> date:
    try:
        d = date.fromisoformat(s)
    except ValueError:
        raise HTTPException(422, "Date must look like 2026-11-15.")
    if d > date.today() + timedelta(days=1):
        raise HTTPException(422, "Date cannot be in the future.")
    return d


class CheckinIn(BaseModel):
    mood: int | None = Field(None, ge=1, le=5)
    energy: int | None = Field(None, ge=1, le=5)
    stress: int | None = Field(None, ge=1, le=5)
    sleep_hours: float | None = Field(None, ge=0, le=24)
    water: int | None = Field(None, ge=0, le=30)
    exercise_min: int | None = Field(None, ge=0, le=600)
    symptoms: list[str] = []
    note: str = Field("", max_length=2000)

    @field_validator("symptoms")
    @classmethod
    def known(cls, v):
        bad = [s for s in v if s not in SYMPTOMS]
        if bad: raise ValueError(f"Unknown symptoms: {bad}")
        return sorted(set(v))


@router.put("/checkins/{day}")
def save_checkin(day: str, body: CheckinIn, user=Depends(current_user), conn=Depends(get_db)):
    d = _day(day).isoformat()
    conn.execute("""INSERT INTO checkins(user_id,day,mood,energy,stress,sleep_hours,water,exercise_min,symptoms,note)
                    VALUES(?,?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(user_id,day) DO UPDATE SET mood=excluded.mood, energy=excluded.energy, stress=excluded.stress,
                    sleep_hours=excluded.sleep_hours, water=excluded.water, exercise_min=excluded.exercise_min,
                    symptoms=excluded.symptoms, note=excluded.note""",
                 (user["id"], d, body.mood, body.energy, body.stress, body.sleep_hours, body.water, body.exercise_min,
                  json.dumps(body.symptoms), body.note))
    conn.commit()
    out = {"saved": True, "day": d}
    if needs_support(body.note):
        out["support"] = SUPPORT
    return out


@router.get("/checkins")
def list_checkins(days: int = 90, user=Depends(current_user), conn=Depends(get_db)):
    since = (date.today() - timedelta(days=min(max(days, 1), 730) - 1)).isoformat()
    rows = conn.execute("SELECT * FROM checkins WHERE user_id=? AND day>=? ORDER BY day", (user["id"], since)).fetchall()
    return [row_to_checkin(r) for r in rows]


@router.get("/checkins/{day}")
def get_checkin(day: str, user=Depends(current_user), conn=Depends(get_db)):
    r = conn.execute("SELECT * FROM checkins WHERE user_id=? AND day=?", (user["id"], _day(day).isoformat())).fetchone()
    return row_to_checkin(r) if r else None


class CycleIn(BaseModel):
    start_date: date
    end_date: date | None = None
    flow: Literal["light", "medium", "heavy"] | None = None
    note: str = Field("", max_length=300)

    @model_validator(mode="after")
    def order(self):
        if self.start_date > date.today() + timedelta(days=1): raise ValueError("Start date cannot be in the future.")
        if self.end_date and self.end_date < self.start_date: raise ValueError("End date is before start date.")
        if self.end_date and (self.end_date - self.start_date).days > 15: raise ValueError("A period longer than 15 days looks like a mistake. Please check the dates.")
        return self


def _cycle_rows(conn, uid):
    return conn.execute("SELECT * FROM cycles WHERE user_id=? ORDER BY start_date", (uid,)).fetchall()


@router.post("/cycles")
def add_cycle(body: CycleIn, user=Depends(current_user), conn=Depends(get_db)):
    if conn.execute("SELECT 1 FROM cycles WHERE user_id=? AND start_date=?", (user["id"], body.start_date.isoformat())).fetchone():
        raise HTTPException(409, "A period starting on this date is already logged.")
    cur = conn.execute("INSERT INTO cycles(user_id,start_date,end_date,flow,note) VALUES(?,?,?,?,?)",
                       (user["id"], body.start_date.isoformat(), body.end_date.isoformat() if body.end_date else None, body.flow, body.note))
    conn.commit()
    return {"id": cur.lastrowid}


@router.get("/cycles")
def list_cycles(user=Depends(current_user), conn=Depends(get_db)):
    rows = _cycle_rows(conn, user["id"])
    return {"cycles": [dict(r) for r in reversed(rows)], "stats": cycle_stats(rows, date.today())}


@router.patch("/cycles/{cid}")
def edit_cycle(cid: int, body: CycleIn, user=Depends(current_user), conn=Depends(get_db)):
    cur = conn.execute("UPDATE cycles SET start_date=?, end_date=?, flow=?, note=? WHERE id=? AND user_id=?",
                       (body.start_date.isoformat(), body.end_date.isoformat() if body.end_date else None, body.flow, body.note, cid, user["id"]))
    conn.commit()
    if not cur.rowcount: raise HTTPException(404, "Not found.")
    return {"ok": True}


@router.delete("/cycles/{cid}")
def delete_cycle(cid: int, user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM cycles WHERE id=? AND user_id=?", (cid, user["id"]))
    conn.commit()
    return {"ok": True}

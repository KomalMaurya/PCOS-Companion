import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.auth import current_user, hash_password, make_token, verify_password
from app.db import get_db

router = APIRouter(prefix="/api", tags=["account"])


def _now(): return datetime.now(timezone.utc).isoformat(timespec="seconds")


def public_user(r) -> dict:
    return {"id": r["id"], "name": r["name"], "email": r["email"], "lang": r["lang"],
            "prefs": json.loads(r["prefs"]), "goals": json.loads(r["goals"]), "is_demo": bool(r["is_demo"])}


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    email: str = Field(min_length=5, max_length=120, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=8, max_length=100)
    consent: bool
    lang: str = "en"

    @field_validator("consent")
    @classmethod
    def must_consent(cls, v):
        if not v: raise ValueError("Consent is required to create an account.")
        return v


class LoginIn(BaseModel):
    email: str
    password: str


class ProfileIn(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=60)
    lang: str | None = Field(None, pattern="^(en|hi)$")
    prefs: dict | None = None
    goals: dict | None = None


@router.post("/auth/register")
def register(body: RegisterIn, conn=Depends(get_db)):
    email = body.email.lower().strip()
    if conn.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
        raise HTTPException(409, "An account with this email already exists.")
    h, salt = hash_password(body.password)
    cur = conn.execute("INSERT INTO users(name,email,pw_hash,salt,lang,consent_at,created_at) VALUES(?,?,?,?,?,?,?)",
                       (body.name.strip(), email, h, salt, body.lang if body.lang in ("en", "hi") else "en", _now(), _now()))
    conn.commit()
    row = conn.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    return {"token": make_token(row["id"]), "user": public_user(row)}


@router.post("/auth/login")
def login(body: LoginIn, conn=Depends(get_db)):
    row = conn.execute("SELECT * FROM users WHERE email=?", (body.email.lower().strip(),)).fetchone()
    if not row or not verify_password(body.password, row["pw_hash"], row["salt"]):
        raise HTTPException(401, "Email or password is incorrect.")
    return {"token": make_token(row["id"]), "user": public_user(row)}


@router.get("/me")
def me(user=Depends(current_user)):
    return public_user(user)


@router.patch("/me")
def update_me(body: ProfileIn, user=Depends(current_user), conn=Depends(get_db)):
    prefs = {**json.loads(user["prefs"]), **(body.prefs or {})}
    goals = {**json.loads(user["goals"]), **(body.goals or {})}
    conn.execute("UPDATE users SET name=?, lang=?, prefs=?, goals=? WHERE id=?",
                 (body.name or user["name"], body.lang or user["lang"], json.dumps(prefs), json.dumps(goals), user["id"]))
    conn.commit()
    return public_user(conn.execute("SELECT * FROM users WHERE id=?", (user["id"],)).fetchone())


@router.get("/me/export")
def export_data(user=Depends(current_user), conn=Depends(get_db)):
    out = {"user": public_user(user)}
    for t in ("checkins", "cycles", "screenings", "lab_reports", "visits", "reminders", "questions"):
        out[t] = [dict(r) for r in conn.execute(f"SELECT * FROM {t} WHERE user_id=?", (user["id"],))]
    return out


@router.delete("/me")
def delete_me(user=Depends(current_user), conn=Depends(get_db)):
    conn.execute("DELETE FROM users WHERE id=?", (user["id"],))
    conn.commit()
    return {"deleted": True}

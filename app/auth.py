
"""Accounts without extra packages: scrypt password hashes and HMAC-signed tokens."""
import base64, hashlib, hmac, json, os, secrets, time
from pathlib import Path
from typing import Optional, Tuple

from fastapi import Depends, Header, HTTPException

from app.db import ROOT, get_db

TOKEN_DAYS = 30


def _secret() -> bytes:
    env = os.environ.get("PCOS_SECRET")
    if env:
        return env.encode()
    path = ROOT / "data" / ".secret"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(secrets.token_hex(32))
    return path.read_text().strip().encode()


def hash_password(password: str, salt: Optional[str] = None) -> Tuple[str, str]:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=salt.encode(), n=2 ** 14, r=8, p=1, dklen=32)
    return digest.hex(), salt


def verify_password(password: str, pw_hash: str, salt: str) -> bool:
    return hmac.compare_digest(hash_password(password, salt)[0], pw_hash)


def make_token(user_id: int) -> str:
    payload = base64.urlsafe_b64encode(json.dumps({"uid": user_id, "exp": int(time.time()) + TOKEN_DAYS * 86400}).encode()).decode()
    sig = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
    return f"{payload}.{sig}"


def read_token(token: str) -> Optional[int]:
    try:
        payload, sig = token.rsplit(".", 1)
        good = hmac.new(_secret(), payload.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, good):
            return None
        data = json.loads(base64.urlsafe_b64decode(payload.encode()))
        return data["uid"] if data["exp"] > time.time() else None
    except Exception:
        return None


def current_user(authorization: str = Header(default=""), conn=Depends(get_db)):
    token = authorization.removeprefix("Bearer ").strip()
    uid = read_token(token) if token else None
    row = conn.execute("SELECT * FROM users WHERE id=?", (uid,)).fetchone() if uid else None
    if not row:
        raise HTTPException(401, "Please log in again.")
    return row

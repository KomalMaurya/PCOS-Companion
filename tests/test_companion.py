import os, tempfile
from datetime import date, timedelta

import pytest

os.environ["PCOS_DB"] = os.path.join(tempfile.mkdtemp(), "t.db")
os.environ["PCOS_SECRET"] = "test-secret"
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

today = date.today()
iso = lambda n: (today - timedelta(days=n)).isoformat()  # noqa: E731


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def register(c, email, name="Test"):
    r = c.post("/api/auth/register", json={"name": name, "email": email, "password": "password1", "consent": True})
    assert r.status_code == 200, r.text
    return {"Authorization": "Bearer " + r.json()["token"]}


@pytest.fixture(scope="module")
def h(client): return register(client, "a@example.com")


def test_register_needs_consent_and_strong_password(client):
    assert client.post("/api/auth/register", json={"name": "x", "email": "b@example.com", "password": "password1", "consent": False}).status_code == 422
    assert client.post("/api/auth/register", json={"name": "x", "email": "b@example.com", "password": "short", "consent": True}).status_code == 422


def test_duplicate_email_and_login(client, h):
    assert client.post("/api/auth/register", json={"name": "x", "email": "A@example.com", "password": "password1", "consent": True}).status_code == 409
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "password1"}).status_code == 200
    assert client.post("/api/auth/login", json={"email": "a@example.com", "password": "wrongpass"}).status_code == 401


def test_requires_auth(client):
    assert client.get("/api/home").status_code == 401
    assert client.get("/api/home", headers={"Authorization": "Bearer junk"}).status_code == 401


def test_checkin_upsert_validation_and_support(client, h):
    body = {"mood": 4, "energy": 3, "stress": 2, "sleep_hours": 7.5, "water": 8, "exercise_min": 30, "symptoms": ["acne"], "note": "ok day"}
    assert client.put(f"/api/checkins/{iso(0)}", json=body, headers=h).status_code == 200
    client.put(f"/api/checkins/{iso(0)}", json={**body, "mood": 2}, headers=h)
    rows = client.get("/api/checkins?days=7", headers=h).json()
    assert len(rows) == 1 and rows[0]["mood"] == 2
    assert client.put(f"/api/checkins/{iso(0)}", json={**body, "mood": 9}, headers=h).status_code == 422
    assert client.put(f"/api/checkins/{iso(0)}", json={**body, "symptoms": ["nonsense"]}, headers=h).status_code == 422
    future = (today + timedelta(days=10)).isoformat()
    assert client.put(f"/api/checkins/{future}", json=body, headers=h).status_code == 422
    r = client.put(f"/api/checkins/{iso(1)}", json={**body, "note": "I want to die"}, headers=h).json()
    assert "support" in r and "14416" in r["support"]["message"]


def test_cycles_and_stats(client, h):
    for n in (100, 62, 20, 5):
        assert client.post("/api/cycles", json={"start_date": iso(n)}, headers=h).status_code == 200
    assert client.post("/api/cycles", json={"start_date": iso(5)}, headers=h).status_code == 409
    assert client.post("/api/cycles", json={"start_date": iso(3), "end_date": iso(40)}, headers=h).status_code == 422
    st = client.get("/api/cycles", headers=h).json()["stats"]
    assert st["regularity"] == "irregular" and st["avg_length"] == 32 and "next_start" in st


def test_insights_home_journal_journey(client, h):
    for n in range(2, 25):
        client.put(f"/api/checkins/{iso(n)}", json={"mood": 3, "sleep_hours": 4 + n % 5, "stress": 3, "symptoms": ["acne"] * (n % 2) + ["fatigue"] * (1 if n % 5 < 2 else 0)}, headers=h)
    ins = client.get("/api/insights?days=30", headers=h).json()
    assert ins["logged_days"] >= 20 and ins["messages"] and ins["series"]
    home = client.get("/api/home", headers=h).json()
    assert home["today_logged"] and home["streak"] >= 1 and len(home["badges"]) == 7
    assert "summary" in client.get("/api/journal", headers=h).json()
    assert len(client.get("/api/journey?months=3", headers=h).json()["months"]) == 3


def test_labs_flow(client, h):
    r = client.post("/api/labs", json={"report_date": iso(30), "values": {"tsh": {"value": 2.0}, "vitd": {"value": 15}}}, headers=h)
    assert r.status_code == 200
    r2 = client.post("/api/labs", json={"report_date": iso(1), "values": {"tsh": {"value": 5.0}, "vitd": {"value": 25}, "glucose": {"value": 90}, "insulin": {"value": 20}}}, headers=h).json()
    by = {i["key"]: i for i in r2["items"]}
    assert by["tsh"]["status"] == "high" and by["tsh"]["change"]["direction"] == "up"
    assert by["vitd"]["status"] == "low" and r2["extras"] and r2["questions"]
    lab_range = client.post("/api/labs", json={"report_date": iso(0), "values": {"tsh": {"value": 5.0, "lab_low": 0.5, "lab_high": 6.0}}}, headers=h).json()
    assert lab_range["items"][0]["status"] == "normal" and lab_range["items"][0]["range_source"] == "your lab"
    assert client.post("/api/labs", json={"report_date": iso(0), "values": {}}, headers=h).status_code == 422
    assert len(client.get("/api/labs", headers=h).json()) == 3
    assert "tsh" in client.get("/api/labs/trends", headers=h).json()
    assert client.get("/api/labs/parameters").status_code == 200


def test_plan(client, h):
    m = client.get("/api/plan/meals?diet=veg&budget=1&seed=3", headers=h).json()
    assert len(m["days"]) == 7
    assert not any("chicken" in d[s]["name"].lower() or "fish" in d[s]["name"].lower() or "egg" in d[s]["name"].lower() for d in m["days"] for s in ("breakfast", "lunch", "snack", "dinner"))
    assert len(client.get("/api/plan/exercise?level=intermediate", headers=h).json()["days"]) == 7
    assert "water" in client.get("/api/plan/progress", headers=h).json()
    assert client.patch("/api/me", json={"goals": {"water": 10}}, headers=h).json()["goals"]["water"] == 10


def test_care_and_summary(client, h):
    assert client.post("/api/visits", json={"day": iso(2), "doctor": "Dr X"}, headers=h).status_code == 200
    rid = client.post("/api/reminders", json={"title": "Scan", "kind": "test", "due_date": iso(-3)}, headers=h).json()["id"]
    client.post(f"/api/reminders/{rid}/toggle", headers=h)
    assert client.get("/api/reminders", headers=h).json()[-1]["done"] == 1
    client.post("/api/questions", json={"text": "Do I need a repeat test?"}, headers=h)
    assert client.get("/api/questions", headers=h).json()
    r = client.get("/api/care/summary.pdf", headers=h)
    assert r.status_code == 200 and r.content[:4] == b"%PDF"


def test_screening_save_and_public_learn(client, h):
    p = dict(tier=1, age=24, bmi=29, cycle_irregular=1, weight_gain=1, hair_growth=1, skin_darkening=1, hair_loss=1, pimples=1, fast_food=1, regular_exercise=0)
    assert client.post("/api/screenings", json=p, headers=h).status_code == 200
    assert client.get("/api/screenings", headers=h).json()[0]["tier"] == 1
    d = client.get("/api/learn").json()
    assert len(d["articles"]) >= 8 and len(d["myths"]) >= 8
    assert client.get("/api/learn/what-is-pcos").status_code == 200 and client.get("/api/learn/nope").status_code == 404


def test_privacy_isolation_export_delete(client, h):
    other = register(client, "c@example.com", "Other")
    assert client.get("/api/checkins?days=30", headers=other).json() == []
    assert client.get("/api/labs", headers=other).json() == []
    lid = client.get("/api/labs", headers=h).json()[0]["id"]
    assert client.get(f"/api/labs/{lid}", headers=other).status_code == 404
    ex = client.get("/api/me/export", headers=h).json()
    assert ex["checkins"] and ex["user"]["email"] == "a@example.com"
    assert client.delete("/api/me", headers=other).status_code == 200
    assert client.get("/api/me", headers=other).status_code == 401

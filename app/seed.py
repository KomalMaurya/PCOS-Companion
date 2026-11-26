"""Creates a DEMO account filled with 120 days of SYNTHETIC data, so the app looks alive in a demo or viva.

    python -m app.seed          # login: demo@pcos.app / demo1234
Never present this data as real. Delete data/companion.db to start fresh.
"""
import json, random
from datetime import date, datetime, timedelta, timezone

from app.auth import hash_password
from app.db import connect, init_db

EMAIL, PASSWORD = "demo@pcos.app", "demo1234"
INPUTS = dict(tier=1, age=24, bmi=27.5, cycle_irregular=1, weight_gain=1, hair_growth=1, skin_darkening=0, hair_loss=0, pimples=1, fast_food=1, regular_exercise=0)


def seed(days: int = 120):
    init_db(); conn = connect(); rng = random.Random(7); today = date.today()
    conn.execute("DELETE FROM users WHERE email=?", (EMAIL,))
    h, salt = hash_password(PASSWORD); iso = datetime.now(timezone.utc).isoformat(timespec="seconds")
    uid = conn.execute("INSERT INTO users(name,email,pw_hash,salt,lang,prefs,goals,consent_at,created_at,is_demo) VALUES(?,?,?,?,?,?,?,?,?,1)",
                       ("Aditi (demo)", EMAIL, h, salt, "en", json.dumps({"diet": "veg", "budget": 2, "level": "beginner"}), json.dumps({"water": 8, "sleep": 8, "exercise": 30}), iso, iso)).lastrowid
    # cycles: irregular, 28 to 44 days
    start, starts = today - timedelta(days=days), []
    d = start
    while d <= today:
        starts.append(d); d += timedelta(days=rng.choice([29, 33, 38, 31, 42, 35, 30]))
    for s in starts:
        conn.execute("INSERT INTO cycles(user_id,start_date,end_date,flow,note) VALUES(?,?,?,?,?)",
                     (uid, s.isoformat(), (s + timedelta(days=rng.choice([3, 4, 5]))).isoformat() if s < today - timedelta(days=6) else None, rng.choice(["light", "medium", "medium", "heavy"]), ""))
    notes = ["Felt tired after lunch.", "Skipped the walk, work was hectic.", "Good day, finished my yoga.", "Skin breakout again today.",
             "Slept badly, mind was racing.", "Tried ragi dosa, loved it.", "Mood low before period.", "Long walk with a friend. Felt great."]
    for i in range(days):
        day = today - timedelta(days=days - 1 - i)
        if rng.random() < 0.18 and i < days - 3: continue  # missed days
        sleep = round(max(4.5, min(9.5, rng.gauss(7, 1.1))), 1); stress = max(1, min(5, round(rng.gauss(3, 1))))
        ex = rng.choice([0, 0, 15, 20, 30, 30, 45]); mood = max(1, min(5, round(3 + (sleep - 7) * 0.5 + ex / 60 - (stress - 3) * 0.4 + rng.gauss(0, .6))))
        energy = max(1, min(5, round(3 + (sleep - 7) * 0.6 + rng.gauss(0, .7))))
        p = 0.25 + max(0, 7 - sleep) * 0.12 + (stress - 3) * 0.06
        syms = [s for s, w in (("acne", .5), ("fatigue", .6), ("bloating", .45), ("cravings", .4), ("hair_fall", .3), ("mood_swings", .35), ("cramps", .2), ("headache", .15)) if rng.random() < p * w]
        conn.execute("INSERT INTO checkins(user_id,day,mood,energy,stress,sleep_hours,water,exercise_min,symptoms,note) VALUES(?,?,?,?,?,?,?,?,?,?)",
                     (uid, day.isoformat(), mood, energy, stress, sleep, max(2, min(12, round(rng.gauss(6.5, 2)))), ex, json.dumps(sorted(syms)), rng.choice(notes) if rng.random() < .25 else ""))
    from app import deps
    from app.routes.features import now  # noqa
    from app.predictor import Predictor
    pr = Predictor()
    for ago, bmi in ((75, 28.1), (4, 27.5)):
        r = pr.predict(1, {**INPUTS, "bmi": bmi})
        conn.execute("INSERT INTO screenings(user_id,created_at,tier,risk,band,inputs,factors) VALUES(?,?,?,?,?,?,?)",
                     (uid, (datetime.now(timezone.utc) - timedelta(days=ago)).isoformat(timespec="seconds"), 1, r["risk"], r["band"], json.dumps({**INPUTS, "bmi": bmi}), json.dumps(r["factors"])))
    for ago, vals in ((80, {"tsh": {"value": 3.1}, "glucose": {"value": 98}, "insulin": {"value": 21}, "vitd": {"value": 14}, "hb": {"value": 11.4}, "testosterone": {"value": 62}}),
                      (12, {"tsh": {"value": 2.6}, "glucose": {"value": 94}, "insulin": {"value": 16}, "vitd": {"value": 26}, "hb": {"value": 12.1}, "testosterone": {"value": 58}, "amh": {"value": 5.2}})):
        conn.execute("INSERT INTO lab_reports(user_id,report_date,lab_name,vals) VALUES(?,?,?,?)", (uid, (today - timedelta(days=ago)).isoformat(), "Demo Diagnostics", json.dumps(vals)))
    conn.execute("INSERT INTO visits(user_id,day,doctor,clinic,notes,advice) VALUES(?,?,?,?,?,?)", (uid, (today - timedelta(days=70)).isoformat(), "Dr. Demo Sharma", "City Women's Clinic", "Irregular cycles for 8 months.", "Lifestyle changes, repeat tests in 2 months."))
    for title, kind, ahead in (("Follow-up with gynaecologist", "appointment", 6), ("Repeat vitamin D test", "test", 14), ("Pelvic ultrasound", "test", 3)):
        conn.execute("INSERT INTO reminders(user_id,title,kind,due_date) VALUES(?,?,?,?)", (uid, title, kind, (today + timedelta(days=ahead)).isoformat()))
    for q in ("Is my vitamin D low enough to need a supplement?", "Should I repeat the AMH test?"):
        conn.execute("INSERT INTO questions(user_id,text,created_at) VALUES(?,?,?)", (uid, q, iso))
    conn.commit(); conn.close()
    print(f"Demo account ready.  Email: {EMAIL}   Password: {PASSWORD}   (synthetic data)")


if __name__ == "__main__":
    seed()

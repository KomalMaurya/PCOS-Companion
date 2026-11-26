"""SQLite storage (standard library only, no extra install). One file: data/companion.db"""
import os
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
  pw_hash TEXT NOT NULL, salt TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'en',
  prefs TEXT NOT NULL DEFAULT '{}', goals TEXT NOT NULL DEFAULT '{}',
  consent_at TEXT NOT NULL, created_at TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS checkins (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, mood INTEGER, energy INTEGER, stress INTEGER, sleep_hours REAL,
  water INTEGER, exercise_min INTEGER, symptoms TEXT NOT NULL DEFAULT '[]', note TEXT NOT NULL DEFAULT '',
  UNIQUE(user_id, day));
CREATE TABLE IF NOT EXISTS cycles (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  start_date TEXT NOT NULL, end_date TEXT, flow TEXT, note TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS screenings (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL, tier INTEGER NOT NULL, risk REAL NOT NULL, band TEXT NOT NULL,
  inputs TEXT NOT NULL, factors TEXT NOT NULL DEFAULT '[]');
CREATE TABLE IF NOT EXISTS lab_reports (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_date TEXT NOT NULL, lab_name TEXT NOT NULL DEFAULT '', vals TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS visits (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day TEXT NOT NULL, doctor TEXT NOT NULL DEFAULT '', clinic TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '', advice TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, kind TEXT NOT NULL DEFAULT 'other', due_date TEXT NOT NULL,
  due_time TEXT NOT NULL DEFAULT '', done INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text TEXT NOT NULL, created_at TEXT NOT NULL, asked INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS idx_checkins ON checkins(user_id, day);
CREATE INDEX IF NOT EXISTS idx_cycles ON cycles(user_id, start_date);
"""


def db_path() -> Path:
    return Path(os.environ.get("PCOS_DB", ROOT / "data" / "companion.db"))


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(db_path(), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    db_path().parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    conn.executescript(SCHEMA)
    conn.commit()
    conn.close()


def get_db():
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()

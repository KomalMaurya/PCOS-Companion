# PCOS Companion

A full-stack women's health app for PCOS: **FastAPI backend + SQLite + browser frontend + ML risk model**.
Built as a final-year project, designed like a real product.

## Features

| # | Feature | What it does |
|---|---|---|
| 1 | **Risk screening** | Two-tier XGBoost model (Tier 1 needs no lab test, Tier 2 adds ultrasound and hormones), with explanations and a PDF. Works without an account. |
| 2 | **Daily check-in and journal** | 30-second tap check-in (mood, energy, stress, sleep, water, exercise, 12 symptoms) plus a free-text or voice-dictated note |
| 3 | **Cycle tracker** | Calendar, cycle ring, average length, regularity check (21 to 35 day range), next-period estimate |
| 4 | **Health insights** | Trends, symptom calendar heatmap, week-on-week change, plain-language patterns (sleep vs symptoms etc.) |
| 5 | **Report explainer** | Upload a text-based PDF or type values. 17 tests explained in simple language, your lab's own range used first, comparison with your previous report, HOMA-IR and LH:FSH, auto-generated doctor questions |
| 6 | **Lifestyle planner** | Indian meal plan (veg / egg / non-veg, 3 budgets), beginner and intermediate movement plan with yoga, editable goals with progress rings |
| 7 | **Learning hub** | 9 guides, searchable, plus Myth vs Fact cards |
| 8 | **Care companion** | Reminders, doctor-visit log, question list, one-page **doctor summary PDF**, find-care links |
| 9 | **My PCOS Journey** | Monthly timeline joining check-ins, periods, screenings, lab reports and visits, with badges and streaks |
| 10 | **Extras** | English and Hindi, dark mode, privacy tools (export all data, delete account), crisis-support prompt in journal notes, mobile layout |

## Run it (Windows PowerShell)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m ml.train --demo          # trains the ML model on YOUR machine (use plain `python -m ml.train` with the Kaggle file)
python -m app.seed                 # optional: demo account with 120 days of synthetic data
python -m uvicorn app.main:app --port 8080
```

Open http://127.0.0.1:8080. Demo login: `demo@pcos.app` / `demo1234`. API docs: http://127.0.0.1:8080/docs

Always use `python -m ...` (this avoids the "pip.exe blocked" problem). If port 8080 is busy, change `--port`.
Retrain on every new computer, because the saved model must match your installed libraries.

## Real data vs demo data

- The **ML model** needs the Kaggle PCOS dataset for real results: put `PCOS_data_without_infertility.xlsx` in `data/`, then `python -m ml.train`.
- The **demo account** (`app.seed`) is synthetic. It exists only so the app looks alive in a demo. Never present it as real data.
- Without the Kaggle file, the screening page shows a "demo model" banner.

## Project structure

```
app/
  main.py            FastAPI app, serves the frontend
  db.py  auth.py     SQLite storage; scrypt passwords and signed tokens (standard library only)
  routes/            auth, tracking (check-ins, cycles), insights (home, journal, journey), features (labs, plan, care, learn)
  logic/             cycles, insights, labs (explainer), lifestyle, content, safety, summary_pdf
  predictor.py       ML prediction and explanations   seed.py   demo data
ml/                  data loading and model training
frontend/            index.html, css/styles.css, js/ (core, screening, pages1, pages2, main)
tools/               builds the college report (.docx) and presentation (.pptx) from your training results
tests/               19 automated tests
```

## Safety, privacy and honesty (say these in your viva)

- **Not a medical device.** Screening and explanations only. The report explainer never diagnoses and never suggests medicines or doses.
- **Reference ranges** are typical adult ranges and vary between labs, so the range printed on the user's report always takes priority.
- **Privacy:** data stays in a local SQLite file (`data/companion.db`), is private per account, and can be exported or deleted by the user. Passwords are hashed (scrypt). Consent is required at sign-up (relevant to India's DPDP Act 2023).
- **Mental-health safety:** if a journal note contains crisis phrases, the app shows free Indian helplines (Tele-MANAS 14416, KIRAN 1800-599-0019, 112). This keyword check is basic and will miss many phrasings.
- **Content review:** articles are general education written for this project. Have a doctor or mentor review them and add their name before any real-world use.

## Known limitations

- PDF upload reads text-based PDFs only (not photos or scans). Photo OCR is future work.
- Community forum and in-app doctor chat are not included: they need moderation and real providers.
- Cycle and ovulation predictions are estimates, since PCOS cycles are irregular.
- SQLite and a local secret key suit a college demo. A real launch needs a hosted database, HTTPS, rate limiting and a privacy review.
- No clinical validation of the risk model.

## Tests

```powershell
python -m pytest -q
```

## Report and slides

`python -m tools.build_all` builds `deliverables/PCOS_Project_Report.docx` and `PCOS_Presentation.pptx` from your training results
(these currently describe the ML screening core; extend the chapters to cover the new features).

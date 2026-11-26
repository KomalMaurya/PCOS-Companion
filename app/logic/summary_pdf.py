"""Doctor-ready summary PDF built from the user's own records."""
import json
from datetime import date, datetime, timedelta
from io import BytesIO

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

from app.logic import labs
from app.logic.cycles import cycle_stats
from app.logic.insights import build_insights, row_to_checkin

PLUM = colors.HexColor("#4B2E83")


def build_summary(conn, user) -> bytes:
    uid, today = user["id"], date.today()
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
                            title="PCOS health summary")
    ss = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=ss["Title"], fontSize=20, alignment=0, textColor=colors.HexColor("#231F2E"))
    h2 = ParagraphStyle("h2", parent=ss["Heading2"], textColor=PLUM, spaceBefore=10, spaceAfter=4)
    body = ParagraphStyle("b", parent=ss["BodyText"], leading=14)
    small = ParagraphStyle("s", parent=body, fontSize=8.5, textColor=colors.HexColor("#6B6578"))

    def tbl(rows, widths, header=True):
        t = Table(rows, colWidths=[w * mm for w in widths])
        style = [("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#DDD8E6")), ("PADDING", (0, 0), (-1, -1), 5), ("FONTSIZE", (0, 0), (-1, -1), 9.5)]
        if header: style += [("BACKGROUND", (0, 0), (-1, 0), PLUM), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white)]
        t.setStyle(TableStyle(style)); return t

    s = [Paragraph("PCOS Health Summary", h1),
         Paragraph(f"For: {user['name']}   |   Generated {datetime.now():%d %B %Y}   |   Self-reported data from the PCOS Companion app", small),
         Spacer(1, 6)]
    if user["is_demo"]:
        s.append(Paragraph("<b>Demo account: this data is synthetic.</b>", ParagraphStyle("w", parent=body, textColor=colors.HexColor("#B3304A"))))

    scr = conn.execute("SELECT * FROM screenings WHERE user_id=? ORDER BY created_at DESC LIMIT 1", (uid,)).fetchone()
    s.append(Paragraph("Risk screening", h2))
    s.append(Paragraph(f"Latest screening ({scr['created_at'][:10]}, Tier {scr['tier']}): estimated {round(scr['risk']*100)}% ({scr['band']} likelihood). "
                       "This is a screening aid, not a diagnosis." if scr else "No screening completed.", body))

    cs = cycle_stats(conn.execute("SELECT * FROM cycles WHERE user_id=? ORDER BY start_date", (uid,)).fetchall(), today)
    s.append(Paragraph("Menstrual cycle", h2))
    if cs.get("has_data") and cs.get("avg_length"):
        s.append(tbl([["Cycles logged", "Average length", "Shortest / longest", "Pattern", "Last period start"],
                      [cs["cycles_logged"], f"{cs['avg_length']} days", f"{cs.get('shortest','-')} / {cs.get('longest','-')} days",
                       cs["regularity"].replace("_", " "), cs["last_start"]]], [28, 32, 38, 32, 36]))
    else:
        s.append(Paragraph("Not enough cycle data logged yet.", body))

    rows = [row_to_checkin(r) for r in conn.execute("SELECT * FROM checkins WHERE user_id=? AND day>=? ORDER BY day", (uid, (today - timedelta(days=60)).isoformat()))]
    ins = build_insights(rows, 30, today)
    s.append(Paragraph("Last 30 days (self-reported)", h2))
    sm = ins["summary"]
    s.append(Paragraph(f"Days logged: {ins['logged_days']} of 30. Average mood {sm['mood'] or '-'}/5, energy {sm['energy'] or '-'}/5, stress {sm['stress'] or '-'}/5, "
                       f"sleep {sm['sleep'] or '-'} h, water {sm['water'] or '-'} glasses, exercise {sm['exercise'] or '-'} min/day.", body))
    if ins["symptom_frequency"]:
        s.append(Spacer(1, 4))
        s.append(tbl([["Symptom", "Days", "Share of logged days"]] + [[f["label"], f["days"], f"{f['percent']}%"] for f in ins["symptom_frequency"][:8]], [70, 30, 50]))

    lab = conn.execute("SELECT * FROM lab_reports WHERE user_id=? ORDER BY report_date DESC LIMIT 1", (uid,)).fetchone()
    s.append(Paragraph("Latest lab report", h2))
    if lab:
        ex = labs.explain(json.loads(lab["vals"]))
        s.append(Paragraph(f"Report date: {lab['report_date']} {('(' + lab['lab_name'] + ')') if lab['lab_name'] else ''}", small))
        s.append(tbl([["Test", "Value", "Range used", "Status"]] + [[i["label"], f"{i['value']} {i['unit']}",
                      f"{i['range_low'] if i['range_low'] is not None else '-'} to {i['range_high'] if i['range_high'] is not None else '-'}", i["status"]] for i in ex["items"]],
                     [55, 40, 45, 30]))
    else:
        s.append(Paragraph("No lab reports saved.", body))

    qs = [r["text"] for r in conn.execute("SELECT * FROM questions WHERE user_id=? AND asked=0 ORDER BY created_at", (uid,))]
    s.append(Paragraph("Questions I would like to ask", h2))
    s += [Paragraph(f"{i}. {q}", body) for i, q in enumerate(qs, 1)] or [Paragraph("None noted.", body)]
    s += [Spacer(1, 12), Paragraph("This summary is generated from information the user entered. It is not a diagnosis or medical advice.", small)]
    doc.build(s)
    return buf.getvalue()

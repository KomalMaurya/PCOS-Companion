"""Plain-language lab report explainer. General adult-female reference ranges; the lab's own range always wins.
This explains values. It does not diagnose and never suggests medicines or doses."""
import base64, io, re

P = {}
def _p(key, label, unit, low, high, aliases, what, high_note="", low_note="", pcos=""):
    P[key] = dict(key=key, label=label, unit=unit, low=low, high=high, aliases=aliases,
                  what=what, high_note=high_note, low_note=low_note, pcos=pcos)

_p("tsh", "TSH (thyroid)", "mIU/L", 0.4, 4.0, r"\btsh\b|thyroid stimulating",
   "Shows how hard your body is working to keep thyroid hormones balanced.",
   "A high TSH can point to an underactive thyroid, which may cause tiredness, weight gain and irregular periods.",
   "A low TSH can point to an overactive thyroid.",
   "Thyroid problems can look like PCOS, so doctors usually check TSH when periods are irregular.")
_p("glucose", "Fasting glucose", "mg/dL", 70, 99, r"fasting (blood )?(glucose|sugar)|glucose,? fasting|\bfbs\b|fasting plasma glucose",
   "Your blood sugar level after not eating for at least 8 hours.",
   "Fasting values of 100 to 125 mg/dL are usually called the prediabetes range, and 126 or more the diabetes range. A doctor confirms this with repeat tests.",
   "Low fasting sugar is uncommon. Mention it to a doctor if you often feel shaky or faint.",
   "PCOS is linked with insulin resistance, so blood sugar is often checked.")
_p("hba1c", "HbA1c", "%", 4.0, 5.6, r"hba1c|glyc(o)?sylated h(a)?emoglobin|glycated h(a)?emoglobin|\ba1c\b",
   "Your average blood sugar over roughly the last 3 months.",
   "5.7 to 6.4% is usually called the prediabetes range and 6.5% or more the diabetes range. A doctor confirms this.",
   "", "Many women with PCOS have normal sugar but still have insulin resistance, so one normal result does not rule it out.")
_p("insulin", "Fasting insulin", "µIU/mL", 2, 25, r"fasting insulin|insulin,? fasting|insulin \(fasting\)",
   "How much insulin your body needs to keep blood sugar steady.",
   "High fasting insulin can suggest insulin resistance, where the body needs extra insulin to do the same job. Ranges differ between labs.",
   "Low values are usually not a concern on their own.",
   "Insulin resistance is common in PCOS and can drive acne, weight gain and irregular periods.")
_p("chol", "Total cholesterol", "mg/dL", None, 199, r"total cholesterol|cholesterol,? total|cholesterol total",
   "The total amount of cholesterol (a type of blood fat) in your blood.",
   "Total cholesterol of 200 mg/dL or more is above the desirable level. Your doctor looks at LDL, HDL and triglycerides together.", "",
   "Women with PCOS are more likely to have cholesterol changes, so this is worth tracking.")
_p("ldl", "LDL cholesterol", "mg/dL", None, 99, r"\bldl\b",
   "Often called 'bad' cholesterol because high levels can build up in blood vessels.",
   "LDL above 100 mg/dL is above the optimal level; how much it matters depends on your overall health.", "", "")
_p("hdl", "HDL cholesterol", "mg/dL", 50, None, r"\bhdl\b",
   "Often called 'good' cholesterol because it helps clear other cholesterol.", "",
   "For women, HDL below 50 mg/dL is considered low. Regular exercise tends to help.", "")
_p("tg", "Triglycerides", "mg/dL", None, 149, r"triglycerides?|\btg\b",
   "A type of blood fat that rises with sugar and refined carbohydrates.",
   "150 mg/dL or more is above the normal level. Insulin resistance can raise triglycerides.", "", "")
_p("lh", "LH", "mIU/mL", 2, 12, r"\blh\b|luteini[sz]ing",
   "A hormone that helps trigger ovulation. Normal values change with the day of your cycle.",
   "LH can be higher in PCOS, especially compared with FSH, but it is not needed for diagnosis and can be normal.", "",
   "Doctors sometimes look at the LH to FSH ratio together with symptoms and an ultrasound.")
_p("fsh", "FSH", "mIU/mL", 3, 12, r"\bfsh\b|follicle stimulating",
   "A hormone that helps eggs mature. Normal values change with the day of your cycle.", "A high FSH can suggest the ovaries are responding less, and needs a doctor's review.", "", "")
_p("amh", "AMH", "ng/mL", 1.0, 4.0, r"\bamh\b|anti.?m[uü]llerian",
   "A hormone made by small follicles in the ovaries, often used as a marker of egg supply.",
   "AMH is often higher in women with PCOS because there are many small follicles, but a high AMH alone does not confirm PCOS.",
   "A low AMH can mean fewer eggs remaining. It varies with age and needs a doctor's interpretation.", "")
_p("testosterone", "Total testosterone", "ng/dL", 15, 70, r"total testosterone|testosterone,? total|^testosterone",
   "A male-type hormone that women also make in small amounts.",
   "Raised androgens can cause acne, extra hair growth and hair thinning, and are one of the signs doctors look for in PCOS. Other conditions can also raise it.", "", "")
_p("prolactin", "Prolactin", "ng/mL", 4, 25, r"prolactin|\bprl\b",
   "A hormone that mainly controls milk production.",
   "High prolactin can cause irregular or missed periods, so doctors check it to rule out other causes.", "", "")
_p("dheas", "DHEA-S", "µg/dL", 35, 430, r"dhea.?s|dheas|dehydroepiandrosterone",
   "A hormone made by the adrenal glands. Normal values depend a lot on age.",
   "Raised levels can contribute to acne and extra hair, and help doctors understand where androgens come from.", "", "")
_p("vitd", "Vitamin D (25-OH)", "ng/mL", 30, 100, r"vitamin d|25.?\(?oh\)?|25 hydroxy",
   "Important for bones, muscles and hormone health.", "",
   "Below 20 ng/mL is usually called deficiency and 20 to 29 insufficiency. Low vitamin D is common in India and in women with PCOS. A doctor can advise on sun exposure, food or supplements.", "")
_p("b12", "Vitamin B12", "pg/mL", 200, 900, r"vitamin b.?12|cyanocobalamin|\bb12\b",
   "Needed for nerves and red blood cells.", "",
   "Low B12 can cause tiredness and tingling. It is more common in vegetarians, and some medicines (such as metformin) can lower it over time.", "")
_p("hb", "Haemoglobin", "g/dL", 12.0, 15.5, r"h(a)?emoglobin|\bhb\b",
   "The protein in red blood cells that carries oxygen.", "",
   "Low haemoglobin suggests anaemia, which is common in Indian women and can cause tiredness and hair fall. Heavy or long periods can contribute.", "")

CATALOG = list(P.values())


def status(key, value, lab_low=None, lab_high=None):
    p = P[key]
    lo = lab_low if lab_low is not None else p["low"]
    hi = lab_high if lab_high is not None else p["high"]
    if lo is not None and value < lo: return "low"
    if hi is not None and value > hi: return "high"
    return "normal"


def explain(vals: dict, prev: dict | None = None) -> dict:
    """vals: {key: {"value": float, "lab_low": opt, "lab_high": opt}}"""
    items, flagged = [], []
    for key, v in vals.items():
        if key not in P or v.get("value") is None: continue
        p, st = P[key], status(key, v["value"], v.get("lab_low"), v.get("lab_high"))
        note = {"high": p["high_note"], "low": p["low_note"], "normal": "This is within the usual range."}[st] or "Discuss this with your doctor."
        change = None
        if prev and key in prev and prev[key].get("value") is not None:
            old = prev[key]["value"]; diff = round(v["value"] - old, 2)
            change = {"previous": old, "difference": diff, "direction": "up" if diff > 0 else "down" if diff < 0 else "same"}
        lo = v.get("lab_low") if v.get("lab_low") is not None else p["low"]
        hi = v.get("lab_high") if v.get("lab_high") is not None else p["high"]
        items.append({"key": key, "label": p["label"], "unit": p["unit"], "value": v["value"], "status": st,
                      "range_low": lo, "range_high": hi, "range_source": "your lab" if v.get("lab_low") is not None or v.get("lab_high") is not None else "typical adult range",
                      "what": p["what"], "meaning": note, "pcos": p["pcos"], "change": change})
        if st != "normal": flagged.append(p["label"] + (" is higher than the usual range" if st == "high" else " is lower than the usual range"))
    extras = []
    g, i = vals.get("glucose", {}).get("value"), vals.get("insulin", {}).get("value")
    if g and i:
        homa = round(g * i / 405, 2)
        extras.append({"label": "HOMA-IR (calculated)", "value": homa, "status": "high" if homa >= 2.5 else "normal",
                       "meaning": "Estimates insulin resistance from fasting glucose and insulin. Cut-offs vary between labs and studies; a value around 2.5 or more is often flagged."})
    lh, fsh = vals.get("lh", {}).get("value"), vals.get("fsh", {}).get("value")
    if lh and fsh:
        r = round(lh / fsh, 2)
        extras.append({"label": "LH to FSH ratio (calculated)", "value": r, "status": "high" if r > 2 else "normal",
                       "meaning": "A ratio above 2 is sometimes seen in PCOS but is not required for diagnosis. Timing in your cycle matters."})
    qs = ["Do my results, symptoms and ultrasound together fit PCOS?", "Do I need any repeat or extra tests, and when?"]
    for it in items:
        if it["status"] != "normal":
            qs.append(f"My {it['label']} is {it['status']} ({it['value']} {it['unit']}). What could this mean for me, and what should I do about it?")
    qs.append("Which lifestyle changes would help most in my case?")
    return {"items": items, "extras": extras, "flagged": flagged, "questions": qs,
            "disclaimer": "This explains your numbers in general terms. Reference ranges differ between labs, so your lab's printed range comes first. Only a doctor can interpret results for you."}


def extract_pdf_text(data_b64: str) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        raise RuntimeError("PDF reading needs the 'pypdf' package: python -m pip install pypdf")
    reader = PdfReader(io.BytesIO(base64.b64decode(data_b64)))
    return "\n".join((pg.extract_text() or "") for pg in reader.pages)


_NUM = r"(\d+(?:\.\d+)?)"
def parse_text(text: str) -> dict:
    found = {}
    for line in text.splitlines():
        low = line.strip().lower()
        if not low: continue
        for key, p in P.items():
            if key in found: continue
            if key == "hb" and re.search(r"a1c|glyc", low): continue
            if key == "testosterone" and "free" in low: continue
            m = re.search(rf"(?:{p['aliases']})[^0-9\n]{{0,40}}(?P<num>\d+(?:\.\d+)?)", low)
            if not m: continue
            entry = {"value": float(m.group("num"))}
            rng = re.search(rf"{_NUM}\s*(?:-|–|to)\s*{_NUM}", low[m.end():])
            if rng:
                a, b = float(rng.group(1)), float(rng.group(2))
                if a < b: entry["lab_low"], entry["lab_high"] = a, b
            found[key] = entry
    return found

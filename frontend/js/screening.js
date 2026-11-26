"use strict";
/* PCOS risk screening (Tier 1 / Tier 2 machine learning model). Works with or without an account. */
const SCR = {
  en: { title: "PCOS risk screening", lede: "Answer a few questions to see how likely PCOS is. No lab tests needed. This is a screening aid, not a diagnosis.",
    basics: "About you", symptoms: "Symptoms", lifestyle: "Lifestyle", labs: "Your reports", age: "Age (years)", bmi: "BMI", height: "Height (cm)", weight: "Weight (kg)", calc: "Fill BMI",
    cycle: "Your periods", regular: "Regular", irregular: "Irregular", yes: "Yes", no: "No", haslabs: "I have ultrasound or hormone reports", check: "Check my risk", download: "Download report (PDF)",
    empty: "Fill in the form, then choose \u201CCheck my risk\u201D.", why: "What influenced this result", raises: "raises risk", lowers: "lowers risk",
    bands: { low: "Lower likelihood", moderate: "Moderate likelihood", high: "Higher likelihood" }, saved: "Saved to My Journey.", disclaimer: "This is a screening aid, not a medical diagnosis. Only a doctor can confirm PCOS.",
    demo: "Demo model: trained on synthetic data. Results are not meaningful.",
    advice: { low: ["Your answers point to a lower likelihood. Keep up regular exercise and a balanced diet.", "If your periods are irregular or symptoms persist, see a doctor anyway. A screening score does not rule PCOS out."],
      moderate: ["Consider booking a visit with a gynaecologist or physician to discuss your symptoms.", "A pelvic ultrasound and hormone blood tests help confirm or rule out PCOS.", "Track your period dates for a few months and bring the record to your appointment."],
      high: ["Please consult a gynaecologist soon. Your answers match a pattern seen in many women with PCOS.", "Ask about a pelvic ultrasound and hormone tests to confirm. Early diagnosis helps prevent complications.", "Healthy eating, regular activity and good sleep help with symptoms, and a doctor can guide you further."] },
    f: { weight_gain: "Recent weight gain?", hair_growth: "Excess facial or body hair?", skin_darkening: "Skin darkening?", hair_loss: "Hair loss?", pimples: "Acne or pimples?", fast_food: "Frequent fast food?", regular_exercise: "Regular exercise?", follicle_l: "Follicle count, left ovary", follicle_r: "Follicle count, right ovary", amh: "AMH (ng/mL)", fsh_lh: "FSH/LH ratio", age: "Age", bmi: "BMI", cycle_irregular: "Irregular periods" } },
  hi: { title: "PCOS जोखिम जाँच", lede: "कुछ सवालों के जवाब दें और जानें कि PCOS की संभावना कितनी है। किसी लैब टेस्ट की ज़रूरत नहीं। यह केवल जाँच में सहायता है, निदान नहीं।",
    basics: "आपके बारे में", symptoms: "लक्षण", lifestyle: "जीवनशैली", labs: "आपकी रिपोर्ट", age: "उम्र (वर्ष)", bmi: "BMI", height: "कद (सेमी)", weight: "वज़न (किग्रा)", calc: "BMI भरें",
    cycle: "माहवारी", regular: "नियमित", irregular: "अनियमित", yes: "हाँ", no: "नहीं", haslabs: "मेरे पास अल्ट्रासाउंड या हार्मोन रिपोर्ट है", check: "मेरा जोखिम जाँचें", download: "रिपोर्ट डाउनलोड करें (PDF)",
    empty: "फ़ॉर्म भरें, फिर \u201Cमेरा जोखिम जाँचें\u201D दबाएँ।", why: "इस नतीजे को किसने प्रभावित किया", raises: "जोखिम बढ़ाता है", lowers: "जोखिम घटाता है",
    bands: { low: "कम संभावना", moderate: "मध्यम संभावना", high: "अधिक संभावना" }, saved: "मेरा सफ़र में सहेज लिया।", disclaimer: "यह केवल जाँच में सहायता है, चिकित्सकीय निदान नहीं। PCOS की पुष्टि केवल डॉक्टर कर सकते हैं।",
    demo: "डेमो मॉडल: नकली डेटा पर प्रशिक्षित। परिणाम सार्थक नहीं हैं।",
    advice: { low: ["आपके जवाब कम संभावना दर्शाते हैं। नियमित व्यायाम और संतुलित आहार जारी रखें।", "अगर माहवारी अनियमित है या लक्षण बने रहते हैं, तो फिर भी डॉक्टर को दिखाएँ। यह स्कोर PCOS को पूरी तरह खारिज नहीं करता।"],
      moderate: ["अपने लक्षणों के बारे में स्त्री रोग विशेषज्ञ या डॉक्टर से मिलने पर विचार करें।", "पेल्विक अल्ट्रासाउंड और हार्मोन ब्लड टेस्ट से PCOS की पुष्टि या इनकार किया जा सकता है।", "कुछ महीनों तक माहवारी की तारीखें लिखें और डॉक्टर के पास साथ ले जाएँ।"],
      high: ["कृपया जल्द स्त्री रोग विशेषज्ञ से मिलें। आपके जवाब PCOS वाली कई महिलाओं में दिखने वाले पैटर्न से मेल खाते हैं।", "पुष्टि के लिए पेल्विक अल्ट्रासाउंड और हार्मोन जाँच के बारे में पूछें। जल्दी निदान से जटिलताओं से बचाव होता है।", "संतुलित आहार, नियमित गतिविधि और अच्छी नींद लक्षणों में मदद करती है। आगे का मार्गदर्शन डॉक्टर देंगे।"] },
    f: { weight_gain: "हाल में वज़न बढ़ा?", hair_growth: "चेहरे या शरीर पर ज़्यादा बाल?", skin_darkening: "त्वचा का काला पड़ना?", hair_loss: "बाल झड़ना?", pimples: "मुँहासे?", fast_food: "अक्सर फास्ट फूड?", regular_exercise: "नियमित व्यायाम?", follicle_l: "फॉलिकल संख्या, बायाँ अंडाशय", follicle_r: "फॉलिकल संख्या, दायाँ अंडाशय", amh: "AMH (ng/mL)", fsh_lh: "FSH/LH अनुपात", age: "उम्र", bmi: "BMI", cycle_irregular: "अनियमित माहवारी" } },
};
const BC = { low: "var(--low)", moderate: "var(--mid)", high: "var(--high)" };

function dialSvg(r) {
  const cx = 110, cy = 110, R = 88, pt = (p, rr = R) => { const a = Math.PI * (1 - p); return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)]; };
  const arc = (a, b, c) => { const [x0, y0] = pt(a), [x1, y1] = pt(b); return `<path d="M${x0} ${y0} A${R} ${R} 0 0 1 ${x1} ${y1}" fill="none" stroke="${c}" stroke-width="16" opacity=".92"/>`; };
  let s = arc(0, .4, "var(--low)") + arc(.4, .7, "var(--mid)") + arc(.7, 1, "var(--high)");
  if (r) { const [x, y] = pt(r.risk), [x2, y2] = pt(r.risk, R - 30); s += `<line x1="${x2}" y1="${y2}" x2="${x}" y2="${y}" stroke="var(--ink)" stroke-width="3"/><circle cx="${x}" cy="${y}" r="9" fill="var(--surface)" stroke="var(--ink)" stroke-width="3"/><text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="40" font-weight="800" fill="${BC[r.band]}" font-family="var(--head)">${Math.round(r.risk_percent)}%</text>`; }
  else s += `<text x="${cx}" y="${cy - 12}" text-anchor="middle" font-size="40" font-weight="800" fill="var(--line)">--</text>`;
  return `<svg viewBox="0 0 220 128" class="dial" role="img" aria-label="Risk dial">${s}</svg>`;
}

async function pageScreening(el) {
  const T = () => SCR[S.lang], YN = ["weight_gain", "hair_growth", "skin_darkening", "hair_loss", "pimples", "fast_food", "regular_exercise"];
  const LABS = [["follicle_l", 0, 40, 1, 6], ["follicle_r", 0, 40, 1, 6], ["amh", 0, 30, .1, 3], ["fsh_lh", 0, 20, .1, 1]];
  let last = null, meta = null;
  try { meta = await (await fetch("/api/meta")).json(); } catch (e) { /* ignore */ }
  const yn = (k) => `<div class="qrow"><span id="q-${k}">${T().f[k]}</span><span class="seg" role="radiogroup" aria-labelledby="q-${k}"><label><input type="radio" name="${k}" value="0" checked><span>${T().no}</span></label><label><input type="radio" name="${k}" value="1"><span>${T().yes}</span></label></span></div>`;
  const num = (k, lbl, min, max, step, v) => `<div class="qrow"><label for="sc-${k}">${lbl}</label><input style="width:110px;text-align:right" type="number" id="sc-${k}" name="${k}" min="${min}" max="${max}" step="${step}" value="${v}" inputmode="decimal"></div>`;
  const state = () => { const o = {}; $$("#scform input", el).forEach((i) => { if (i.type === "radio" ? i.checked : i.type === "number") o[i.name || i.id.replace("sc-", "")] = i.value; }); return o; };
  const payload = () => { const s = state(), tier = $("#sc-labs", el).checked ? 2 : 1; const p = { tier, age: +s.age, bmi: +s.bmi, cycle_irregular: +s.cycle_irregular }; YN.forEach((k) => (p[k] = +s[k])); if (tier === 2) { p.follicle_l = +s.follicle_l; p.follicle_r = +s.follicle_r; p.amh = +s.amh; p.fsh_lh = +s.fsh_lh; } return p; };

  function draw() {
    const prev = $("#scform") ? state() : {}, t = T(), labsOn = $("#sc-labs") ? $("#sc-labs").checked : false;
    el.innerHTML = `<div class="pagehead"><div><h1>${t.title}</h1><p>${t.lede}</p></div></div>
    ${meta && meta.demo_model ? `<p class="notice note-demo" style="margin-bottom:18px">${t.demo}</p>` : ""}
    <div class="grid g2" style="align-items:start"><form id="scform" class="stack" novalidate>
      <div class="card"><h2>${t.basics}</h2>
        ${num("age", t.age, 12, 60, 1, prev.age ?? 25)}${num("bmi", t.bmi, 12, 55, 0.1, prev.bmi ?? 22)}
        <div class="row small muted" style="padding:8px 0">${t.height}<input id="sc-h" type="number" style="width:84px" aria-label="${t.height}">${t.weight}<input id="sc-w" type="number" style="width:84px" aria-label="${t.weight}"><button type="button" class="btn ghost sm" id="sc-calc">${t.calc}</button></div>
        <div class="qrow"><span id="q-cyc">${t.cycle}</span><span class="seg" role="radiogroup" aria-labelledby="q-cyc"><label><input type="radio" name="cycle_irregular" value="0" checked><span>${t.regular}</span></label><label><input type="radio" name="cycle_irregular" value="1"><span>${t.irregular}</span></label></span></div></div>
      <div class="card"><h2>${t.symptoms}</h2>${YN.slice(0, 5).map(yn).join("")}</div>
      <div class="card"><h2>${t.lifestyle}</h2>${YN.slice(5).map(yn).join("")}</div>
      <label class="row" style="cursor:pointer"><input type="checkbox" id="sc-labs" ${labsOn ? "checked" : ""}> <b>${t.haslabs}</b></label>
      <div class="card ${labsOn ? "" : "hide"}" id="sc-labbox"><h2>${t.labs}</h2>${LABS.map(([k, a, b, s, v]) => num(k, t.f[k], a, b, s, prev[k] ?? v)).join("")}</div>
      <button class="btn" style="width:100%;padding:15px" type="submit">${t.check}</button></form>
    <aside class="card" style="position:sticky;top:16px" aria-live="polite"><div id="scdial">${dialSvg(null)}</div><p id="scband" class="center" style="font-family:var(--head);font-size:1.3rem;font-weight:800;margin:4px 0"></p>
      <p id="scempty" class="muted center">${t.empty}</p><div id="scdetail" class="hide"><ul id="scadv" style="padding-left:18px"></ul><h3 style="margin:18px 0 8px">${t.why}</h3><ul class="factors" id="scfac"></ul>
      <button type="button" class="btn ghost" id="scpdf" style="width:100%;margin-top:14px">${t.download}</button></div><p id="scerr" class="hide" style="color:var(--high);text-align:center"></p></aside></div>
    <p class="small muted" style="margin-top:14px">${t.disclaimer}</p>`;
    Object.entries(prev).forEach(([k, v]) => { const r = $(`input[type=radio][name="${k}"][value="${v}"]`, el); if (r) r.checked = true; });
    $("#sc-labs").onchange = (e) => $("#sc-labbox").classList.toggle("hide", !e.target.checked);
    $("#sc-calc").onclick = () => { const h = +$("#sc-h").value, w = +$("#sc-w").value; if (h > 0 && w > 0) $("#sc-bmi").value = (w / (h / 100) ** 2).toFixed(1); };
    $("#scform").onsubmit = async (e) => { e.preventDefault(); $("#scerr").classList.add("hide"); try { last = await api(S.token ? "/screenings" : "/predict", { method: "POST", body: payload() }); show(); if (S.token) toast(T().saved); } catch (err) { $("#scerr").textContent = err.message; $("#scerr").classList.remove("hide"); } };
    $("#scpdf").onclick = async () => { try { const res = await api("/report", { method: "POST", body: payload(), raw: true }); const u = URL.createObjectURL(await res.blob()); Object.assign(document.createElement("a"), { href: u, download: "pcos_screening_report.pdf" }).click(); URL.revokeObjectURL(u); } catch (err) { toast(err.message); } };
    if (last) show();
  }
  function show() {
    const r = last, t = T(); $("#scdial").innerHTML = dialSvg(r); $("#scband").textContent = t.bands[r.band]; $("#scband").style.color = BC[r.band];
    $("#scempty").classList.add("hide"); $("#scdetail").classList.remove("hide"); $("#scadv").innerHTML = t.advice[r.band].map((a) => `<li>${a}</li>`).join("");
    const max = Math.max(...r.factors.map((f) => Math.abs(f.contribution)), 0.01);
    $("#scfac").innerHTML = r.factors.map((f) => { const up = f.direction === "raises"; return `<li><span>${esc(t.f[f.feature] || f.label)}</span><span class="eff">${up ? t.raises : t.lowers}</span><span class="fbar"><i style="width:${(Math.abs(f.contribution) / max) * 100}%;background:${up ? "var(--high)" : "var(--low)"}"></i></span></li>`; }).join("");
  }
  draw();
  el.dataset.redraw = "1"; el._redraw = draw;
}

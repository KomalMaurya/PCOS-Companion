"use strict";
/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => iso(new Date());
const parseISO = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); };
const fmtDate = (s, o = { day: "numeric", month: "short" }) => parseISO(s.slice(0, 10)).toLocaleDateString("en-IN", o);
const MOODS = ["😣", "😕", "😐", "🙂", "😄"];

/* ---------- state & API ---------- */
const S = { token: localStorage.getItem("pcos_token"), user: null, lang: localStorage.getItem("pcos_lang") || "en" };

async function api(path, { method = "GET", body, raw = false } = {}) {
  const res = await fetch("/api" + path, {
    method, headers: { "Content-Type": "application/json", ...(S.token ? { Authorization: "Bearer " + S.token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 401 && S.token && !path.startsWith("/auth")) { logout(); throw new Error("Session expired. Please log in again."); }
  if (!res.ok) {
    let msg = "Something went wrong.";
    try { const j = await res.json(); msg = typeof j.detail === "string" ? j.detail : (j.detail || []).map((d) => `${(d.loc || []).slice(-1)[0]}: ${d.msg}`).join("; ") || msg; } catch (e) { /* ignore */ }
    throw new Error(msg);
  }
  return raw ? res : res.json();
}

function setSession(token, user) { S.token = token; S.user = user; localStorage.setItem("pcos_token", token); if (user.lang) setLang(user.lang, false); }
function logout() { S.token = null; S.user = null; localStorage.removeItem("pcos_token"); location.hash = "#/login"; window.renderApp && window.renderApp(); }
function setLang(l, save = true) { S.lang = l; localStorage.setItem("pcos_lang", l); document.documentElement.lang = l; if (save && S.token) api("/me", { method: "PATCH", body: { lang: l } }).catch(() => {}); }

function toast(msg, ms = 2600) { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove("show"), ms); }
function openModal(html) { const m = $("#modal"); m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><button class="x" data-close aria-label="Close">×</button>${html}</div>`; m.hidden = false; m.onclick = (e) => { if (e.target === m || e.target.dataset.close !== undefined) closeModal(); }; }
function closeModal() { $("#modal").hidden = true; $("#modal").innerHTML = ""; }
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });

/* ---------- i18n (English / Hindi). Anything missing falls back to English. ---------- */
const TXT = {
  en: { home: "Home", checkin: "Check-in", cycle: "Cycle", insights: "Insights", journal: "Journal", reports: "Reports", plan: "Plan", learn: "Learn", care: "Care", journey: "My Journey", screening: "Screening", profile: "Profile",
    login: "Log in", register: "Create account", logout: "Log out", hello: "Namaste", logToday: "Check in for today", loggedToday: "Today is logged", streak: "day streak", save: "Save", cancel: "Cancel",
    nextPeriod: "Next period (estimate)", todayIs: "Today", tip: "Tip of the day", upcoming: "Coming up", thisWeek: "This week", latestRisk: "Latest risk screening", badges: "Your badges",
    mood: "Mood", energy: "Energy", stress: "Stress", sleep: "Sleep (hours)", water: "Water (glasses)", exercise: "Exercise (minutes)", symptoms: "Symptoms today", note: "Journal note",
    more: "More", guest: "Guest mode: log in to save your progress." },
  hi: { home: "होम", checkin: "चेक-इन", cycle: "चक्र", insights: "इनसाइट्स", journal: "डायरी", reports: "रिपोर्ट", plan: "योजना", learn: "सीखें", care: "देखभाल", journey: "मेरा सफ़र", screening: "जाँच", profile: "प्रोफ़ाइल",
    login: "लॉग इन", register: "खाता बनाएँ", logout: "लॉग आउट", hello: "नमस्ते", logToday: "आज का चेक-इन करें", loggedToday: "आज का चेक-इन हो गया", streak: "दिन लगातार", save: "सहेजें", cancel: "रद्द करें",
    nextPeriod: "अगली माहवारी (अनुमान)", todayIs: "आज", tip: "आज की सलाह", upcoming: "आने वाले", thisWeek: "यह सप्ताह", latestRisk: "ताज़ा जोखिम जाँच", badges: "आपके बैज",
    mood: "मूड", energy: "ऊर्जा", stress: "तनाव", sleep: "नींद (घंटे)", water: "पानी (गिलास)", exercise: "व्यायाम (मिनट)", symptoms: "आज के लक्षण", note: "डायरी नोट",
    more: "और", guest: "गेस्ट मोड: प्रगति सहेजने के लिए लॉग इन करें।" },
};
const t = (k) => (TXT[S.lang] && TXT[S.lang][k]) || TXT.en[k] || k;

/* ---------- SVG charts (no external library, works offline) ---------- */
const SYM = { acne: "Acne", hair_fall: "Hair fall", excess_hair: "Excess hair", bloating: "Bloating", fatigue: "Fatigue", cramps: "Cramps", mood_swings: "Mood swings", cravings: "Sugar cravings", headache: "Headache", skin_darkening: "Skin darkening", pelvic_pain: "Pelvic pain", anxiety: "Anxiety" };

function lineChart(series, { h = 210, yMin = 0, yMax = 5, ticks = [1, 2, 3, 4, 5], band = null } = {}) {
  const W = 640, L = 34, R = 10, T = 10, B = 26;
  const xs = series.flatMap((s) => s.points.map((p) => parseISO(p.x).getTime()));
  if (!xs.length) return `<p class="muted">No data yet.</p>`;
  const x0 = Math.min(...xs), x1 = Math.max(...xs, x0 + 86400000);
  const X = (d) => L + ((parseISO(d).getTime() - x0) / (x1 - x0)) * (W - L - R);
  const Y = (v) => T + (1 - (v - yMin) / (yMax - yMin)) * (h - T - B);
  let g = "";
  if (band) g += `<rect x="${L}" y="${Y(band[1])}" width="${W - L - R}" height="${Y(band[0]) - Y(band[1])}" fill="var(--teal)" opacity=".10"/>`;
  ticks.forEach((v) => { g += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`; });
  for (let i = 0; i < 5; i++) { const ts = x0 + ((x1 - x0) * i) / 4, d = new Date(ts); g += `<text x="${L + ((W - L - R) * i) / 4}" y="${h - 6}" text-anchor="${i === 0 ? "start" : i === 4 ? "end" : "middle"}" font-size="11" fill="var(--muted)">${d.toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</text>`; }
  series.forEach((s) => {
    let d = "", pen = false, last = null;
    s.points.forEach((p) => { if (p.y == null) { pen = false; return; } d += `${pen ? "L" : "M"}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)} `; pen = true; last = p; });
    g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
    if (last) g += `<circle cx="${X(last.x)}" cy="${Y(last.y)}" r="4" fill="${s.color}"/>`;
  });
  return `<svg viewBox="0 0 ${W} ${h}" class="chart" role="img">${g}</svg>`;
}

function hbars(items) { // [{label, value, text}]
  return `<div class="hbars">${items.map((i) => `<div class="hb"><span>${esc(i.label)}</span><div class="track"><i style="width:${Math.max(2, i.value)}%"></i></div><b>${esc(i.text)}</b></div>`).join("")}</div>`;
}

function ring(pct, color, size = 84, label = "", sub = "") {
  const r = size / 2 - 8, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return `<div class="rg" style="width:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--line)" stroke-width="8"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/><text x="50%" y="52%" text-anchor="middle" dominant-baseline="middle" font-size="${size / 4.2}" font-weight="700" fill="var(--ink)">${esc(label)}</text></svg><small>${esc(sub)}</small></div>`;
}

const polar = (cx, cy, r, deg) => { const a = ((deg - 90) * Math.PI) / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const arcPath = (cx, cy, r, a0, a1) => { const [x0, y0] = polar(cx, cy, r, a0), [x1, y1] = polar(cx, cy, r, a1); return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

function cycleRing(c) {
  const S_ = 300, cx = 150, cy = 150, r = 118;
  if (!c || !c.has_data || !c.phases) {
    return `<svg viewBox="0 0 300 300" class="cring"><circle cx="150" cy="150" r="${r}" fill="none" stroke="var(--line)" stroke-width="22" stroke-dasharray="4 8"/><text x="150" y="146" text-anchor="middle" font-size="22" font-weight="800" fill="var(--ink)" font-family="var(--head)">No cycle yet</text><text x="150" y="172" text-anchor="middle" font-size="13" fill="var(--muted)">${c && c.has_data ? "Log one more period" : "Log your last period"}</text></svg>`;
  }
  const len = c.phases.length, [m0, m1] = c.phases.menstrual, [o0, o1] = c.phases.ovulation, A = (d) => ((d - 1) / len) * 360, gap = 1.6;
  const seg = (a, b, col) => `<path d="${arcPath(cx, cy, r, A(a) + gap, A(b + 1) - gap)}" fill="none" stroke="${col}" stroke-width="22" stroke-linecap="round"/>`;
  const day = c.day_of_cycle, late = day > len, mk = polar(cx, cy, r, Math.min(A(Math.min(day, len)) + 360 / len / 2, 359));
  return `<svg viewBox="0 0 300 300" class="cring" role="img" aria-label="Cycle day ${day}">
    ${seg(m0, m1, "var(--rose)")}${o0 > m1 + 1 ? seg(m1 + 1, o0 - 1, "var(--teal)") : ""}${seg(o0, o1, "var(--amber)")}${seg(o1 + 1, len, "var(--lilac)")}
    <circle cx="${mk[0]}" cy="${mk[1]}" r="13" fill="var(--surface)" stroke="var(--ink)" stroke-width="3.5"/>
    <text x="150" y="124" text-anchor="middle" font-size="15" fill="var(--muted)">${late ? "Day " + day + " (late)" : "Day"}</text>
    <text x="150" y="${late ? 190 : 186}" text-anchor="middle" font-size="${late ? 0 : 62}" font-weight="800" fill="var(--ink)" font-family="var(--head)">${late ? "" : day}</text>
    <text x="150" y="214" text-anchor="middle" font-size="13" fill="var(--muted)">of about ${len}</text></svg>`;
}

function heatmap(series, days) {
  const map = Object.fromEntries(series.map((s) => [s.day, s.symptoms]));
  const end = todayISO(); let start = addDays(end, -(days - 1)); const sd = parseISO(start); sd.setDate(sd.getDate() - ((sd.getDay() + 6) % 7)); start = iso(sd);
  const cols = []; let d = start;
  while (d <= end) { const col = []; for (let i = 0; i < 7; i++) { col.push(d <= end ? d : null); d = addDays(d, 1); } cols.push(col); }
  const lvl = (n) => (n === undefined ? "e" : n === 0 ? "0" : n <= 2 ? "1" : n <= 4 ? "2" : "3");
  return `<div class="heat">${cols.map((c) => `<div>${c.map((day) => day ? `<i class="h${lvl(map[day])}" title="${fmtDate(day)}: ${map[day] === undefined ? "not logged" : map[day] + " symptom(s)"}"></i>` : `<i class="hn"></i>`).join("")}</div>`).join("")}</div>
  <div class="legend"><span><i class="h0"></i>none</span><span><i class="h1"></i>1-2</span><span><i class="h2"></i>3-4</span><span><i class="h3"></i>5+</span><span><i class="he"></i>not logged</span></div>`;
}

function stepper(id, val, { min = 0, max = 99, step = 1, unit = "" } = {}) {
  return `<div class="stepper" data-step="${id}" data-min="${min}" data-max="${max}" data-stepv="${step}"><button type="button" data-d="-1" aria-label="less">−</button><output id="${id}">${val ?? ""}</output><button type="button" data-d="1" aria-label="more">+</button><small>${unit}</small></div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest(".stepper button"); if (!b) return;
  const st = b.closest(".stepper"), o = $("output", st), step = parseFloat(st.dataset.stepv), min = parseFloat(st.dataset.min), max = parseFloat(st.dataset.max);
  let v = o.textContent === "" ? (b.dataset.d === "1" ? min : min) : parseFloat(o.textContent);
  v = Math.max(min, Math.min(max, +(v + step * parseInt(b.dataset.d, 10)).toFixed(1))); o.textContent = v; st.dispatchEvent(new Event("change", { bubbles: true }));
});
const stepVal = (id) => { const t_ = $("#" + id).textContent; return t_ === "" ? null : parseFloat(t_); };

function supportCard(s) { return `<div class="support"><b>You are not alone</b><p>${esc(s.message)}</p></div>`; }
const bandChip = (b) => `<span class="chip band-${b}">${{ low: "Lower likelihood", moderate: "Moderate likelihood", high: "Higher likelihood" }[b] || b}</span>`;

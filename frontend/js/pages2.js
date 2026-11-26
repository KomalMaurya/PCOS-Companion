"use strict";
const heading = (title, sub, extra = "") => `<div class="pagehead"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}</div>${extra}</div>`;
const tabsHtml = (items, cur) => `<div class="tabs" role="tablist">${items.map(([k, l]) => `<button role="tab" data-tab="${k}" aria-selected="${k === cur}">${l}</button>`).join("")}</div>`;
async function dl(path, name) { const res = await api(path, { raw: true }); const u = URL.createObjectURL(await res.blob()); Object.assign(document.createElement("a"), { href: u, download: name }).click(); URL.revokeObjectURL(u); }

/* ---------- Reports (lab explainer) ---------- */
async function pageReports(el) {
  const params = await api("/labs/parameters");
  async function list() {
    const [rs, tr] = await Promise.all([api("/labs"), api("/labs/trends")]);
    el.innerHTML = heading(t("reports"), "Turn a blood report into plain language, track changes over time and prepare questions for your doctor.", `<button class="btn" id="newr">Explain a new report</button>`) +
      `<div class="grid g2" style="align-items:start"><div class="card"><h2>Your reports</h2>${rs.length ? `<div class="list">${rs.map((r) => `<div class="row between"><div><b>${fmtDate(r.report_date, { day: "numeric", month: "short", year: "numeric" })}</b><div class="small muted">${esc(r.lab_name || "Lab report")}, ${r.count} values</div></div><div class="row">${r.flagged ? `<span class="chip s-low">${r.flagged} to discuss</span>` : `<span class="chip s-normal">all in range</span>`}<button class="btn ghost sm" data-open="${r.id}">Open</button></div></div>`).join("")}</div>` : `<p class="empty">No reports yet. Add your first one.</p>`}</div>
      <div class="card"><h2>Trends across reports</h2>${Object.keys(tr).length ? Object.values(tr).map((p) => `<h3 style="margin-top:8px">${esc(p.label)} <span class="muted small">${esc(p.unit)}</span></h3>${lineChart([{ color: "var(--plum)", points: p.points.map((x) => ({ x: x.date, y: x.value })) }], { h: 120, yMin: Math.min(...p.points.map((x) => x.value)) * 0.8, yMax: Math.max(...p.points.map((x) => x.value)) * 1.2, ticks: [] })}`).join("") : `<p class="muted">Add two or more reports to see how your values change.</p>`}</div></div>`;
    $("#newr").onclick = form; $$("[data-open]", el).forEach((b) => b.onclick = async () => result(await api("/labs/" + b.dataset.open)));
  }
  function form() {
    el.innerHTML = heading("Explain a new report", "Upload a text-based PDF to fill values automatically, or type them in. Leave blank anything not on your report.") +
      `<div class="card stack"><div class="grid g3" style="gap:12px"><div class="field"><label for="lr-d">Report date</label><input type="date" id="lr-d" value="${todayISO()}" max="${todayISO()}"></div><div class="field"><label for="lr-n">Lab name (optional)</label><input type="text" id="lr-n" maxlength="80"></div>
      <div class="field"><label for="lr-f">PDF report (optional)</label><input type="file" id="lr-f" accept="application/pdf"></div></div><p class="notice">PDF reading works for text-based reports, not photos or scans. Always check the values and units below match your report before saving. If your report prints its own range, enter it: your lab's range is used first.</p>
      <div style="overflow:auto"><table class="tbl"><thead><tr><th>Test</th><th>Your value</th><th>Lab low</th><th>Lab high</th></tr></thead><tbody>${params.map((p) => `<tr><td><b>${esc(p.label)}</b><div class="small muted">${esc(p.unit)}</div></td><td><input type="number" step="any" min="0" data-k="${p.key}" data-f="value" style="width:110px"></td><td><input type="number" step="any" data-k="${p.key}" data-f="lab_low" style="width:90px" placeholder="${p.low ?? ""}"></td><td><input type="number" step="any" data-k="${p.key}" data-f="lab_high" style="width:90px" placeholder="${p.high ?? ""}"></td></tr>`).join("")}</tbody></table></div>
      <div class="row"><button class="btn" id="lr-go">Explain my report</button><button class="btn ghost" id="lr-back">Cancel</button></div></div>`;
    $("#lr-back").onclick = list;
    $("#lr-f").onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return; toast("Reading PDF...");
      const b64 = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result.split(",")[1]); r.readAsDataURL(f); });
      try { const r = await api("/labs/parse", { method: "POST", body: { data: b64 } }); let n = 0; Object.entries(r.values).forEach(([k, v]) => { ["value", "lab_low", "lab_high"].forEach((fld) => { const i = $(`[data-k="${k}"][data-f="${fld}"]`); if (i && v[fld] != null) { i.value = v[fld]; n++; } }); }); toast(n ? "Values filled in. Please check them." : "No known values found. Please type them in."); } catch (err) { toast(err.message, 5000); }
    };
    $("#lr-go").onclick = async () => {
      const values = {}; $$("[data-f=value]", el).forEach((i) => { if (i.value !== "") { const k = i.dataset.k, v = { value: +i.value }; const lo = $(`[data-k="${k}"][data-f=lab_low]`).value, hi = $(`[data-k="${k}"][data-f=lab_high]`).value; if (lo !== "") v.lab_low = +lo; if (hi !== "") v.lab_high = +hi; values[k] = v; } });
      try { result(await api("/labs", { method: "POST", body: { report_date: $("#lr-d").value, lab_name: $("#lr-n").value, values } })); } catch (err) { toast(err.message); }
    };
  }
  function result(r) {
    const bar = (i) => { const a = i.range_low ?? 0, b = i.range_high ?? Math.max(i.value * 1.4, a * 1.5 + 1), sp = b - a || 1, dmin = Math.min(a, i.value) - sp * .4, dmax = Math.max(b, i.value) + sp * .4, pos = (v) => ((v - dmin) / (dmax - dmin)) * 100; return `<div class="rangebar"><div class="ok" style="left:${i.range_low == null ? 0 : pos(a)}%;width:${(i.range_high == null ? 100 : pos(b)) - (i.range_low == null ? 0 : pos(a))}%"></div><div class="pin" style="left:${pos(i.value)}%"></div></div>`; };
    el.innerHTML = heading("Your report explained", `${fmtDate(r.report_date, { day: "numeric", month: "long", year: "numeric" })}${r.lab_name ? ", " + esc(r.lab_name) : ""}${r.compared_with ? ". Compared with " + fmtDate(r.compared_with) : ""}`, `<button class="btn ghost" id="rb">All reports</button>`) +
      `<p class="notice" style="margin-bottom:16px">${esc(r.disclaimer)}</p>${r.flagged.length ? `<div class="card tint" style="margin-bottom:16px"><h3>Worth discussing with your doctor</h3><ul style="margin:6px 0 0;padding-left:18px">${r.flagged.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>` : `<div class="card tint" style="margin-bottom:16px"><b>All the values you entered are within the ranges used.</b></div>`}
      <div class="grid g2" style="align-items:start">${r.items.map((i) => `<div class="card"><div class="row between"><h3>${esc(i.label)}</h3><span class="chip s-${i.status}">${i.status}</span></div><div class="stat" style="font-size:1.7rem">${i.value} <small style="display:inline">${esc(i.unit)}</small></div>${bar(i)}<div class="small muted">Range used: ${i.range_low ?? "-"} to ${i.range_high ?? "-"} (${i.range_source})</div>
        ${i.change ? `<p class="small" style="margin:8px 0 0"><b>${i.change.direction === "same" ? "No change" : i.change.direction === "up" ? "Up " + Math.abs(i.change.difference) : "Down " + Math.abs(i.change.difference)}</b> since your previous report (${i.change.previous}).</p>` : ""}
        <p style="margin:10px 0 4px"><b>What it is:</b> ${esc(i.what)}</p><p style="margin:4px 0"><b>Your result:</b> ${esc(i.meaning)}</p>${i.pcos ? `<p class="small muted" style="margin:4px 0 0">${esc(i.pcos)}</p>` : ""}</div>`).join("")}
      ${r.extras.map((x) => `<div class="card tint"><div class="row between"><h3>${esc(x.label)}</h3><span class="chip s-${x.status}">${x.value}</span></div><p class="small" style="margin:8px 0 0">${esc(x.meaning)}</p></div>`).join("")}</div>
      <div class="card" style="margin-top:18px"><h2>Questions for your doctor</h2><ol style="padding-left:20px">${r.questions.map((q) => `<li style="margin-bottom:6px">${esc(q)}</li>`).join("")}</ol><button class="btn" id="addq">Add these to my doctor questions</button></div>`;
    $("#rb").onclick = list;
    $("#addq").onclick = async () => { for (const q of r.questions) await api("/questions", { method: "POST", body: { text: q.slice(0, 300) } }); toast("Added to Care > Questions."); };
  }
  await list();
}

/* ---------- Plan ---------- */
async function pagePlan(el) {
  let tab = S.params.tab || "meals", seed = 1;
  const prefs = { diet: "veg", budget: 2, level: "beginner", ...(S.user.prefs || {}) };
  const save = (p) => api("/me", { method: "PATCH", body: { prefs: p } }).then((u) => { S.user = u; }).catch(() => {});
  async function draw() {
    let body = "";
    if (tab === "meals") {
      const p = await api(`/plan/meals?diet=${prefs.diet}&budget=${prefs.budget}&seed=${seed}`);
      body = `<div class="row" style="margin-bottom:16px"><div class="field"><label for="pl-d">Food preference</label><select id="pl-d"><option value="veg">Vegetarian</option><option value="egg">Vegetarian + eggs</option><option value="nonveg">Non-vegetarian</option></select></div>
        <div class="field"><label for="pl-b">Budget</label><select id="pl-b"><option value="1">Budget-friendly</option><option value="2">Moderate</option><option value="3">Flexible</option></select></div><button class="btn ghost" id="pl-s" style="align-self:end">Shuffle week</button></div>
        <div class="grid g3">${p.days.map((d) => `<div class="card"><h3>${d.day}</h3>${["breakfast", "lunch", "snack", "dinner"].map((s) => `<div class="meal" style="margin-top:8px"><b>${s[0].toUpperCase() + s.slice(1)}</b><p>${esc(d[s].name)}</p><span class="small muted">${esc(d[s].note)}</span></div>`).join("")}</div>`).join("")}</div>
        <div class="card tint" style="margin-top:18px"><h3>Simple principles</h3><ul style="margin:6px 0 0;padding-left:18px">${p.principles.map((x) => `<li style="margin-bottom:6px">${esc(x)}</li>`).join("")}</ul></div>`;
    } else if (tab === "move") {
      const p = await api("/plan/exercise?level=" + prefs.level);
      body = `<div class="field" style="max-width:240px;margin-bottom:16px"><label for="pl-l">Level</label><select id="pl-l"><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option></select></div>
        <div class="grid g4 keep2">${p.days.map((d) => `<div class="card"><h3>${d.day.slice(0, 3)}</h3><p style="margin:6px 0">${esc(d.activity)}</p>${d.minutes ? `<span class="chip">${d.minutes} min</span>` : `<span class="chip">rest</span>`}</div>`).join("")}</div>
        <div class="grid g2" style="margin-top:18px"><div class="card"><h2>Gentle yoga and breathing</h2><div class="list">${p.yoga.map((y) => `<div><b>${esc(y.name)}</b><div class="small muted">${esc(y.benefit)}</div></div>`).join("")}</div></div><div class="card tint"><h2>Good to know</h2><ul style="padding-left:18px">${p.tips.map((x) => `<li style="margin-bottom:8px">${esc(x)}</li>`).join("")}</ul></div></div>`;
    } else {
      const pr = await api("/plan/progress"), g = pr.goals, R = (k, label, unit, col) => `<div class="card center">${ring(Math.min(100, pr[k].met_percent), col, 110, pr[k].met_percent + "%", "days goal met")}<h3 style="margin-top:10px">${label}</h3><p class="muted small" style="margin:4px 0">Average ${pr[k].avg ?? "-"} ${unit} (goal ${pr[k].target})</p></div>`;
      body = `<div class="grid g3">${R("water", "Water", "glasses", "var(--teal)")}${R("sleep", "Sleep", "hours", "var(--plum)")}${R("exercise", "Exercise", "min", "var(--amber)")}</div><p class="small muted">Last 7 days, based on your check-ins.</p>
        <div class="card" style="margin-top:12px"><h2>My daily goals</h2><div class="grid g3 keep2" style="gap:18px"><div class="field"><span class="lbl">Water (glasses)</span>${stepper("gw", g.water, { min: 1, max: 20 })}</div><div class="field"><span class="lbl">Sleep (hours)</span>${stepper("gs", g.sleep, { min: 4, max: 12, step: 0.5 })}</div><div class="field"><span class="lbl">Exercise (min)</span>${stepper("ge", g.exercise, { min: 5, max: 180, step: 5 })}</div></div><button class="btn" id="gsave" style="margin-top:16px">Save goals</button></div>`;
    }
    el.innerHTML = heading(t("plan"), "Indian-food meal ideas, movement and daily goals. General wellness guidance, not medical advice.") + tabsHtml([["meals", "Meals"], ["move", "Movement"], ["goals", "Goals"]], tab) + body;
    $$("[data-tab]", el).forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    if ($("#pl-d")) { $("#pl-d").value = prefs.diet; $("#pl-b").value = prefs.budget; $("#pl-d").onchange = (e) => { prefs.diet = e.target.value; save({ diet: prefs.diet }); draw(); }; $("#pl-b").onchange = (e) => { prefs.budget = +e.target.value; save({ budget: prefs.budget }); draw(); }; $("#pl-s").onclick = () => { seed++; draw(); }; }
    if ($("#pl-l")) { $("#pl-l").value = prefs.level; $("#pl-l").onchange = (e) => { prefs.level = e.target.value; save({ level: prefs.level }); draw(); }; }
    if ($("#gsave")) $("#gsave").onclick = async () => { await api("/me", { method: "PATCH", body: { goals: { water: stepVal("gw"), sleep: stepVal("gs"), exercise: stepVal("ge") } } }); toast("Goals saved."); draw(); };
  }
  await draw();
}

/* ---------- Learn ---------- */
async function pageLearn(el) {
  const d = await api("/learn"); let q = "", topic = "All", tab = "articles";
  const topics = ["All", ...new Set(d.articles.map((a) => a.topic))];
  function draw() {
    const arts = d.articles.filter((a) => (topic === "All" || a.topic === topic) && (a.title + a.summary).toLowerCase().includes(q.toLowerCase()));
    el.innerHTML = heading(t("learn"), "Clear, jargon-free information about PCOS. General education, not medical advice.") + tabsHtml([["articles", "Guides and articles"], ["myths", "Myth vs fact"]], tab) +
      (tab === "articles" ? `<div class="row" style="margin-bottom:16px"><input type="text" id="ln-q" placeholder="Search guides" value="${esc(q)}" style="max-width:280px" aria-label="Search guides"><div class="chips">${topics.map((x) => `<button class="chip" data-topic="${x}" aria-pressed="${x === topic}">${x}</button>`).join("")}</div></div>
        <div class="grid g3">${arts.map((a) => `<button class="flip" data-art="${a.slug}"><span class="tag" style="color:var(--plum)">${esc(a.topic)} · ${a.minutes} min</span><h3>${esc(a.title)}</h3><span class="muted small">${esc(a.summary)}</span></button>`).join("") || `<p class="empty">No matches.</p>`}</div>`
        : `<p class="muted">Tap a card to reveal the fact.</p><div class="grid g2">${d.myths.map((m, i) => `<button class="flip" data-myth="${i}"><span class="tag">MYTH</span><b>${esc(m.myth)}</b></button>`).join("")}</div>`);
    $$("[data-tab]", el).forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    if ($("#ln-q")) { $("#ln-q").oninput = (e) => { q = e.target.value; const pos = e.target.selectionStart; draw(); const i = $("#ln-q"); i.focus(); i.setSelectionRange(pos, pos); }; }
    $$("[data-topic]", el).forEach((b) => b.onclick = () => { topic = b.dataset.topic; draw(); });
    $$("[data-art]", el).forEach((b) => b.onclick = async () => { const a = await api("/learn/" + b.dataset.art); openModal(`<div class="article"><span class="chip">${esc(a.topic)}</span><h1 style="margin:10px 0 14px;font-size:1.7rem">${esc(a.title)}</h1>${a.body.map((p) => `<p>${esc(p)}</p>`).join("")}<p class="small muted">General information only, not a substitute for medical advice.</p></div>`); });
    $$("[data-myth]", el).forEach((b) => b.onclick = () => { const m = d.myths[+b.dataset.myth], on = b.classList.toggle("on"); b.innerHTML = on ? `<span class="tag">FACT</span><span>${esc(m.fact)}</span>` : `<span class="tag">MYTH</span><b>${esc(m.myth)}</b>`; });
  }
  draw();
}

/* ---------- Care companion ---------- */
async function pageCare(el) {
  let tab = S.params.tab || "reminders";
  async function draw() {
    let body = "";
    if (tab === "reminders") {
      const rs = await api("/reminders");
      body = `<div class="grid g2" style="align-items:start"><div class="card"><h2>Add a reminder</h2><div class="stack"><div class="field"><label for="rm-t">What for?</label><input type="text" id="rm-t" maxlength="120" placeholder="e.g. Gynaecologist follow-up"></div><div class="grid g2" style="gap:12px"><div class="field"><label for="rm-k">Type</label><select id="rm-k"><option value="appointment">Appointment</option><option value="test">Test</option><option value="medication">Medicine (as prescribed)</option><option value="other">Other</option></select></div><div class="field"><label for="rm-d">Date</label><input type="date" id="rm-d" value="${todayISO()}"></div></div><div class="field"><label for="rm-h">Time (optional)</label><input type="time" id="rm-h"></div><button class="btn" id="rm-add">Add reminder</button><p class="small muted">Reminders appear in this app. Medicine reminders are only for what your doctor prescribed.</p></div></div>
        <div class="card"><h2>Reminders</h2>${rs.length ? `<div class="list">${rs.map((r) => `<div class="row between" style="${r.done ? "opacity:.5" : ""}"><label class="row" style="cursor:pointer"><input type="checkbox" data-tg="${r.id}" ${r.done ? "checked" : ""}><span><b style="${r.done ? "text-decoration:line-through" : ""}">${esc(r.title)}</b><div class="small muted">${fmtDate(r.due_date)} ${esc(r.due_time)}, ${r.kind}</div></span></label><button class="btn ghost sm" data-rd="${r.id}">Delete</button></div>`).join("")}</div>` : `<p class="empty">No reminders yet.</p>`}</div></div>`;
    } else if (tab === "visits") {
      const vs = await api("/visits");
      body = `<div class="grid g2" style="align-items:start"><div class="card"><h2>Log a doctor visit</h2><div class="stack"><div class="grid g2" style="gap:12px"><div class="field"><label for="vs-d">Date</label><input type="date" id="vs-d" value="${todayISO()}" max="${todayISO()}"></div><div class="field"><label for="vs-n">Doctor</label><input type="text" id="vs-n" maxlength="80"></div></div><div class="field"><label for="vs-c">Clinic or hospital</label><input type="text" id="vs-c" maxlength="120"></div><div class="field"><label for="vs-t">What was discussed</label><textarea id="vs-t" maxlength="1500"></textarea></div><div class="field"><label for="vs-a">Advice given</label><textarea id="vs-a" maxlength="1500"></textarea></div><button class="btn" id="vs-add">Save visit</button></div></div>
        <div class="card"><h2>Visit history</h2>${vs.length ? `<div class="list">${vs.map((v) => `<div><div class="row between"><b>${fmtDate(v.day, { day: "numeric", month: "short", year: "numeric" })}${v.doctor ? ", " + esc(v.doctor) : ""}</b><button class="btn ghost sm" data-vd="${v.id}">Delete</button></div>${v.clinic ? `<div class="small muted">${esc(v.clinic)}</div>` : ""}${v.notes ? `<p style="margin:6px 0 2px"><b>Discussed:</b> ${esc(v.notes)}</p>` : ""}${v.advice ? `<p style="margin:2px 0"><b>Advice:</b> ${esc(v.advice)}</p>` : ""}</div>`).join("")}</div>` : `<p class="empty">No visits logged yet.</p>`}</div></div>`;
    } else if (tab === "questions") {
      const qs = await api("/questions");
      body = `<div class="grid g2" style="align-items:start"><div class="card"><h2>Prepare for your appointment</h2><div class="field"><label for="qs-t">A question to ask</label><input type="text" id="qs-t" maxlength="300" placeholder="e.g. Do I need a repeat ultrasound?"></div><button class="btn" id="qs-add" style="margin-top:12px">Add question</button><p class="small muted">Tick a question once you have asked it.</p></div>
        <div class="card"><h2>My questions</h2>${qs.length ? `<div class="list">${qs.map((q) => `<div class="row between" style="${q.asked ? "opacity:.5" : ""}"><label class="row" style="cursor:pointer"><input type="checkbox" data-qt="${q.id}" ${q.asked ? "checked" : ""}><span>${esc(q.text)}</span></label><button class="btn ghost sm" data-qd="${q.id}">Delete</button></div>`).join("")}</div>` : `<p class="empty">No questions yet. Explaining a lab report adds suggestions here.</p>`}</div></div>`;
    } else if (tab === "summary") {
      body = `<div class="card" style="max-width:720px"><h2>Doctor-ready summary</h2><p>One page for your appointment, built from what you have logged:</p><ul style="padding-left:18px"><li>Your latest risk screening</li><li>Cycle length and pattern</li><li>Last 30 days of symptoms, mood, sleep and activity</li><li>Your latest lab values with flags</li><li>Your list of questions</li></ul><button class="btn" id="sm-dl">Download summary (PDF)</button><p class="small muted" style="margin-top:12px">It contains only what you entered. Review it before sharing.</p></div>`;
    } else {
      const links = [["Gynaecologists near me", "gynaecologist near me"], ["Endocrinologists near me", "endocrinologist near me"], ["Diagnostic labs near me", "diagnostic lab near me"], ["Ultrasound centres near me", "pelvic ultrasound near me"], ["Dietitians near me", "dietitian near me"]];
      body = `<div class="grid g2" style="align-items:start"><div class="card"><h2>Find care</h2><p class="muted">These open a Google Maps search. This app does not rate or endorse any provider.</p><div class="stack">${links.map(([l, q]) => `<a class="btn ghost" target="_blank" rel="noopener" href="https://www.google.com/maps/search/${encodeURIComponent(q)}">${l}</a>`).join("")}</div></div>
        <div class="card tint"><h2>Choosing a doctor</h2><ul style="padding-left:18px"><li style="margin-bottom:8px">Check the doctor's registration and qualification (for example MBBS with MD/DNB in Obstetrics and Gynaecology, or endocrinology).</li><li style="margin-bottom:8px">Ask whether they treat PCOS regularly and what tests they usually advise.</li><li style="margin-bottom:8px">Bring your Care summary and list of questions.</li><li>A second opinion is normal and reasonable.</li></ul></div></div>`;
    }
    el.innerHTML = heading(t("care"), "Keep appointments, questions and records in one place, and walk into the clinic prepared.") + tabsHtml([["reminders", "Reminders"], ["visits", "Visits"], ["questions", "Questions"], ["summary", "Doctor summary"], ["find", "Find care"]], tab) + body;
    $$("[data-tab]", el).forEach((b) => b.onclick = () => { tab = b.dataset.tab; draw(); });
    const on = (id, fn) => { const x = $("#" + id); if (x) x.onclick = async () => { try { await fn(); } catch (e) { toast(e.message); } }; };
    on("rm-add", async () => { await api("/reminders", { method: "POST", body: { title: $("#rm-t").value, kind: $("#rm-k").value, due_date: $("#rm-d").value, due_time: $("#rm-h").value } }); toast("Reminder added."); draw(); });
    on("vs-add", async () => { await api("/visits", { method: "POST", body: { day: $("#vs-d").value, doctor: $("#vs-n").value, clinic: $("#vs-c").value, notes: $("#vs-t").value, advice: $("#vs-a").value } }); toast("Visit saved."); draw(); });
    on("qs-add", async () => { await api("/questions", { method: "POST", body: { text: $("#qs-t").value } }); draw(); });
    on("sm-dl", () => dl("/care/summary.pdf", "pcos_doctor_summary.pdf"));
    $$("[data-tg]", el).forEach((c) => c.onchange = async () => { await api(`/reminders/${c.dataset.tg}/toggle`, { method: "POST" }); draw(); });
    $$("[data-rd]", el).forEach((b) => b.onclick = async () => { await api("/reminders/" + b.dataset.rd, { method: "DELETE" }); draw(); });
    $$("[data-vd]", el).forEach((b) => b.onclick = async () => { if (confirm("Delete this visit?")) { await api("/visits/" + b.dataset.vd, { method: "DELETE" }); draw(); } });
    $$("[data-qt]", el).forEach((c) => c.onchange = async () => { await api(`/questions/${c.dataset.qt}/toggle`, { method: "POST" }); draw(); });
    $$("[data-qd]", el).forEach((b) => b.onclick = async () => { await api("/questions/" + b.dataset.qd, { method: "DELETE" }); draw(); });
  }
  await draw();
}

/* ---------- My PCOS Journey ---------- */
async function pageJourney(el) {
  const [j, h] = await Promise.all([api("/journey?months=6"), api("/home")]);
  const ic = { first_checkin: "📝", streak_7: "🔥", streak_30: "🏆", days_30: "📅", first_cycle: "🌸", first_screening: "🔍", first_report: "🧪" }, earned = h.badges.filter((b) => b.earned).length;
  el.innerHTML = heading(t("journey"), "Your check-ins, cycles, reports and visits on one timeline, so you can see how far you have come.") +
    `<div class="grid g3" style="margin-bottom:18px"><div class="card"><div class="stat">${h.total_checkins}<small>days logged</small></div></div><div class="card"><div class="stat">${h.streak}<small>${t("streak")}</small></div></div><div class="card"><div class="stat">${earned}/${h.badges.length}<small>badges earned</small></div></div></div>
    <div class="grid g2" style="align-items:start"><div class="card"><div class="tl">${j.months.map((m) => { const [y, mo] = m.month.split("-").map(Number); return `<div class="tlm"><h2>${new Date(y, mo - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
      <div class="chips" style="margin:8px 0 10px"><span class="chip">${m.days_logged} days logged</span><span class="chip">${m.consistency}% consistent</span>${m.avg_mood ? `<span class="chip">mood ${m.avg_mood}/5</span>` : ""}${m.avg_sleep ? `<span class="chip">sleep ${m.avg_sleep} h</span>` : ""}${m.top_symptoms.length ? `<span class="chip">top: ${m.top_symptoms.map((s) => SYM[s].toLowerCase()).join(", ")}</span>` : ""}</div>
      ${m.events.length ? m.events.slice(0, 8).map((e) => `<div class="ev"><time>${fmtDate(e.date)}</time><span class="dot d-${e.type}"></span><b>${esc(e.title)}</b></div>`).join("") : `<p class="muted small">Nothing logged this month.</p>`}</div>`; }).join("")}</div></div>
    <div class="card"><h2>Badges and milestones</h2><div class="grid g3 keep2" style="gap:10px">${h.badges.map((b) => `<div class="badge ${b.earned ? "" : "off"}"><div class="ic">${ic[b.key]}</div><b>${b.title}</b><small>${b.text}</small></div>`).join("")}</div>
      <div class="legendline" style="margin-top:16px"><span><i class="dot d-period"></i>Period</span><span><i class="dot d-screening"></i>Screening</span><span><i class="dot d-report"></i>Lab report</span><span><i class="dot d-visit"></i>Doctor visit</span><span><i class="dot d-note"></i>Journal note</span></div></div></div>`;
}

/* ---------- Profile ---------- */
async function pageProfile(el) {
  const u = S.user;
  el.innerHTML = heading(t("profile"), "Your account and your data.") +
    `${u.is_demo ? `<p class="notice note-demo" style="margin-bottom:16px">This is the demo account. All data in it is synthetic.</p>` : ""}
    <div class="grid g2" style="align-items:start"><div class="card stack"><h2>Account</h2><div class="field"><label for="pf-n">Name</label><input type="text" id="pf-n" value="${esc(u.name)}" maxlength="60"></div><div class="field"><label>Email</label><input type="text" value="${esc(u.email)}" disabled></div>
        <div class="field"><label for="pf-l">Language</label><select id="pf-l"><option value="en">English</option><option value="hi">हिन्दी (navigation and main screens)</option></select></div>
        <div class="row"><label class="row" style="cursor:pointer"><input type="checkbox" id="pf-dark" ${document.documentElement.dataset.theme === "dark" ? "checked" : ""}> Dark mode</label></div><div class="row"><button class="btn" id="pf-save">Save</button><button class="btn ghost" id="pf-out">${t("logout")}</button></div></div>
      <div class="card stack"><h2>Your data and privacy</h2><p class="muted">Your records are stored in this app's database, only for your account. We never sell or share them. You decide what to share with a doctor.</p><div class="row"><button class="btn ghost" id="pf-ex">Download all my data (JSON)</button></div>
        <div class="notice"><b>Delete my account</b><p style="margin:6px 0 10px">This permanently removes your account and every record. It cannot be undone.</p><button class="btn danger sm" id="pf-del">Delete everything</button></div></div></div>`;
  $("#pf-l").value = S.lang;
  $("#pf-dark").onchange = (e) => { const th = e.target.checked ? "dark" : "light"; document.documentElement.dataset.theme = th; localStorage.setItem("pcos_theme", th); };
  $("#pf-save").onclick = async () => { try { S.user = await api("/me", { method: "PATCH", body: { name: $("#pf-n").value, lang: $("#pf-l").value } }); setLang($("#pf-l").value, false); toast("Saved."); window.renderApp(); } catch (e) { toast(e.message); } };
  $("#pf-out").onclick = logout;
  $("#pf-ex").onclick = async () => { const d = await api("/me/export"); const u2 = URL.createObjectURL(new Blob([JSON.stringify(d, null, 2)], { type: "application/json" })); Object.assign(document.createElement("a"), { href: u2, download: "my_pcos_data.json" }).click(); URL.revokeObjectURL(u2); };
  $("#pf-del").onclick = async () => { if (prompt("Type DELETE to permanently remove your account and all data.") === "DELETE") { await api("/me", { method: "DELETE" }); toast("Account deleted."); logout(); } };
}

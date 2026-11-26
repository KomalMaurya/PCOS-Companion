"use strict";
/* ---------- Home ---------- */
async function pageHome(el) {
  const d = await api("/home"), c = d.cycle, dt = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });
  let cyc = "Log your last period to see your cycle ring and estimates.";
  if (c.has_data && c.avg_length) {
    const n = c.days_until_next;
    cyc = n > 0 ? `Next period expected in about <b>${n} day${n > 1 ? "s" : ""}</b> (${fmtDate(c.next_start)}).` : n === 0 ? "Your period is expected <b>today</b>." : `Your period is <b>${-n} day${-n > 1 ? "s" : ""}</b> later than your average.`;
    if (c.long_gap) cyc += " It has been over 35 days since your last period began. Consider speaking to a doctor.";
  }
  const lr = d.latest_screening, wk = d.week;
  el.innerHTML = `<div class="pagehead"><div><h1>${t("hello")}, ${esc(d.user.name.split(" ")[0])}</h1><p>${dt}. <span class="muted">${esc(d.tip)}</span></p></div>
      <a class="btn" href="#/checkin">${d.today_logged ? "Edit today's check-in" : t("logToday")}</a></div>
    <div class="grid homegrid"><div class="card"><h2>Your cycle</h2>${cycleRing(c)}
        <div class="phase"><span><i style="background:var(--rose)"></i>Period</span><span><i style="background:var(--teal)"></i>Follicular</span><span><i style="background:var(--amber)"></i>Ovulation window</span><span><i style="background:var(--lilac)"></i>Luteal</span></div>
        <p class="center" style="margin:14px 0 4px">${cyc}</p>${c.regularity === "irregular" ? `<p class="center"><span class="chip band-moderate">Irregular pattern</span></p>` : c.regularity === "regular" ? `<p class="center"><span class="chip band-low">Regular pattern</span></p>` : ""}
        <p class="small muted center">With PCOS, cycles and ovulation can vary, so treat these dates as estimates.</p>
        <div class="center"><button class="btn ghost sm" id="periodnow">Period started today</button></div></div>
      <div class="stack"><div class="card"><div class="row between"><div><div class="stat">${d.streak}<small>${t("streak")}</small></div></div><div><div class="stat">${d.total_checkins}<small>days logged</small></div></div>
          <div>${d.today_logged ? `<span class="chip band-low">${t("loggedToday")}</span>` : `<span class="chip band-moderate">Not logged yet</span>`}</div></div></div>
        <div class="card"><h3>${t("thisWeek")}</h3>${wk.length ? lineChart([{ name: "Mood", color: "var(--plum)", points: wk.map((x) => ({ x: x.day, y: x.mood })) }, { name: "Symptoms", color: "var(--rose)", points: wk.map((x) => ({ x: x.day, y: x.symptoms })) }], { h: 170, yMax: 6, ticks: [0, 2, 4, 6] }) : `<p class="empty">Check in to see your week.</p>`}
          <div class="legendline"><span><i style="background:var(--plum)"></i>Mood (1-5)</span><span><i style="background:var(--rose)"></i>Symptoms logged</span></div></div>
        <div class="card"><h3>${t("latestRisk")}</h3>${lr ? `<div class="row between"><div><div class="stat">${lr.risk_percent}%<small>${fmtDate(lr.date)}, Tier ${lr.tier}</small></div></div>${bandChip(lr.band)}<a class="btn ghost sm" href="#/screening">Check again</a></div>` : `<p class="muted">You have not done a risk screening yet.</p><a class="btn sm" href="#/screening">Take the 2-minute screening</a>`}</div></div></div>
    <div class="grid g2" style="margin-top:18px"><div class="card"><h3>${t("upcoming")}</h3>${d.reminders.length ? `<div class="list">${d.reminders.map((r) => `<div class="row between"><span>${esc(r.title)}</span><span class="chip">${fmtDate(r.due_date)}</span></div>`).join("")}</div>` : `<p class="muted">No reminders. Add one in Care.</p>`}</div>
      <div class="card"><h3>${t("badges")}</h3><div class="grid g4 keep2" style="gap:10px">${d.badges.slice(0, 4).map((b) => `<div class="badge ${b.earned ? "" : "off"}"><div class="ic">${{ first_checkin: "📝", streak_7: "🔥", streak_30: "🏆", days_30: "📅" }[b.key]}</div><b>${b.title}</b></div>`).join("")}</div><p class="small"><a href="#/journey">See all in My Journey</a></p></div></div>`;
  $("#periodnow").onclick = async () => { try { await api("/cycles", { method: "POST", body: { start_date: todayISO() } }); toast("Period logged."); route(); } catch (e) { toast(e.message); } };
}

/* ---------- Daily check-in ---------- */
async function pageCheckin(el) {
  const days = Array.from({ length: 15 }, (_, i) => addDays(todayISO(), -i));
  let day = (S.params.d && days.includes(S.params.d)) ? S.params.d : todayISO(), form = {};
  async function load() {
    const ex = await api("/checkins/" + day).catch(() => null);
    form = ex ? { ...ex } : { mood: null, energy: null, stress: null, sleep_hours: null, water: null, exercise_min: null, symptoms: [], note: "" };
    draw();
  }
  const scale = (k, labels) => `<div class="field"><span class="lbl">${t(k)}</span><div class="scale" data-k="${k}">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-v="${n}" aria-pressed="${form[k] === n}" aria-label="${n}">${labels ? labels[n - 1] : n}</button>`).join("")}</div></div>`;
  function draw() {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    el.innerHTML = `<div class="pagehead"><div><h1>${t("checkin")}</h1><p>Thirty seconds. Tap what applies, add a note if you like.</p></div>
      <div class="field" style="min-width:200px"><label for="ci-day">Date</label><select id="ci-day">${days.map((x) => `<option value="${x}" ${x === day ? "selected" : ""}>${x === todayISO() ? "Today, " : ""}${fmtDate(x, { weekday: "short", day: "numeric", month: "short" })}</option>`).join("")}</select></div></div>
      <div class="grid g2" style="align-items:start"><div class="stack"><div class="card stack">${scale("mood", MOODS)}${scale("energy")}${scale("stress")}</div>
        <div class="card"><div class="grid g3 keep2" style="gap:18px"><div class="field"><span class="lbl">${t("sleep")}</span>${stepper("ci-sleep", form.sleep_hours, { min: 0, max: 24, step: 0.5 })}</div><div class="field"><span class="lbl">${t("water")}</span>${stepper("ci-water", form.water, { min: 0, max: 30 })}</div><div class="field"><span class="lbl">${t("exercise")}</span>${stepper("ci-ex", form.exercise_min, { min: 0, max: 600, step: 5 })}</div></div></div></div>
        <div class="stack"><div class="card"><h2>${t("symptoms")}</h2><div class="chips" id="ci-sym">${Object.entries(SYM).map(([k, l]) => `<button type="button" class="chip" data-s="${k}" aria-pressed="${form.symptoms.includes(k)}">${l}</button>`).join("")}</div></div>
        <div class="card"><div class="row between"><h2>${t("note")}</h2>${SR ? `<button type="button" class="btn ghost sm" id="ci-mic">🎤 Dictate</button>` : ""}</div><textarea id="ci-note" maxlength="2000" placeholder="How was your day? Anything you want to remember or tell your doctor?">${esc(form.note)}</textarea></div>
        <div id="ci-support"></div><button class="btn" id="ci-save" style="width:100%;padding:15px">${t("save")} check-in</button></div></div>`;
    $("#ci-day").onchange = (e) => { day = e.target.value; load(); };
    $$(".scale button", el).forEach((b) => b.onclick = () => { const k = b.parentElement.dataset.k, v = +b.dataset.v; form[k] = form[k] === v ? null : v; $$("button", b.parentElement).forEach((x) => x.setAttribute("aria-pressed", String(form[k] === +x.dataset.v))); });
    $$("#ci-sym button", el).forEach((b) => b.onclick = () => { const k = b.dataset.s, i = form.symptoms.indexOf(k); i < 0 ? form.symptoms.push(k) : form.symptoms.splice(i, 1); b.setAttribute("aria-pressed", String(i < 0)); });
    if (SR) $("#ci-mic").onclick = () => { const r = new SR(); r.lang = S.lang === "hi" ? "hi-IN" : "en-IN"; r.onresult = (e) => { $("#ci-note").value += (($("#ci-note").value ? " " : "") + e.results[0][0].transcript); }; r.onerror = () => toast("Could not hear you. Please try again."); r.start(); toast("Listening..."); };
    $("#ci-save").onclick = async () => {
      const body = { mood: form.mood, energy: form.energy, stress: form.stress, sleep_hours: stepVal("ci-sleep"), water: stepVal("ci-water"), exercise_min: stepVal("ci-ex"), symptoms: form.symptoms, note: $("#ci-note").value };
      try { const r = await api("/checkins/" + day, { method: "PUT", body }); toast("Saved. Well done for checking in."); $("#ci-support").innerHTML = r.support ? supportCard(r.support) : ""; } catch (e) { toast(e.message); }
    };
  }
  await load();
}

/* ---------- Cycle ---------- */
async function pageCycle(el) {
  const [{ cycles, stats }, ck] = await Promise.all([api("/cycles"), api("/checkins?days=120")]);
  const logged = new Set(ck.map((x) => x.day)); let off = 0;
  const pset = new Set(), fset = new Set(), oset = new Set();
  cycles.forEach((c) => { const n = c.end_date ? Math.round((parseISO(c.end_date) - parseISO(c.start_date)) / 864e5) + 1 : stats.period_length; for (let i = 0; i < n; i++) { const x = addDays(c.start_date, i); if (x <= todayISO()) pset.add(x); } });
  if (stats.next_start) { for (let i = 0; i < stats.period_length; i++) fset.add(addDays(stats.next_start, i)); const [a, b] = stats.phases.ovulation; for (let i = a; i <= b; i++) oset.add(addDays(stats.last_start, i - 1)); }
  const lens = stats.lengths || [];
  function lensChart() {
    if (!lens.length) return `<p class="muted">Log at least two periods to see cycle lengths.</p>`;
    const W = 640, H = 190, max = Math.max(50, ...lens) + 2, bw = Math.min(46, (W - 60) / lens.length - 8), Y = (v) => 14 + (1 - v / max) * (H - 40);
    return `<svg viewBox="0 0 ${W} ${H}" class="chart"><rect x="34" y="${Y(35)}" width="${W - 44}" height="${Y(21) - Y(35)}" fill="var(--teal)" opacity=".12"/><text x="${W - 12}" y="${Y(35) - 4}" text-anchor="end" font-size="11" fill="var(--teal)">typical range 21 to 35 days</text>
      ${[0, 20, 40].map((v) => `<line x1="34" x2="${W - 10}" y1="${Y(v)}" y2="${Y(v)}" stroke="var(--line)"/><text x="26" y="${Y(v) + 4}" text-anchor="end" font-size="11" fill="var(--muted)">${v}</text>`).join("")}
      ${lens.map((l, i) => { const x = 44 + i * ((W - 60) / lens.length), ok = l >= 21 && l <= 35; return `<rect x="${x}" y="${Y(l)}" width="${bw}" height="${Y(0) - Y(l)}" rx="6" fill="${ok ? "var(--teal)" : "var(--amber)"}"/><text x="${x + bw / 2}" y="${Y(l) - 5}" text-anchor="middle" font-size="12" font-weight="700" fill="var(--ink)">${l}</text>`; }).join("")}</svg>`;
  }
  function cal() {
    const base = new Date(); base.setDate(1); base.setMonth(base.getMonth() + off); const y = base.getFullYear(), m = base.getMonth(), first = (new Date(y, m, 1).getDay() + 6) % 7, dim = new Date(y, m + 1, 0).getDate();
    let cells = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"].map((x) => `<div class="dow">${x}</div>`).join("") + '<div></div>'.repeat(first);
    for (let i = 1; i <= dim; i++) { const k = `${y}-${pad(m + 1)}-${pad(i)}`; cells += `<div class="day ${pset.has(k) ? "p" : fset.has(k) ? "f" : ""} ${oset.has(k) && !pset.has(k) ? "o" : ""} ${k === todayISO() ? "t" : ""} ${logged.has(k) ? "x" : ""}" title="${k}">${i}</div>`; }
    $("#calbox").innerHTML = `<div class="row between" style="margin-bottom:10px"><button class="btn ghost sm" id="cprev">‹</button><b>${base.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</b><button class="btn ghost sm" id="cnext">›</button></div><div class="cal">${cells}</div>
      <div class="legendline"><span><i style="background:var(--rose)"></i>Period</span><span><i style="background:color-mix(in srgb,var(--rose) 30%,var(--surface))"></i>Predicted period</span><span><i style="background:var(--amber)"></i>Possible ovulation window</span><span><i style="background:var(--plum)"></i>Checked in</span></div>`;
    $("#cprev").onclick = () => { off--; cal(); }; $("#cnext").onclick = () => { off++; cal(); };
  }
  el.innerHTML = `<div class="pagehead"><div><h1>${t("cycle")}</h1><p>Log periods to see your pattern. PCOS cycles can vary, so predictions are estimates, not medical facts.</p></div><button class="btn" id="startnow">Period started today</button></div>
    <div class="grid g2" style="align-items:start"><div class="stack"><div class="card"><div id="calbox"></div></div>
      <div class="card"><h2>Log a period</h2><div class="grid g2" style="gap:12px"><div class="field"><label for="cy-s">Start date</label><input type="date" id="cy-s" max="${todayISO()}"></div><div class="field"><label for="cy-e">End date (optional)</label><input type="date" id="cy-e" max="${todayISO()}"></div></div>
        <div class="field" style="margin:12px 0"><label for="cy-f">Flow</label><select id="cy-f"><option value="">Not sure</option><option>light</option><option>medium</option><option>heavy</option></select></div><button class="btn" id="cy-add">Add period</button></div></div>
      <div class="stack"><div class="card"><h2>Your pattern</h2>${stats.avg_length ? `<div class="grid g3 keep2" style="gap:12px"><div class="stat">${stats.avg_length}<small>average days</small></div><div class="stat">${stats.shortest ?? "-"}-${stats.longest ?? "-"}<small>shortest to longest</small></div><div><span class="chip ${stats.regularity === "irregular" ? "band-moderate" : "band-low"}">${stats.regularity.replace("_", " ")}</span></div></div>` : `<p class="muted">Log at least two periods to see averages.</p>`}
        <div style="margin-top:14px">${lensChart()}</div>${stats.regularity === "irregular" ? `<p class="notice" style="margin-top:12px">Cycles shorter than 21 or longer than 35 days, or varying a lot, are worth discussing with a doctor. Add this page to your doctor summary in Care.</p>` : ""}</div>
        <div class="card"><h2>History</h2>${cycles.length ? `<div class="list">${cycles.slice(0, 10).map((c) => `<div class="row between"><div><b>${fmtDate(c.start_date, { day: "numeric", month: "short", year: "numeric" })}</b><div class="small muted">${c.end_date ? (Math.round((parseISO(c.end_date) - parseISO(c.start_date)) / 864e5) + 1) + " days" : "ongoing or end not set"}${c.flow ? ", " + c.flow + " flow" : ""}</div></div><div class="row">${c.end_date ? "" : `<button class="btn ghost sm" data-end="${c.id}" data-start="${c.start_date}">Ended today</button>`}<button class="btn ghost sm" data-del="${c.id}" aria-label="Delete">Delete</button></div></div>`).join("")}</div>` : `<p class="empty">No periods logged yet.</p>`}</div></div></div>`;
  cal();
  $("#startnow").onclick = async () => { try { await api("/cycles", { method: "POST", body: { start_date: todayISO() } }); toast("Period logged."); route(); } catch (e) { toast(e.message); } };
  $("#cy-add").onclick = async () => { try { await api("/cycles", { method: "POST", body: { start_date: $("#cy-s").value, end_date: $("#cy-e").value || null, flow: $("#cy-f").value || null } }); toast("Period added."); route(); } catch (e) { toast(e.message); } };
  $$("[data-del]", el).forEach((b) => b.onclick = async () => { if (confirm("Delete this period?")) { await api("/cycles/" + b.dataset.del, { method: "DELETE" }); route(); } });
  $$("[data-end]", el).forEach((b) => b.onclick = async () => { try { await api("/cycles/" + b.dataset.end, { method: "PATCH", body: { start_date: b.dataset.start, end_date: todayISO() } }); route(); } catch (e) { toast(e.message); } });
}

/* ---------- Insights ---------- */
async function pageInsights(el) {
  let days = +(S.params.days || 30);
  async function draw() {
    const d = await api("/insights?days=" + days), s = d.summary, w = d.week_change;
    const tile = (label, v, key, unit = "", invert = false) => { const ch = w[key]; const good = ch == null ? null : invert ? ch < 0 : ch > 0; return `<div class="card"><div class="stat">${v ?? "-"}${v != null ? unit : ""}<small>${label}</small></div>${ch ? `<span class="delta ${good ? "up" : "down"}">${ch > 0 ? "▲" : "▼"} ${Math.abs(ch)} vs last week</span>` : ""}</div>`; };
    const ser = d.series;
    el.innerHTML = `<div class="pagehead"><div><h1>${t("insights")}</h1><p>Patterns from your own check-ins. Not a diagnosis.</p></div><div class="chips">${[30, 60, 90].map((n) => `<button class="chip" data-days="${n}" aria-pressed="${n === days}">${n} days</button>`).join("")}</div></div>
    <div class="grid g4 keep2">${tile("Average mood", s.mood, "mood", "/5")}${tile("Average energy", s.energy, "energy", "/5")}${tile("Average sleep", s.sleep, "sleep", " h")}${tile("Symptoms per day", s.symptoms_per_day, "symptoms", "", true)}</div>
    <div class="grid g2" style="margin-top:18px;align-items:start"><div class="stack"><div class="card"><h2>Mood, energy and stress</h2>${lineChart([{ name: "Mood", color: "var(--plum)", points: ser.map((x) => ({ x: x.day, y: x.mood })) }, { name: "Energy", color: "var(--amber)", points: ser.map((x) => ({ x: x.day, y: x.energy })) }, { name: "Stress", color: "var(--rose)", points: ser.map((x) => ({ x: x.day, y: x.stress })) }])}<div class="legendline"><span><i style="background:var(--plum)"></i>Mood</span><span><i style="background:var(--amber)"></i>Energy</span><span><i style="background:var(--rose)"></i>Stress</span></div></div>
        <div class="card"><h2>Sleep (hours)</h2>${lineChart([{ name: "Sleep", color: "var(--teal)", points: ser.map((x) => ({ x: x.day, y: x.sleep })) }], { yMax: 12, ticks: [0, 4, 8, 12], band: [7, 9] })}<p class="small muted">The shaded band is 7 to 9 hours, the usual recommendation for adults.</p></div>
        <div class="card"><h2>Symptom calendar</h2>${heatmap(ser, Math.min(days, 90))}</div></div>
      <div class="stack"><div class="card"><h2>What we noticed</h2><ul style="padding-left:18px;margin:0">${d.messages.map((m) => `<li style="margin-bottom:8px">${esc(m)}</li>`).join("")}</ul></div>
        <div class="card"><h2>Most frequent symptoms</h2>${d.symptom_frequency.length ? hbars(d.symptom_frequency.map((f) => ({ label: f.label, value: f.percent, text: f.percent + "%" }))) : `<p class="muted">No symptoms logged in this period.</p>`}</div>
        <div class="card row between"><div><h2>Consistency</h2><p class="muted small" style="margin:6px 0 0">${d.logged_days} of ${d.days} days logged</p></div>${ring(d.consistency, "var(--plum)", 96, d.consistency + "%")}</div></div></div>`;
    $$("[data-days]", el).forEach((b) => b.onclick = () => { days = +b.dataset.days; draw(); });
  }
  await draw();
}

/* ---------- Journal ---------- */
async function pageJournal(el) {
  let month = S.params.m || todayISO().slice(0, 7);
  async function draw() {
    const j = await api("/journal?month=" + month), [y, m] = month.split("-").map(Number), label = new Date(y, m - 1, 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });
    const shift = (n) => { const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
    el.innerHTML = `<div class="pagehead"><div><h1>${t("journal")}</h1><p>Your private diary of how you feel, in your own words.</p></div><a class="btn" href="#/checkin">Write today's entry</a></div>
    <div class="row between" style="margin-bottom:14px"><button class="btn ghost sm" id="jp">‹</button><h2>${label}</h2><button class="btn ghost sm" id="jn" ${month >= todayISO().slice(0, 7) ? "disabled" : ""}>›</button></div>
    <div class="card tint" style="margin-bottom:18px"><h3>Monthly summary</h3><p style="margin:0">${esc(j.summary)}</p></div>
    ${j.entries.length ? `<div class="grid g2">${j.entries.map((e) => `<div class="card"><div class="row between"><b>${fmtDate(e.day, { weekday: "short", day: "numeric", month: "short" })}</b><span style="font-size:1.4rem">${e.mood ? MOODS[e.mood - 1] : ""}</span></div>
      ${e.symptoms.length ? `<div class="chips" style="margin:8px 0">${e.symptoms.map((s) => `<span class="chip">${SYM[s]}</span>`).join("")}</div>` : ""}${e.note ? `<p style="margin:8px 0">${esc(e.note)}</p>` : ""}<a class="small" href="#/checkin?d=${e.day}">Edit</a></div>`).join("")}</div>` : `<div class="card empty">No entries for this month.</div>`}`;
    $("#jp").onclick = () => { month = shift(-1); draw(); }; $("#jn").onclick = () => { month = shift(1); draw(); };
  }
  await draw();
}

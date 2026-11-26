"use strict";
const ICON = {
  home: '<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', checkin: '<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',
  cycle: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', insights: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>', journal: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M8 4v16"/>',
  reports: '<path d="M7 3h8l4 4v14H7z"/><path d="M15 3v4h4M10 12h6M10 16h6"/>', plan: '<path d="M4 20c0-9 6-15 16-16 0 10-6 16-16 16z"/><path d="M4 20c3-5 6-8 10-10"/>',
  learn: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>', care: '<path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.5A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"/>',
  journey: '<path d="M4 19c4 0 4-14 8-14s4 14 8 14"/>', screening: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>', more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
};
const svg = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const PAGES = { home: pageHome, checkin: pageCheckin, cycle: pageCycle, insights: pageInsights, journal: pageJournal, reports: pageReports, plan: pagePlan, learn: pageLearn, care: pageCare, journey: pageJourney, screening: pageScreening, profile: pageProfile };
const ORDER = ["home", "checkin", "cycle", "insights", "journal", "reports", "plan", "learn", "care", "journey", "screening", "profile"];
const GUEST_OK = ["screening", "learn"];

function parseHash() {
  const [path, qs] = (location.hash.replace(/^#\/?/, "") || "").split("?");
  S.params = Object.fromEntries(new URLSearchParams(qs || ""));
  return path || (S.token ? "home" : "login");
}

function authView() {
  let mode = "login";
  $("#app").innerHTML = `<div class="auth"><section class="hero"><div class="brand" style="color:#fff;padding:0"><i></i> PCOS Companion</div><h1>Understand your body, one day at a time.</h1>
    <p>Track your cycle and symptoms, decode your lab reports, plan meals that fit an Indian kitchen, and walk into the clinic prepared.</p>
    <div class="feat"><span>Two-minute PCOS risk screening with explanations</span><span>Daily check-in, cycle tracker and insights</span><span>Lab report explainer in plain language</span><span>Doctor-ready summary PDF</span></div><div class="blob" aria-hidden="true"></div></section>
    <section class="form"><div class="tabs" role="tablist"><button role="tab" data-m="login" aria-selected="true">Log in</button><button role="tab" data-m="register" aria-selected="false">Create account</button></div>
    <form id="af" class="stack" novalidate><div class="field hide" id="f-name"><label for="a-n">Your name</label><input type="text" id="a-n" autocomplete="name" maxlength="60"></div>
      <div class="field"><label for="a-e">Email</label><input type="email" id="a-e" autocomplete="email"></div><div class="field"><label for="a-p">Password</label><input type="password" id="a-p" autocomplete="current-password" placeholder="At least 8 characters"></div>
      <label class="row hide" id="f-consent" style="align-items:flex-start;cursor:pointer"><input type="checkbox" id="a-c" style="margin-top:5px"><span class="small">I agree to my health information being stored in this app to give me insights. It stays private to my account, is never sold, and I can export or delete it any time.</span></label>
      <p id="a-err" class="hide" style="color:var(--high)" role="alert"></p><button class="btn" id="a-go" style="padding:14px">Log in</button></form>
    <div class="stack" style="margin-top:22px"><button class="btn ghost" id="a-demo">Try the demo account</button><div class="row small"><a href="#/screening">Quick risk screening (no account)</a><a href="#/learn">Browse the learning hub</a></div>
    <p class="small muted">This app gives information and screening, not medical advice or diagnosis.</p></div></section></div>`;
  const setMode = (m) => { mode = m; $$("[data-m]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.m === m))); ["f-name", "f-consent"].forEach((i) => $("#" + i).classList.toggle("hide", m === "login")); $("#a-go").textContent = m === "login" ? "Log in" : "Create account"; $("#a-p").autocomplete = m === "login" ? "current-password" : "new-password"; };
  $$("[data-m]").forEach((b) => b.onclick = () => setMode(b.dataset.m));
  async function go(email, password) {
    $("#a-err").classList.add("hide");
    try {
      const r = mode === "login" || !email ? await api("/auth/login", { method: "POST", body: { email, password } }) : await api("/auth/register", { method: "POST", body: { name: $("#a-n").value || "Friend", email, password, consent: $("#a-c").checked, lang: S.lang } });
      setSession(r.token, r.user); location.hash = "#/home"; renderApp();
    } catch (e) { $("#a-err").textContent = e.message; $("#a-err").classList.remove("hide"); }
  }
  $("#af").onsubmit = (e) => { e.preventDefault(); go($("#a-e").value.trim(), $("#a-p").value); };
  $("#a-demo").onclick = () => { mode = "login"; go("demo@pcos.app", "demo1234"); };
}

function shell(name) {
  const guest = !S.token, items = guest ? GUEST_OK : ORDER, mobile = guest ? GUEST_OK : ["home", "checkin", "cycle", "insights"];
  const link = (k) => `<a href="#/${k}" ${k === name ? 'aria-current="page"' : ""}>${svg(k)}<span>${t(k)}</span></a>`;
  $("#app").innerHTML = `<div class="shell"><aside class="side"><div class="brand"><i></i>PCOS Companion</div><nav class="nav" aria-label="Main">${items.map(link).join("")}</nav><div class="grow"></div>
    ${guest ? `<a class="btn" href="#/login" style="text-align:center">${t("login")}</a><p class="small muted" style="padding:8px">${t("guest")}</p>` : `<div class="row" style="padding:8px 12px"><button class="chip" id="lang-en" aria-pressed="${S.lang === "en"}">EN</button><button class="chip" id="lang-hi" aria-pressed="${S.lang === "hi"}">हिं</button></div>`}</aside>
    <main class="main" id="main" tabindex="-1"></main></div>
    <nav class="bottom" aria-label="Main">${mobile.map(link).join("")}${guest ? `<a href="#/login">${svg("profile")}<span>${t("login")}</span></a>` : `<button id="more">${svg("more")}<span>${t("more")}</span></button>`}</nav>`;
  const lang = (l) => () => { setLang(l); renderApp(); };
  if ($("#lang-en")) { $("#lang-en").onclick = lang("en"); $("#lang-hi").onclick = lang("hi"); }
  if ($("#more")) $("#more").onclick = () => { openModal(`<h2 style="margin-bottom:12px">${t("more")}</h2><div class="nav" onclick="closeModal()">${ORDER.slice(4).map(link).join("")}</div><div class="row" style="margin-top:14px"><button class="chip" id="m-en" aria-pressed="${S.lang === "en"}">English</button><button class="chip" id="m-hi" aria-pressed="${S.lang === "hi"}">हिन्दी</button></div>`); $("#m-en").onclick = () => { closeModal(); lang("en")(); }; $("#m-hi").onclick = () => { closeModal(); lang("hi")(); }; };
}

async function route() {
  let name = parseHash();
  if (!S.token && !GUEST_OK.includes(name)) name = "login";
  if (name === "login") { if (S.token) { location.hash = "#/home"; return; } return authView(); }
  if (!PAGES[name]) name = "home";
  shell(name);
  const main = $("#main");
  main.innerHTML = `<p class="muted">Loading...</p>`;
  try { await PAGES[name](main); } catch (e) { main.innerHTML = `<div class="card"><h2>Something went wrong</h2><p class="muted">${esc(e.message)}</p><button class="btn" onclick="route()">Try again</button></div>`; }
  window.scrollTo(0, 0);
}
function renderApp() { route(); }
window.renderApp = renderApp; window.route = route;
window.addEventListener("hashchange", route);

(async function boot() {
  document.documentElement.dataset.theme = localStorage.getItem("pcos_theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.lang = S.lang;
  if (S.token) { try { S.user = await api("/me"); setLang(S.user.lang, false); } catch (e) { S.token = null; localStorage.removeItem("pcos_token"); } }
  route();
})();

import "./style.css";
import { icon, LABEL, MEANS, RANK, GRADIENT, RAIL, type Weather } from "./icons";
import { mountMap, type Cell } from "./map";

type Project = { id: number; name: string; weather: Weather; pressure: number; note: string | null; since: string | null; today: boolean; trail: { day: string; weather: Weather }[] };
type Update = { id: number; author: string; body: string; weather: Weather; pressure: number; summary: string; shipped: string | null; learned: string | null; created_at: string; project: string | null };
type Region = { project: string; weather: Weather; line: string; watch: string | null };
type Forecast = { day: string; headline: string; body: { headline: string; outlook: string; regions: Region[] }; created_at: string };
type Team = { id: number; slug: string; name: string; is_demo: boolean };
type TodayData = { team: Team; day: string; projects: Project[]; updates: Update[]; forecast: Forecast | null };
type Report = { title: string; summary: string; seasons: { name: string; months: string; text: string }[]; closing: string };
type YearData = {
  team: Team; year: number; days: { day: string; weather: Weather }[]; months: Record<Weather, number>[];
  stats: { workingDays: number; stormDays: number; clearStreakDays: number; clearStreakEnded: string; stormiestMonth: number; sunniestMonth: number; shippedCount: number };
  shipped: { day: string; project: string; what: string }[]; lessons: { day: string; project: string; lesson: string }[]; report: Report | null;
};

const app = document.getElementById("app")!;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEATHERS: Weather[] = ["sunny", "cloudy", "fog", "rain", "storm"];
let cleanup: (() => void) | null = null;

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const niceDay = (iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", opts);
const ago = (iso: string) => {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "yesterday" : `${d} days ago`;
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const data = await res.json().catch(() => ({ error: "The server sent something unexpected." }));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data as T;
}

function myTeams(): { slug: string; name: string }[] { try { return JSON.parse(localStorage.getItem("isobar:teams") || "[]"); } catch { return []; } }
function rememberTeam(slug: string, name: string) {
  const list = myTeams().filter((t) => t.slug !== slug);
  localStorage.setItem("isobar:teams", JSON.stringify([{ slug, name }, ...list].slice(0, 8)));
}

function go(path: string) { history.pushState(null, "", path); route(); }
document.addEventListener("click", (e) => {
  const a = (e.target as HTMLElement).closest("a[data-go]") as HTMLAnchorElement | null;
  if (a && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go(a.getAttribute("href")!); }
});
addEventListener("popstate", () => route());

function toast(msg: string) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.append(t);
  setTimeout(() => t.classList.add("out"), 2600);
  setTimeout(() => t.remove(), 3100);
}

function shell(slug: string | null, active: "today" | "year" | "new", inner: string) {
  const link = (href: string, key: string, label: string, svg: string) =>
    `<a data-go href="${href}" class="rail-btn ${active === key ? "on" : ""}" aria-label="${label}" title="${label}">${svg}</a>`;
  return `
  <div class="shell">
    <nav class="rail" aria-label="Main">
      <a data-go href="/" class="mark" aria-label="Isobar home">${markSvg()}</a>
      ${slug ? link(`/t/${slug}`, "today", "Today's weather", RAIL.today) + link(`/t/${slug}/year`, "year", "Your year in weather", RAIL.year) : ""}
      ${link("/new", "new", "Start a team", RAIL.plus)}
    </nav>
    <main class="main">${inner}</main>
  </div>`;
}

function markSvg() {
  return `<svg viewBox="0 0 32 32" width="30" height="30" fill="none" stroke-width="1.6"><circle cx="16" cy="16" r="4" stroke="#a99bff"/><circle cx="16" cy="16" r="8.5" stroke="#a99bff" opacity=".7"/><path d="M4 16c0-7 5.5-12 12-12 7.5 0 12 5.5 12 11" stroke="#a99bff" opacity=".45"/><path d="M28 17c0 6-5 11-12 11-5 0-9-3-11-7" stroke="#a99bff" opacity=".3"/></svg>`;
}

/* ---------- Home ---------- */
function home() {
  const mine = myTeams();
  app.innerHTML = `
  <div class="home">
    <canvas class="home-map" aria-hidden="true"></canvas>
    <header class="home-top">
      <a data-go href="/" class="brand">${markSvg()}<span>Isobar</span></a>
      <a data-go href="/new" class="btn ghost">Start a team</a>
    </header>
    <section class="home-hero">
      <p class="eyebrow">Your team's weather, every morning</p>
      <h1>Know where the storms are<br/>before standup starts.</h1>
      <p class="lede">Everyone drops a quick update, typed or spoken. Isobar reads each one as weather and writes the team a morning forecast: storms where things are broken, fog where you're waiting on someone, sun where work shipped. It remembers every day, so in December you get your whole year in weather.</p>
      <div class="cta">
        <a data-go href="/t/demo" class="btn primary">Open the demo team</a>
        <a data-go href="/new" class="btn">Start your own team</a>
      </div>
      ${mine.length ? `<div class="mine"><span>Your teams</span>${mine.map((t) => `<a data-go href="/t/${esc(t.slug)}">${esc(t.name)}</a>`).join("")}</div>` : ""}
    </section>
    <section class="legend-row" aria-label="What the weather means">
      ${WEATHERS.map((w) => `<div class="legend-card">${icon(w, 52)}<strong>${LABEL[w]}</strong><span>${MEANS[w]}</span></div>`).join("")}
    </section>
    <footer class="home-foot">Built on Netlify: AI Gateway reads the weather, Netlify Database remembers the year.</footer>
  </div>`;
  const cv = app.querySelector<HTMLCanvasElement>(".home-map")!;
  cleanup = mountMap(cv, [
    { name: "", weather: "storm", pressure: 86 }, { name: "", weather: "sunny", pressure: 16 },
    { name: "", weather: "fog", pressure: 52 }, { name: "", weather: "rain", pressure: 66 }, { name: "", weather: "cloudy", pressure: 38 },
  ], { labels: false });
  document.title = "Isobar";
}

/* ---------- New team ---------- */
function newTeam() {
  app.innerHTML = shell(null, "new", `
    <section class="panel new-team">
      <p class="eyebrow">Start a team</p>
      <h1>Set up your weather map</h1>
      <p class="muted">Each project becomes a region on the map. You can name them after products, clients or squads.</p>
      <form id="nt" class="stack">
        <label>Team name<input name="name" maxlength="60" required placeholder="e.g. Lagos Growth Squad" autocomplete="off"/></label>
        <label>Projects <span class="hint">one per line, up to 8</span><textarea name="projects" rows="5" required placeholder="Checkout&#10;Mobile app&#10;Website"></textarea></label>
        <button class="btn primary" type="submit">Create the map</button>
        <p class="form-msg" role="alert"></p>
      </form>
      <p class="muted small">Anyone with your team's link can read and post. There are no accounts, so keep the link inside the team.</p>
    </section>`);
  const form = app.querySelector<HTMLFormElement>("#nt")!;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const btn = form.querySelector("button")!;
    btn.disabled = true; btn.textContent = "Creating…";
    try {
      const name = String(fd.get("name"));
      const { slug } = await api<{ slug: string }>("/api/teams", { method: "POST", body: JSON.stringify({ name, projects: String(fd.get("projects")).split(/\n|,/) }) });
      rememberTeam(slug, name);
      go(`/t/${slug}`);
    } catch (err) {
      form.querySelector(".form-msg")!.textContent = (err as Error).message;
      btn.disabled = false; btn.textContent = "Create the map";
    }
  });
  document.title = "Start a team · Isobar";
}

/* ---------- Today ---------- */
function teamWeather(ps: Project[]): Weather {
  return ps.reduce<Weather>((w, p) => (RANK[p.weather] > RANK[w] ? p.weather : w), "sunny");
}

function weekStrip(ps: Project[]) {
  const by = new Map<string, Weather>();
  for (const p of ps) for (const d of p.trail) if (!by.has(d.day) || RANK[d.weather] > RANK[by.get(d.day)!]) by.set(d.day, d.weather);
  return [...by.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-7);
}

async function today(slug: string) {
  app.innerHTML = shell(slug, "today", `<div class="loading">Reading the skies…</div>`);
  let data: TodayData;
  try { data = await api<TodayData>(`/api/teams/${slug}?day=${localDay()}`); }
  catch (e) { app.querySelector(".main")!.innerHTML = `<div class="panel empty"><h2>${esc((e as Error).message)}</h2><a data-go class="btn" href="/">Go home</a></div>`; return; }
  if (!data.team.is_demo) rememberTeam(data.team.slug, data.team.name);
  renderToday(data);
  // Write this morning's forecast if there isn't one yet and there is weather to forecast.
  if (data.forecast?.day !== data.day && data.projects.some((p) => p.since)) writeForecast(data, true);
}

function renderToday(d: TodayData) {
  cleanup?.(); cleanup = null;
  const tw = teamWeather(d.projects);
  const avg = d.projects.length ? Math.round(d.projects.reduce((s, p) => s + p.pressure, 0) / d.projects.length) : 0;
  const worst = [...d.projects].sort((a, b) => b.pressure - a.pressure)[0];
  const [g1, g2] = GRADIENT[tw];
  const regions = new Map((d.forecast?.body.regions ?? []).map((r) => [r.project, r]));
  const week = weekStrip(d.projects);
  const fresh = d.forecast?.day === d.day;
  const author = localStorage.getItem("isobar:author") || "";

  app.innerHTML = shell(d.team.slug, "today", `
    <header class="top">
      <div>
        <p class="eyebrow">${esc(niceDay(d.day))}</p>
        <h1 class="team-name">${esc(d.team.name)}</h1>
      </div>
      <div class="top-actions">
        ${d.team.is_demo ? `<span class="chip demo" title="A made-up team with a year of made-up history, so you can see Isobar working. You can post to it.">Demo team · made-up data</span>` : ""}
        <button class="btn ghost small" id="share">${RAIL.link}<span>Copy team link</span></button>
      </div>
    </header>

    <div class="grid">
      <section class="hero-card" style="--g1:${g1};--g2:${g2}" aria-label="Team weather now">
        <div class="hero-icon">${icon(tw, 150)}</div>
        <div class="hero-read">
          <span class="hero-num">${avg}</span><span class="hero-unit">pressure</span>
        </div>
        <p class="hero-word">${LABEL[tw]}</p>
        <p class="hero-sub">${worst ? `Highest over <strong>${esc(worst.name)}</strong> at ${worst.pressure}` : "No projects yet"}</p>
        <div class="hero-tag">${d.projects.filter((p) => p.weather === "storm" || p.weather === "rain").length} of ${d.projects.length} projects in rain or storm</div>
      </section>

      <section class="panel forecast" aria-label="Morning forecast">
        <div class="panel-head">
          <h2>Morning forecast</h2>
          <button class="btn ghost small" id="refc" ${d.projects.some((p) => p.since) ? "" : "disabled"}>${RAIL.refresh}<span>${fresh ? "Rewrite" : "Write today's"}</span></button>
        </div>
        ${d.forecast ? `
          <p class="fc-head">${esc(d.forecast.headline)}</p>
          <p class="fc-body">${esc(d.forecast.body.outlook)}</p>
          <p class="fc-meta">${fresh ? `Written ${ago(d.forecast.created_at)}` : `From ${esc(niceDay(d.forecast.day, { weekday: "long", day: "numeric", month: "short" }))}. Today's is on its way.`} · AI Gateway</p>
        ` : `<p class="fc-head muted">No forecast yet.</p><p class="fc-body muted">Post the first update below and Isobar will write one.</p>`}
        ${(d.forecast?.body.regions ?? []).filter((r) => r.watch).length ? `
          <div class="watch"><span class="label">Help first</span>${d.forecast!.body.regions.filter((r) => r.watch).map((r) => `<div class="watch-item">${icon(r.weather, 26, false)}<span><strong>${esc(r.project)}</strong> ${esc(r.watch)}</span></div>`).join("")}</div>` : ""}
      </section>

      <section class="panel map-panel" aria-label="Isobar map">
        <div class="panel-head">
          <h2>Isobar map</h2>
          <span class="muted small">Each project is a pressure system. Tighter rings, more pressure.</span>
        </div>
        <canvas class="map" role="img" aria-label="${esc(d.projects.map((p) => `${p.name}: ${LABEL[p.weather]}, pressure ${p.pressure}`).join("; "))}"></canvas>
        <div class="scale"><span>Calm</span><i></i><span>Severe</span></div>
      </section>

      <section class="panel regions" aria-label="Projects">
        <div class="panel-head"><h2>Projects</h2><span class="muted small">${d.projects.length}</span></div>
        ${d.projects.map((p) => {
          const r = regions.get(p.name);
          return `<article class="region">
            <div class="region-top">
              <div><p class="region-name">${esc(p.name)}</p><p class="region-w">${LABEL[p.weather]}${p.since && !p.today ? ` <span class="muted">· since ${esc(niceDay(p.since, { weekday: "short" }))}</span>` : ""}</p></div>
              ${icon(p.weather, 44)}
            </div>
            <p class="region-line">${esc(r?.line ?? p.note ?? "No updates yet.")}</p>
            <div class="bar" role="meter" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.pressure}" aria-label="${esc(p.name)} pressure"><i style="width:${p.pressure}%;--c:${GRADIENT[p.weather][0]}"></i><b>${p.pressure}</b></div>
          </article>`;
        }).join("")}
      </section>

      <section class="panel week" aria-label="Last working days">
        <div class="panel-head"><h2>This week</h2><a data-go class="link small" href="/t/${esc(d.team.slug)}/year">See your year →</a></div>
        <div class="tiles">
          ${week.length ? week.map(([day, w], i) => `<div class="tile ${i === week.length - 1 ? "now" : ""}" style="--g1:${GRADIENT[w][0]};--g2:${GRADIENT[w][1]}"><span>${esc(niceDay(day, { weekday: "short" }))}</span>${icon(w, 44)}<strong>${esc(niceDay(day, { day: "numeric" }))}</strong></div>`).join("") : `<p class="muted">Days appear here as the team posts.</p>`}
        </div>
      </section>

      <section class="panel post" aria-label="Post an update">
        <div class="panel-head"><h2>How's it going?</h2><span class="muted small">AI reads it as weather</span></div>
        <form id="up" class="composer">
          <input name="author" class="who" placeholder="Your name" maxlength="40" value="${esc(author)}" aria-label="Your name" required/>
          <textarea name="text" rows="3" maxlength="1200" placeholder="e.g. Payments still failing for some cards, waiting on the bank. Two customers emailed." aria-label="Your update" required></textarea>
          <div class="composer-row">
            <span class="hint">Say what you shipped, what's stuck, and what you learned.</span>
            <button type="button" class="btn ghost small mic" id="mic" hidden>${RAIL.mic}<span>Voice</span></button>
            <button class="send" type="submit" aria-label="Post update">${RAIL.send}</button>
          </div>
          <p class="form-msg" role="alert"></p>
        </form>
        <div class="feed">
          ${d.updates.length ? d.updates.map(feedItem).join("") : `<p class="muted">No updates yet. Be the first.</p>`}
        </div>
      </section>
    </div>`);

  const cells: Cell[] = d.projects.map((p) => ({ name: p.name, weather: p.weather, pressure: p.pressure }));
  cleanup = mountMap(app.querySelector<HTMLCanvasElement>(".map")!, cells);

  app.querySelector("#share")!.addEventListener("click", async () => {
    await navigator.clipboard.writeText(location.origin + `/t/${d.team.slug}`).catch(() => {});
    toast("Team link copied");
  });
  app.querySelector("#refc")!.addEventListener("click", () => writeForecast(d, false));
  wireComposer(d);
  document.title = `${d.team.name} · Isobar`;
}

function feedItem(u: Update) {
  return `<article class="feed-item">
    ${icon(u.weather, 34)}
    <div>
      <p class="feed-sum">${esc(u.summary)}</p>
      <p class="feed-body">“${esc(u.body)}”</p>
      <p class="feed-meta"><strong>${esc(u.author)}</strong>${u.project ? ` · ${esc(u.project)}` : ""} · ${ago(u.created_at)}${u.shipped ? ` · <span class="tag sun">Shipped: ${esc(u.shipped)}</span>` : ""}${u.learned ? ` · <span class="tag learn">Lesson saved</span>` : ""}</p>
    </div>
  </article>`;
}

async function writeForecast(d: TodayData, auto: boolean) {
  const btn = app.querySelector<HTMLButtonElement>("#refc");
  const box = app.querySelector(".forecast");
  if (btn) { btn.disabled = true; btn.querySelector("span")!.textContent = "Writing…"; }
  box?.classList.add("writing");
  try {
    const f = await api<Forecast>(`/api/teams/${d.team.slug}/forecast`, { method: "POST", body: JSON.stringify({ day: d.day }) });
    d.forecast = f;
    renderToday(d);
  } catch (e) {
    if (!auto) toast((e as Error).message);
    if (btn) { btn.disabled = false; btn.querySelector("span")!.textContent = "Write today's"; }
    box?.classList.remove("writing");
  }
}

function wireComposer(d: TodayData) {
  const form = app.querySelector<HTMLFormElement>("#up")!;
  const ta = form.querySelector("textarea")!;
  const msg = form.querySelector(".form-msg")!;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const author = String(fd.get("author")).trim();
    localStorage.setItem("isobar:author", author);
    const btn = form.querySelector<HTMLButtonElement>(".send")!;
    btn.disabled = true; form.classList.add("busy"); msg.textContent = "";
    try {
      const r = await api<Update & { project: string | null }>(`/api/teams/${d.team.slug}/updates`, {
        method: "POST", body: JSON.stringify({ author, text: fd.get("text"), day: d.day }),
      });
      toast(`${LABEL[r.weather]}${r.project ? ` over ${r.project}` : ""}`);
      const fresh = await api<TodayData>(`/api/teams/${d.team.slug}?day=${d.day}`);
      renderToday(fresh);
      writeForecast(fresh, true);
    } catch (err) {
      msg.textContent = (err as Error).message;
      btn.disabled = false; form.classList.remove("busy");
    }
  });

  // Voice notes, where the browser supports speech recognition (Chrome, Edge, Safari).
  const SR = (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition
    || (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
  const mic = form.querySelector<HTMLButtonElement>("#mic")!;
  if (!SR) return;
  mic.hidden = false;
  let rec: any = null;
  mic.addEventListener("click", () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = navigator.language || "en-GB";
    rec.interimResults = true; rec.continuous = true;
    const before = ta.value ? ta.value.trimEnd() + " " : "";
    rec.onresult = (ev: any) => { ta.value = before + Array.from(ev.results).map((r: any) => r[0].transcript).join(""); };
    rec.onend = () => { rec = null; mic.classList.remove("on"); mic.querySelector("span")!.textContent = "Voice"; };
    rec.onerror = () => { msg.textContent = "Couldn't hear that. Check the microphone permission and try again."; };
    rec.start();
    mic.classList.add("on"); mic.querySelector("span")!.textContent = "Listening… tap to stop";
  });
}

/* ---------- Year ---------- */
async function year(slug: string) {
  app.innerHTML = shell(slug, "year", `<div class="loading">Reading the whole year… the climate report takes a few seconds.</div>`);
  let y: YearData;
  try { y = await api<YearData>(`/api/teams/${slug}/year?year=${new Date().getFullYear()}`); }
  catch (e) { app.querySelector(".main")!.innerHTML = `<div class="panel empty"><h2>${esc((e as Error).message)}</h2></div>`; return; }
  const s = y.stats;
  const max = Math.max(1, ...y.months.map((m) => WEATHERS.reduce((a, w) => a + m[w], 0)));

  app.querySelector(".main")!.innerHTML = `
    <header class="top">
      <div><p class="eyebrow">${y.year} in weather</p><h1 class="team-name">${esc(y.team.name)}</h1></div>
      <div class="top-actions">${y.team.is_demo ? `<span class="chip demo">Demo team · made-up data</span>` : ""}</div>
    </header>
    ${!y.days.length ? `<section class="panel empty"><h2>Your year fills in as you post.</h2><p class="muted">Every update is kept. After a few weeks this page shows your stormiest month, your longest clear run, what you shipped and what the storms taught you.</p><a data-go class="btn" href="/t/${esc(slug)}">Back to today</a></section>` : `
    ${replay(y)}
    <section class="climate" aria-label="Climate report">
      <p class="eyebrow">Climate report · written by AI from ${s.workingDays} days of weather</p>
      <h2 class="climate-title">${esc(y.report?.title ?? "Your year in weather")}</h2>
      <p class="climate-sum">${esc(y.report?.summary ?? "")}</p>
    </section>

    <section class="stats" aria-label="The year in numbers">
      <div class="stat"><span class="label">Storm days</span><strong>${s.stormDays}</strong><span class="muted">of ${s.workingDays} working days</span></div>
      <div class="stat"><span class="label">Longest clear run</span><strong>${s.clearStreakDays}<small> days</small></strong><span class="muted">ended ${esc(niceDay(s.clearStreakEnded, { day: "numeric", month: "short" }))}</span></div>
      <div class="stat"><span class="label">Stormiest month</span><strong>${s.stormDays ? MONTHS_LONG[s.stormiestMonth - 1] : "None yet"}</strong><span class="muted">${s.stormDays ? `${y.months[s.stormiestMonth - 1].storm} storm days` : "no storms so far"}</span></div>
      <div class="stat"><span class="label">Things shipped</span><strong>${s.shippedCount}</strong><span class="muted">sunniest: ${MONTHS_LONG[s.sunniestMonth - 1]}</span></div>
    </section>

    <section class="panel cal-panel" aria-label="Every day of the year">
      <div class="panel-head"><h2>Every working day</h2><div class="key">${WEATHERS.map((w) => `<span><i class="k-${w}"></i>${LABEL[w]}</span>`).join("")}</div></div>
      <div class="cal">${calendar(y)}</div>
    </section>

    <section class="panel bars-panel" aria-label="Weather by month">
      <div class="panel-head"><h2>Month by month</h2><span class="muted small">working days by weather</span></div>
      <div class="bars">${y.months.map((m, i) => `<div class="col" title="${MONTHS_LONG[i]}: ${WEATHERS.map((w) => `${m[w]} ${LABEL[w].toLowerCase()}`).join(", ")}">
        <div class="stack-bar" style="height:${(WEATHERS.reduce((a, w) => a + m[w], 0) / max) * 100}%">${[...WEATHERS].reverse().map((w) => m[w] ? `<i class="k-${w}" style="flex:${m[w]}"></i>` : "").join("")}</div>
        <span>${MONTHS[i]}</span></div>`).join("")}</div>
    </section>

    ${y.report?.seasons?.length ? `<section class="seasons" aria-label="Seasons">${y.report.seasons.map((x) => `<article class="panel season"><p class="eyebrow">${esc(x.months)}</p><h3>${esc(x.name)}</h3><p>${esc(x.text)}</p></article>`).join("")}</section>` : ""}

    <div class="two">
      <section class="panel" aria-label="What shipped">
        <div class="panel-head"><h2>The sunny days</h2><span class="muted small">what you shipped</span></div>
        <ol class="timeline">${y.shipped.map((x) => `<li>${icon("sunny", 28, false)}<div><strong>${esc(x.what)}</strong><span>${esc(x.project)} · ${esc(niceDay(x.day, { day: "numeric", month: "short" }))}</span></div></li>`).join("") || `<li class="muted">Nothing marked as shipped yet.</li>`}</ol>
      </section>
      <section class="panel" aria-label="Lessons">
        <div class="panel-head"><h2>What the storms taught you</h2></div>
        <ol class="timeline lessons">${y.lessons.map((x) => `<li>${icon("storm", 28, false)}<div><strong>${esc(x.lesson)}</strong><span>${esc(x.project)} · ${esc(niceDay(x.day, { day: "numeric", month: "short" }))}</span></div></li>`).join("") || `<li class="muted">Lessons appear when someone says what they learned.</li>`}</ol>
      </section>
    </div>
    ${y.report?.closing ? `<p class="closing">${esc(y.report.closing)}</p>` : ""}
    `}`;
  if (y.days.length) wireReplay();
  document.title = `${y.year} in weather · ${y.team.name} · Isobar`;
}

/* ---------- Replay: the year as a deck of month cards you can play through ---------- */
type Slide = { kicker: string; title: string; weather: Weather; big: string; small: string; caption: string };

function slides(y: YearData): Slide[] {
  const out: Slide[] = [];
  const lastMonth = Math.max(...y.days.map((d) => Number(d.day.slice(5, 7))));
  for (let m = 0; m < lastMonth; m++) {
    const c = y.months[m];
    const total = WEATHERS.reduce((a, w) => a + c[w], 0);
    if (!total) continue;
    // The month's weather: storms win if there were several, otherwise the most common kind.
    const w: Weather = c.storm >= 5 ? "storm" : WEATHERS.reduce((b, x) => (c[x] > c[b] ? x : b), "sunny" as Weather);
    const shipped = y.shipped.filter((x) => Number(x.day.slice(5, 7)) === m + 1);
    const lesson = y.lessons.find((x) => Number(x.day.slice(5, 7)) === m + 1);
    const big = w === "storm" ? `${c.storm}` : w === "sunny" ? `${c.sunny}` : `${c[w]}`;
    const small = ({ sunny: "clear days", cloudy: "cloudy days", fog: "foggy days", rain: "rainy days", storm: "storm days" } as Record<Weather, string>)[w];
    const bits = [
      shipped.length ? `Shipped: ${shipped.map((x) => x.what).join(", ")}.` : "",
      lesson ? `Learned: ${lesson.lesson}` : "",
    ].filter(Boolean);
    out.push({ kicker: MONTHS_LONG[m], title: LABEL[w], weather: w, big, small, caption: bits.join(" ") || `${total} working days, mostly ${({ sunny: "clear skies", cloudy: "cloud", fog: "fog", rain: "rain", storm: "storms" } as Record<Weather, string>)[w]}.` });
  }
  out.push({
    kicker: `Your ${y.year}`, title: y.report?.title ?? "Your year in weather", weather: "sunny",
    big: String(y.stats.shippedCount), small: "things shipped",
    caption: y.report?.closing ?? `${y.stats.stormDays} storm days, a ${y.stats.clearStreakDays}-day clear run, and ${y.stats.shippedCount} things shipped.`,
  });
  return out;
}

let deck: Slide[] = [];
function replay(y: YearData) {
  if (!y.days.length) return "";
  deck = slides(y);
  return `
  <section class="replay" aria-label="Replay your year" aria-roledescription="carousel">
    <p class="replay-kicker">Replay your ${y.year}</p>
    <div class="deck" tabindex="0" aria-live="polite">
      ${deck.map((d, i) => `
        <button class="card" data-i="${i}" style="--g1:${GRADIENT[d.weather][0]};--g2:${GRADIENT[d.weather][1]}" aria-label="${esc(d.kicker)}: ${esc(d.title)}">
          <span class="card-k">${esc(d.kicker)}</span>
          <span class="card-icon">${icon(d.weather, 92)}</span>
          <span class="card-big">${esc(d.big)}<small>${esc(d.small)}</small></span>
          <span class="card-t">${esc(d.title)}</span>
        </button>`).join("")}
    </div>
    <p class="replay-cap"></p>
    <div class="player" role="group" aria-label="Replay controls">
      <button class="pbtn" data-act="prev" aria-label="Previous month"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M11 6v12L3 12zM21 6v12l-8-6z"/></svg></button>
      <button class="pbtn play" data-act="play" aria-label="Play"><svg class="i-play" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M7 5v14l12-7z"/></svg><svg class="i-pause" viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>
      <button class="pbtn" data-act="next" aria-label="Next month"><svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M13 6v12l8-6zM3 6v12l8-6z"/></svg></button>
      <div class="now">
        <span class="now-icon"></span>
        <span class="now-text"><strong></strong><span></span></span>
        <span class="now-bar"><i></i></span>
      </div>
      <span class="count"></span>
    </div>
  </section>`;
}

function wireReplay() {
  const root = app.querySelector<HTMLElement>(".replay");
  if (!root) return;
  const cards = [...root.querySelectorAll<HTMLElement>(".card")];
  const cap = root.querySelector(".replay-cap")!;
  const bar = root.querySelector<HTMLElement>(".now-bar i")!;
  const playBtn = root.querySelector<HTMLButtonElement>(".play")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STEP = 3800;
  let cur = 0, timer = 0, start = 0, raf = 0, playing = false;

  function show(i: number) {
    cur = (i + deck.length) % deck.length;
    cards.forEach((c, j) => {
      const o = j - cur, a = Math.abs(o);
      c.style.setProperty("--o", String(o));
      c.style.setProperty("--a", String(a));
      c.classList.toggle("on", o === 0);
      c.classList.toggle("far", a > 3);
      c.tabIndex = o === 0 ? 0 : -1;
    });
    const d = deck[cur];
    cap.textContent = d.caption;
    root!.style.setProperty("--g1", GRADIENT[d.weather][0]);
    root!.style.setProperty("--g2", GRADIENT[d.weather][1]);
    root!.querySelector(".now-icon")!.innerHTML = icon(d.weather, 30, false);
    root!.querySelector(".now-text strong")!.textContent = d.kicker;
    root!.querySelector(".now-text span")!.textContent = d.title;
    root!.querySelector(".count")!.textContent = `${cur + 1} / ${deck.length}`;
    start = performance.now();
  }
  function tick(t: number) {
    if (!playing) return;
    const p = Math.min(1, (t - start) / STEP);
    bar.style.width = `${p * 100}%`;
    if (p >= 1) { if (cur === deck.length - 1) return stop(); show(cur + 1); }
    raf = requestAnimationFrame(tick);
  }
  function play() { playing = true; playBtn.classList.add("on"); playBtn.setAttribute("aria-label", "Pause"); if (cur === deck.length - 1) show(0); start = performance.now(); raf = requestAnimationFrame(tick); }
  function stop() { playing = false; playBtn.classList.remove("on"); playBtn.setAttribute("aria-label", "Play"); cancelAnimationFrame(raf); clearTimeout(timer); bar.style.width = "0%"; }

  root.addEventListener("click", (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (!b) return;
    if (b.dataset.i) { stop(); show(Number(b.dataset.i)); return; }
    const act = b.dataset.act;
    if (act === "play") playing ? stop() : play();
    if (act === "next") { show(cur + 1); }
    if (act === "prev") { show(cur - 1); }
  });
  root.querySelector(".deck")!.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (k === "ArrowRight") { stop(); show(cur + 1); }
    if (k === "ArrowLeft") { stop(); show(cur - 1); }
  });
  // Swipe on phones.
  let sx = 0;
  root.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; }, { passive: true });
  root.addEventListener("touchend", (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) { stop(); show(cur + (dx < 0 ? 1 : -1)); } });

  show(0);
  const prevCleanup = cleanup;
  cleanup = () => { stop(); prevCleanup?.(); };
  // Start playing when the deck scrolls into view (not for people who ask for less motion).
  if (!still) {
    const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { play(); io.disconnect(); } }, { threshold: 0.6 });
    io.observe(root);
  }
}

function calendar(y: YearData) {
  const by = new Map(y.days.map((d) => [d.day, d.weather]));
  const out: string[] = [];
  for (let m = 0; m < 12; m++) {
    const first = new Date(y.year, m, 1), last = new Date(y.year, m + 1, 0);
    const cells: string[] = [];
    // Pad so the first column lines up with Monday.
    const wd1 = (first.getDay() + 6) % 7; // Monday = 0
    const pad = wd1 >= 5 ? 0 : wd1;      // a month starting on a weekend begins on the next Monday
    for (let i = 0; i < pad; i++) cells.push(`<i class="pad"></i>`);
    for (let day = 1; day <= last.getDate(); day++) {
      const dt = new Date(y.year, m, day);
      const wd = dt.getDay();
      if (wd === 0 || wd === 6) continue;
      const iso = `${y.year}-${String(m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const w = by.get(iso);
      cells.push(`<i class="${w ? `k-${w}` : "none"}" title="${esc(niceDay(iso, { weekday: "short", day: "numeric", month: "short" }))}${w ? `: ${LABEL[w]}` : ""}"></i>`);
    }
    out.push(`<div class="cal-m"><span>${MONTHS[m]}</span><div class="cal-g">${cells.join("")}</div></div>`);
  }
  return out.join("");
}

/* ---------- Router ---------- */
function route() {
  cleanup?.(); cleanup = null;
  scrollTo(0, 0);
  const p = location.pathname.replace(/\/+$/, "");
  const m = p.match(/^\/t\/([a-z0-9-]{2,40})(\/year)?$/);
  if (m) return m[2] ? year(m[1]) : today(m[1]);
  if (p === "/new") return newTeam();
  return home();
}
route();

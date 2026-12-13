// Isobar's API. One function, routed by path:
//   POST /api/teams                       create a team {name, projects[]}
//   GET  /api/teams/:slug?day=YYYY-MM-DD  today's map: projects, their weather, recent updates, today's forecast
//   POST /api/teams/:slug/updates         drop an update {author, text, day} -> AI reads the weather -> saved
//   POST /api/teams/:slug/forecast        write (or rewrite) this morning's forecast {day}
//   GET  /api/teams/:slug/year?year=2026  the year in weather + the AI climate report
import type { Config, Context } from "@netlify/functions";
import { getDatabase } from "@netlify/database";
import { readUpdate, writeForecast, writeClimate, type Weather, type ProjectToday } from "../../lib/ai.mts";

const db = getDatabase();
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const fail = (msg: string, status = 400) => json({ error: msg }, status);
const RANK: Record<Weather, number> = { sunny: 0, cloudy: 1, fog: 2, rain: 3, storm: 4 };

// A site-wide daily cap on AI calls, so a busy day can never use up the plan's credits.
const AI_PER_DAY = 20;
const RESTING = "The weather desk has done its readings for today. Your update was not saved. Please try again tomorrow.";
async function aiBudgetLeft() {
  const [{ n }] = await db.sql`SELECT
    (SELECT count(*) FROM updates WHERE created_at > date_trunc('day', now()))::int +
    (SELECT count(*) FROM forecasts WHERE created_at > date_trunc('day', now()))::int +
    (SELECT count(*) FROM climate_reports WHERE created_at > date_trunc('day', now()))::int AS n`;
  return AI_PER_DAY - n;
}

async function hash(s: string) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("isobar:" + s));
  return [...new Uint8Array(b)].slice(0, 12).map((x) => x.toString(16).padStart(2, "0")).join("");
}

// The client sends its local date so "today" matches the team's morning. Accept it only within a day of UTC.
function dayOf(v: string | null | undefined) {
  const utc = new Date();
  if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const diff = Math.abs(Date.parse(v + "T12:00:00Z") - utc.getTime()) / 864e5;
    if (diff <= 1.6) return v;
  }
  return utc.toISOString().slice(0, 10);
}

async function team(slug: string) {
  const [t] = await db.sql`SELECT id, slug, name, is_demo FROM teams WHERE slug = ${slug}`;
  return t as { id: number; slug: string; name: string; is_demo: boolean } | undefined;
}

// Each project's weather today: today's row if there is one, otherwise the last known day (weather carries over).
async function mapFor(teamId: number, day: string) {
  const [projects, days] = (await Promise.all([
    db.sql`SELECT id, name FROM projects WHERE team_id = ${teamId} ORDER BY position, id`,
    db.sql`
    SELECT project_id, day::text AS day, weather, pressure, note, shipped, learned FROM project_days
    WHERE team_id = ${teamId} AND day <= ${day}::date AND day > ${day}::date - 21 ORDER BY day`,
  ])) as [{ id: number; name: string }[], unknown[]];
  const typedDays = days as { project_id: number; day: string; weather: Weather; pressure: number; note: string | null; shipped: string | null; learned: string | null }[];
  return projects.map((p) => {
    const mine = typedDays.filter((d) => d.project_id === p.id);
    const last = mine[mine.length - 1];
    return { id: p.id, name: p.name, weather: (last?.weather ?? "cloudy") as Weather, pressure: last?.pressure ?? 35, note: last?.note ?? null,
      since: last?.day ?? null, today: last?.day === day, trail: mine.slice(-7).map((d) => ({ day: d.day, weather: d.weather })) };
  });
}

async function getTeam(slug: string, url: URL) {
  const t = await team(slug);
  if (!t) return fail("No team here. Check the link.", 404);
  const day = dayOf(url.searchParams.get("day"));
  // Independent reads run together, so the page waits for one round trip, not four.
  const [projects, updates, [forecast]] = await Promise.all([
    mapFor(t.id, day),
    db.sql`
    SELECT u.id, u.author, u.body, u.weather, u.pressure, u.summary, u.shipped, u.learned, u.created_at, p.name AS project
    FROM updates u LEFT JOIN projects p ON p.id = u.project_id WHERE u.team_id = ${t.id} ORDER BY u.created_at DESC LIMIT 30`,
    db.sql`SELECT day::text AS day, headline, body, created_at FROM forecasts WHERE team_id = ${t.id} ORDER BY day DESC LIMIT 1`,
  ]);
  return json({ team: t, day, projects, updates, forecast: forecast ?? null });
}

async function createTeam(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { name?: string; projects?: string[] };
  const name = String(body.name ?? "").trim().slice(0, 60);
  const projects = [...new Set((body.projects ?? []).map((p) => String(p).trim().slice(0, 40)).filter(Boolean))].slice(0, 8);
  if (!name) return fail("Give your team a name.");
  if (projects.length < 1) return fail("Add at least one project.");
  const [{ n }] = await db.sql`SELECT count(*)::int AS n FROM teams WHERE created_at > now() - interval '1 hour'`;
  if (n > 200) return fail("Lots of new teams right now. Try again in a few minutes.", 429);
  const slug = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
  const [t] = await db.sql`INSERT INTO teams (slug, name) VALUES (${slug}, ${name}) RETURNING id`;
  for (const [i, p] of projects.entries()) await db.sql`INSERT INTO projects (team_id, name, position) VALUES (${t.id}, ${p}, ${i})`;
  return json({ slug }, 201);
}

async function addUpdate(slug: string, req: Request, ip: string) {
  const t = await team(slug);
  if (!t) return fail("No team here.", 404);
  const body = (await req.json().catch(() => ({}))) as { author?: string; text?: string; day?: string };
  const author = String(body.author ?? "").trim().slice(0, 40) || "Someone";
  const text = String(body.text ?? "").trim();
  if (text.length < 3) return fail("Say a little more about how it's going.");
  if (text.length > 1200) return fail("Keep it under 1,200 characters.");
  const day = dayOf(body.day);
  const ipHash = await hash(ip);
  const [{ n }] = await db.sql`SELECT count(*)::int AS n FROM updates WHERE ip_hash = ${ipHash} AND created_at > now() - interval '1 hour'`;
  if (n >= 30) return fail("That's a lot of weather for one hour. Try again a little later.", 429);

  if ((await aiBudgetLeft()) <= 0) return fail(RESTING, 429);
  const projects = (await db.sql`SELECT id, name FROM projects WHERE team_id = ${t.id} ORDER BY position, id`) as { id: number; name: string }[];
  const r = await readUpdate({ projects: projects.map((p) => p.name), author, text });
  const project = projects.find((p) => p.name.toLowerCase() === (r.project ?? "").toLowerCase()) ?? null;
  const pressure = Math.max(0, Math.min(100, Math.round(r.pressure)));
  const [u] = await db.sql`
    INSERT INTO updates (team_id, project_id, author, body, weather, pressure, summary, shipped, learned, ip_hash)
    VALUES (${t.id}, ${project?.id ?? null}, ${author}, ${text}, ${r.weather}, ${pressure}, ${r.summary}, ${r.shipped}, ${r.learned}, ${ipHash})
    RETURNING id, created_at`;
  // Today's weather for that project is the latest reading; what shipped and what was learned are kept.
  if (project) await db.sql`
    INSERT INTO project_days (project_id, team_id, day, weather, pressure, note, shipped, learned)
    VALUES (${project.id}, ${t.id}, ${day}::date, ${r.weather}, ${pressure}, ${r.summary}, ${r.shipped}, ${r.learned})
    ON CONFLICT (project_id, day) DO UPDATE SET weather = EXCLUDED.weather, pressure = EXCLUDED.pressure, note = EXCLUDED.note,
      shipped = COALESCE(EXCLUDED.shipped, project_days.shipped), learned = COALESCE(EXCLUDED.learned, project_days.learned)`;
  return json({ ...r, id: u.id, created_at: u.created_at, project: project?.name ?? null, pressure }, 201);
}

async function forecast(slug: string, req: Request) {
  const t = await team(slug);
  if (!t) return fail("No team here.", 404);
  const body = (await req.json().catch(() => ({}))) as { day?: string };
  const day = dayOf(body.day);
  // At most one forecast per team every 15 minutes, and only within the daily AI budget.
  const [recent] = await db.sql`SELECT created_at FROM forecasts WHERE team_id = ${t.id} AND day = ${day}::date AND created_at > now() - interval '15 minutes'`;
  if (recent) return fail("The forecast was written in the last 15 minutes. It will refresh after the next update.", 429);
  if ((await aiBudgetLeft()) <= 0) return fail("The weather desk has written all its forecasts for today. Back tomorrow morning.", 429);
  const map = await mapFor(t.id, day);
  const ups = (await db.sql`
    SELECT u.author, u.body, u.summary, p.name AS project FROM updates u LEFT JOIN projects p ON p.id = u.project_id
    WHERE u.team_id = ${t.id} AND u.created_at > now() - interval '3 days' ORDER BY u.created_at DESC LIMIT 25`) as { author: string; body: string; summary: string; project: string | null }[];
  const projects: ProjectToday[] = map.map((p) => ({
    project: p.name, weather: p.weather, pressure: p.pressure, trail: p.trail.map((d) => d.weather),
    recent: [p.note, ...ups.filter((u) => u.project === p.name).slice(0, 4).map((u) => `${u.author}: ${u.body}`)].filter(Boolean) as string[],
  }));
  const f = await writeForecast({ team: t.name, day, projects });
  const [row] = await db.sql`
    INSERT INTO forecasts (team_id, day, headline, body) VALUES (${t.id}, ${day}::date, ${f.headline}, ${JSON.stringify(f)}::jsonb)
    ON CONFLICT (team_id, day) DO UPDATE SET headline = EXCLUDED.headline, body = EXCLUDED.body, created_at = now()
    RETURNING day::text AS day, headline, body, created_at`;
  return json(row);
}

async function year(slug: string, url: URL) {
  const t = await team(slug);
  if (!t) return fail("No team here.", 404);
  const y = Number(url.searchParams.get("year")) || new Date().getUTCFullYear();
  const rows = (await db.sql`
    SELECT d.day::text AS day, p.name AS project, d.weather, d.pressure, d.note, d.shipped, d.learned
    FROM project_days d JOIN projects p ON p.id = d.project_id
    WHERE d.team_id = ${t.id} AND extract(year FROM d.day) = ${y} ORDER BY d.day, p.position`) as { day: string; project: string; weather: Weather; pressure: number; note: string | null; shipped: string | null; learned: string | null }[];

  // One weather per day for the whole team: the worst any project had.
  const byDay = new Map<string, Weather>();
  for (const r of rows) if (!byDay.has(r.day) || RANK[r.weather] > RANK[byDay.get(r.day)!]) byDay.set(r.day, r.weather);
  const days = [...byDay.entries()].map(([day, weather]) => ({ day, weather }));
  // Team-days per month by weather (each working day counted once, at its worst weather).
  const months = Array.from({ length: 12 }, (_, m) => {
    const c: Record<Weather, number> = { sunny: 0, cloudy: 0, fog: 0, rain: 0, storm: 0 };
    for (const d of days) if (Number(d.day.slice(5, 7)) === m + 1) c[d.weather]++;
    return c;
  });
  let best = 0, run = 0, bestEnd = "";
  for (const d of days) { run = d.weather === "storm" || d.weather === "rain" ? 0 : run + 1; if (run > best) { best = run; bestEnd = d.day; } }
  const stormiest = months.reduce((b, c, i) => (c.storm > months[b].storm ? i : b), 0);
  const sunniest = months.reduce((b, c, i) => (c.sunny > months[b].sunny ? i : b), 0);
  const shipped = rows.filter((r) => r.shipped).map((r) => ({ day: r.day, project: r.project, what: r.shipped }));
  const lessons = rows.filter((r) => r.learned).map((r) => ({ day: r.day, project: r.project, lesson: r.learned }));
  const storms = days.filter((d) => d.weather === "storm").length;
  const stats = { workingDays: days.length, stormDays: storms, clearStreakDays: best, clearStreakEnded: bestEnd,
    stormiestMonth: stormiest + 1, sunniestMonth: sunniest + 1, shippedCount: shipped.length };

  // The climate report is cached until new days are added.
  let report = null;
  const through = days.at(-1)?.day ?? null;
  if (through) {
    const [c] = await db.sql`SELECT report, data_through::text AS through FROM climate_reports WHERE team_id = ${t.id} AND year = ${y}`;
    if (c && c.through === through) report = c.report;
    else if (c && (await aiBudgetLeft()) <= 0) report = c.report; // keep the older report rather than spend past the cap
    else if (url.searchParams.get("report") !== "0" && (await aiBudgetLeft()) > 0) {
      report = await writeClimate({ team: t.name, year: y, months: months.map((c, i) => ({ month: i + 1, ...c })), shipped, lessons, stats });
      await db.sql`INSERT INTO climate_reports (team_id, year, report, data_through) VALUES (${t.id}, ${y}, ${JSON.stringify(report)}::jsonb, ${through}::date)
        ON CONFLICT (team_id, year) DO UPDATE SET report = EXCLUDED.report, data_through = EXCLUDED.data_through, created_at = now()`;
    }
  }
  return json({ team: t, year: y, days, rows, months, stats, shipped, lessons, report });
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const parts = url.pathname.replace(/^\/api\/?/, "").split("/").filter(Boolean);
  const ip = context.ip ?? "0.0.0.0";
  try {
    if (parts[0] !== "teams") return fail("Not found", 404);
    if (parts.length === 1 && req.method === "POST") return await createTeam(req);
    const slug = parts[1];
    if (!slug || !/^[a-z0-9-]{2,40}$/.test(slug)) return fail("Not found", 404);
    if (parts.length === 2 && req.method === "GET") return await getTeam(slug, url);
    if (parts[2] === "updates" && req.method === "POST") return await addUpdate(slug, req, ip);
    if (parts[2] === "forecast" && req.method === "POST") return await forecast(slug, req);
    if (parts[2] === "year" && req.method === "GET") return await year(slug, url);
    return fail("Not found", 404);
  } catch (e) {
    console.error(e);
    return fail("Something went wrong on our side. Try again in a moment.", 500);
  }
};

export const config: Config = { path: "/api/*" };

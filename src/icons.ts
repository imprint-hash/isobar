// Chunky, soft-lit weather icons drawn as SVG, so they stay sharp at any size and need no image files.
export type Weather = "sunny" | "cloudy" | "fog" | "rain" | "storm";

export const LABEL: Record<Weather, string> = {
  sunny: "Clear skies", cloudy: "Cloudy", fog: "Fog", rain: "Showers", storm: "Thunderstorms",
};
export const MEANS: Record<Weather, string> = {
  sunny: "Shipped, or going well",
  cloudy: "Steady, nothing shipped",
  fog: "Waiting on someone else",
  rain: "Slow, bugs piling up",
  storm: "Broken, or at real risk",
};
export const RANK: Record<Weather, number> = { sunny: 0, cloudy: 1, fog: 2, rain: 3, storm: 4 };
export const COLOR: Record<Weather, string> = {
  sunny: "#ffb547", cloudy: "#9aa6c4", fog: "#5fd3c2", rain: "#4fa3ff", storm: "#c45cff",
};
export const GRADIENT: Record<Weather, [string, string]> = {
  sunny: ["#ffb547", "#ff5e7e"],
  cloudy: ["#7f8fb8", "#4b5a85"],
  fog: ["#5fd3c2", "#2c7f95"],
  rain: ["#4fa3ff", "#5752e0"],
  storm: ["#b44cff", "#ff3d7f"],
};

let n = 0;

function cloud(id: string, x: number, y: number, s: number, dark = false) {
  const top = dark ? "#9aa0bd" : "#ffffff";
  const bottom = dark ? "#4d5170" : "#c9d2e6";
  return `
  <defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${y - 22 * s}" x2="0" y2="${y + 16 * s}">
    <stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
  <g class="cloud-drift"><g fill="url(#${id})" transform="translate(${x} ${y}) scale(${s})">
    <circle cx="-14" cy="0" r="13"/><circle cx="2" cy="-8" r="17"/><circle cx="18" cy="2" r="11"/>
    <rect x="-27" y="0" width="56" height="14" rx="7"/>
  </g></g>`;
}

function sun(id: string, x: number, y: number, r: number) {
  const rays = Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    const x1 = x + Math.cos(a) * (r + 5), y1 = y + Math.sin(a) * (r + 5);
    const x2 = x + Math.cos(a) * (r + 12), y2 = y + Math.sin(a) * (r + 12);
    return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`;
  }).join("");
  return `
  <defs><radialGradient id="${id}" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#fff3a6"/><stop offset=".55" stop-color="#ffcc33"/><stop offset="1" stop-color="#ff9a1f"/></radialGradient></defs>
  <g class="sun"><g class="rays" stroke="#ffc933" stroke-width="5" stroke-linecap="round">${rays}</g>
  <circle class="sun-core" cx="${x}" cy="${y}" r="${r}" fill="url(#${id})"/></g>`;
}

function drops(x: number, y: number, count: number) {
  return `<g stroke="#4fa3ff" stroke-width="5" stroke-linecap="round">${Array.from({ length: count }, (_, i) => {
    const dx = x + i * 12 - ((count - 1) * 12) / 2;
    return `<line class="drop" style="animation-delay:${(i * 0.23 + (i % 2) * 0.31).toFixed(2)}s" x1="${dx + 3}" y1="${y}" x2="${dx - 2}" y2="${y + 10}"/>`;
  }).join("")}</g>`;
}

export function icon(w: Weather, size = 48, title = true) {
  const id = `wx${++n}`;
  let body = "";
  if (w === "sunny") body = sun(id + "s", 40, 40, 17);
  if (w === "cloudy") body = sun(id + "s", 52, 26, 11) + cloud(id + "c", 36, 44, 0.95);
  if (w === "fog") body = cloud(id + "c", 40, 34, 0.9) + `<g stroke="#5fd3c2" stroke-width="4.5" stroke-linecap="round"><line class="mist" x1="16" y1="56" x2="58" y2="56"/><line class="mist two" x1="24" y1="65" x2="66" y2="65"/></g>`;
  if (w === "rain") body = cloud(id + "c", 40, 32, 0.95) + drops(40, 52, 4);
  if (w === "storm") body = cloud(id + "c", 40, 30, 0.95, true) + drops(30, 52, 2) +
    `<path class="bolt" d="M48 44 L39 58 H46 L41 72 L56 54 H48 L53 44 Z" fill="#ffd84a" stroke="#ffb800" stroke-width="1.5" stroke-linejoin="round"/>`;
  return `<svg class="wx" width="${size}" height="${size}" viewBox="0 0 80 80" role="img" aria-label="${LABEL[w]}">${title ? `<title>${LABEL[w]}</title>` : ""}${body}</svg>`;
}

// Small line icons for the side rail.
export const RAIL = {
  today: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`,
  year: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>`,
  plus: `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>`,
  link: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>`,
  mic: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>`,
  send: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg>`,
  refresh: `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>`,
};

// The isobar map. Each project is a pressure system; the field is the sum of their pressures, and the lines are
// isobars (lines of equal pressure) traced with marching squares. Tight rings = high pressure = trouble.
import { COLOR, type Weather } from "./icons";

export type Cell = { name: string; weather: Weather; pressure: number };

// Where systems sit, in 0..1 coordinates, for 1 to 8 projects.
const SPOTS = [
  [0.24, 0.38], [0.7, 0.6], [0.52, 0.26], [0.3, 0.74], [0.84, 0.28], [0.12, 0.62], [0.62, 0.84], [0.9, 0.74],
];

export function mountMap(canvas: HTMLCanvasElement, cells: Cell[], opts: { labels?: boolean; quiet?: boolean } = {}) {
  const ctx = canvas.getContext("2d")!;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let raf = 0, alive = true;
  const seeds = cells.map((_, i) => i * 1.7 + 0.4);

  function size() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(r.width * dpr));
    canvas.height = Math.max(1, Math.round(r.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w: r.width, h: r.height };
  }
  let dim = size();
  const ro = new ResizeObserver(() => { dim = size(); if (still) draw(0); });
  ro.observe(canvas);

  function centres(t: number) {
    const { w, h } = dim;
    return cells.map((c, i) => {
      const [sx, sy] = SPOTS[i % SPOTS.length];
      const s = seeds[i];
      return { ...c, x: (sx + Math.sin(t * 0.00018 + s) * 0.025) * w, y: (sy + Math.cos(t * 0.00015 + s * 1.3) * 0.035) * h };
    });
  }

  function draw(t: number) {
    const { w, h } = dim;
    ctx.clearRect(0, 0, w, h);
    const cs = centres(t);
    const sigma = Math.min(w, h) * 0.24;

    // Soft blobs, coloured by each system's weather.
    for (const c of cs) {
      const r = sigma * (0.9 + c.pressure / 110);
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      g.addColorStop(0, hex(COLOR[c.weather], 0.55));
      g.addColorStop(0.55, hex(COLOR[c.weather], 0.18));
      g.addColorStop(1, hex(COLOR[c.weather], 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, Math.PI * 2); ctx.fill();
    }

    // The field: higher pressure = taller, steeper peak.
    const step = 7;
    const cols = Math.ceil(w / step) + 1, rows = Math.ceil(h / step) + 1;
    const f = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = i * step, y = j * step;
      let v = 0;
      for (const c of cs) {
        const s = sigma * (1.25 - c.pressure / 200);
        const dx = x - c.x, dy = y - c.y;
        v += (12 + c.pressure) * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
      }
      f[j * cols + i] = v;
    }

    // Isobars with marching squares.
    ctx.lineWidth = 1;
    for (let lv = 8; lv <= 112; lv += 8) {
      ctx.strokeStyle = `rgba(236,236,245,${0.07 + Math.min(0.28, lv / 420)})`;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const a = f[j * cols + i], b = f[j * cols + i + 1], c = f[(j + 1) * cols + i + 1], d = f[(j + 1) * cols + i];
        const k = (a > lv ? 8 : 0) | (b > lv ? 4 : 0) | (c > lv ? 2 : 0) | (d > lv ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const x = i * step, y = j * step;
        const top = [x + step * ((lv - a) / (b - a)), y];
        const right = [x + step, y + step * ((lv - b) / (c - b))];
        const bottom = [x + step * ((lv - d) / (c - d)), y + step];
        const left = [x, y + step * ((lv - a) / (d - a))];
        const seg = (p: number[], q: number[]) => { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); };
        switch (k) {
          case 1: case 14: seg(left, bottom); break;
          case 2: case 13: seg(bottom, right); break;
          case 3: case 12: seg(left, right); break;
          case 4: case 11: seg(top, right); break;
          case 5: seg(left, top); seg(bottom, right); break;
          case 6: case 9: seg(top, bottom); break;
          case 7: case 8: seg(left, top); break;
          case 10: seg(left, bottom); seg(top, right); break;
        }
      }
      ctx.stroke();
    }

    if (opts.labels !== false) {
      for (const c of cs) {
        // Pressure badge, like a station reading.
        ctx.fillStyle = "rgba(14,14,20,.78)";
        ctx.strokeStyle = COLOR[c.weather];
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(c.x, c.y, 19, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#f2f2f7";
        ctx.font = "600 13px 'JetBrains Mono', monospace";
        ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(String(c.pressure), c.x, c.y + 1);
        ctx.font = "600 13px 'Figtree', sans-serif";
        ctx.fillStyle = "rgba(242,242,247,.92)";
        ctx.fillText(c.name, c.x, c.y + 34);
      }
    }
  }

  function loop(t: number) { if (!alive) return; draw(t); raf = requestAnimationFrame(loop); }
  if (still || opts.quiet) draw(0); else raf = requestAnimationFrame(loop);

  return () => { alive = false; cancelAnimationFrame(raf); ro.disconnect(); };
}

function hex(c: string, a: number) {
  const n = parseInt(c.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

// Draws one run of scripts/scenario.ps1 as an SVG chart (chart.svg in the run's
// folder): api Pods and HPA replicas, the other components, HPA CPU, and failed
// or slow requests per 5 s. Scenario actions are numbered vertical lines.
//   node loadtest/chart.mjs loadtest/results/hpa-ramp
// Inputs: samples.csv (every ~3 s), timeline.log, k6.log, result.json or summary.json.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node loadtest/chart.mjs <results folder>");
  process.exit(2);
}

const text = (file) => {
  const path = join(dir, file);
  return existsSync(path) ? readFileSync(path, "utf8").replace(/^\uFEFF/, "") : "";
};
const lines = (file) => text(file).split(/\r?\n/).filter((line) => line.trim());
const json = (file) => (text(file) ? JSON.parse(text(file)) : null);

const [header = "", ...rows] = lines("samples.csv");
const columns = header.split(",");
const samples = rows
  .map((row) => Object.fromEntries(row.split(",").map((value, i) => [columns[i], value])))
  .filter((s) => s.api_ready !== "")
  .map((s) => ({ ...s, t: Date.parse(s.time) }));
if (!samples.length) {
  console.error(`no samples in ${dir}`);
  process.exit(1);
}

const timeline = lines("timeline.log").map((line) => ({ t: Date.parse(line.slice(0, 24)), text: line.slice(26) }));
const actions = timeline.filter((e) => e.text.startsWith("action: "));
const k6Start = timeline.find((e) => e.text.startsWith("k6 started"))?.t;

// Failed and slow requests, as logged by splitly.js through k6's console.
const events = lines("k6.log").flatMap((line) => {
  try {
    const entry = JSON.parse(line);
    return entry.source === "console" && entry.msg.startsWith("{") ? [JSON.parse(entry.msg)] : [];
  } catch {
    return [];
  }
}).map((e) => ({ ...e, t: Date.parse(e.t) }));
const failed = events.filter((e) => e.status < 200 || e.status >= 400);
const slow = events.filter((e) => e.slow_ms);

const result = json("result.json") ?? json("summary.json") ?? {};
const profile = json("summary.json")?.profile;

// Same stages as profiles.ramp in splitly.js: [target requests/s, seconds].
const RAMP = { start: 10, stages: [[50, 60], [50, 120], [250, 180], [250, 240], [20, 60], [20, 60]] };
function rampTarget(sec) {
  let rate = RAMP.start;
  let t = 0;
  for (const [target, duration] of RAMP.stages) {
    if (sec <= t + duration) return rate + (target - rate) * ((sec - t) / duration);
    rate = target;
    t += duration;
  }
  return null;
}

const t0 = Math.min(samples[0].t, k6Start ?? Infinity);
const t1 = Math.max(samples.at(-1).t, ...events.map((e) => e.t));
const num = (s, key) => (s[key] === "" || s[key] === undefined ? null : Number(s[key]));
const maxOf = (values, floor) => Math.max(floor, ...values.filter((v) => v !== null && !Number.isNaN(v)));

function buckets(list, size = 5000) {
  const counts = new Map();
  for (const e of list) {
    const start = t0 + Math.floor((e.t - t0) / size) * size;
    counts.set(start, (counts.get(start) ?? 0) + 1);
  }
  return [...counts].map(([t, count]) => ({ t, count, size }));
}

const panels = [];
if (profile === "ramp" && k6Start) {
  const points = [];
  for (let t = k6Start; t <= t1; t += 5000) {
    const rate = rampTarget((t - k6Start) / 1000);
    if (rate !== null) points.push({ t, v: rate });
  }
  panels.push({ title: "k6 target rate (requests/s)", max: 260, series: [{ label: "target", color: "#0f766e", points, smooth: true }] });
}
panels.push({
  title: "api Pods",
  max: maxOf(samples.flatMap((s) => [num(s, "api_pods"), num(s, "hpa_desired")]), 4),
  series: [
    { label: "Ready", color: "#2563eb", points: samples.map((s) => ({ t: s.t, v: num(s, "api_ready") })) },
    { label: "HPA desired", color: "#7c3aed", dash: "5 3", points: samples.map((s) => ({ t: s.t, v: num(s, "hpa_desired") })) },
  ],
});
panels.push({
  title: "Other components (Ready)",
  max: 4,
  series: [
    { label: "nodes", color: "#6b7280", points: samples.map((s) => ({ t: s.t, v: num(s, "nodes_ready") })) },
    { label: "mongo", color: "#16a34a", points: samples.map((s) => ({ t: s.t, v: num(s, "mongo_ready") })) },
    { label: "web", color: "#db2777", dash: "4 3", points: samples.map((s) => ({ t: s.t, v: num(s, "web_ready") })) },
  ],
});
panels.push({
  title: "HPA CPU (% of the 100m request)",
  max: maxOf(samples.map((s) => num(s, "hpa_cpu_percent")), 100),
  guide: { v: 70, label: "target 70%" },
  series: [{ label: "CPU", color: "#ea580c", points: samples.map((s) => ({ t: s.t, v: num(s, "hpa_cpu_percent") })) }],
});
const failedBuckets = buckets(failed);
const slowBuckets = buckets(slow);
panels.push({
  title: "Requests per 5 s: failed (red), slower than 1 s (amber)",
  max: maxOf([...failedBuckets, ...slowBuckets].map((b) => b.count), 5),
  bars: [
    { color: "#f59e0b", items: slowBuckets },
    { color: "#dc2626", items: failedBuckets },
  ],
});

const W = 980;
const left = 64;
const right = 24;
const top = 56;
const panelH = 110;
const gap = 40;
const plotW = W - left - right;
const x = (t) => left + ((t - t0) / (t1 - t0 || 1)) * plotW;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const out = [];
const panelsBottom = top + panels.length * (panelH + gap);
const height = panelsBottom + 20 + actions.length * 17 + 16;

const latency = result.latency_ms ?? {};
const title = `${result.scenario ?? basename(dir)}: ${result.requests ?? "?"} requests, ${result.failed ?? "?"} failed` +
  `, p95 ${latency.p95 ?? "?"} ms, p99 ${latency.p99 ?? "?"} ms, max ${latency.max ?? "?"} ms`;
out.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${height}" viewBox="0 0 ${W} ${height}" font-family="Segoe UI, Arial, sans-serif" font-size="12">`);
out.push(`<rect width="100%" height="100%" fill="#ffffff"/>`);
out.push(`<text x="${left}" y="24" font-size="15" font-weight="600">${esc(title)}</text>`);
out.push(`<text x="${left}" y="42" fill="#6b7280">Time in minutes since the run started (${esc(new Date(t0).toISOString().slice(0, 19))}Z). Numbered lines: scenario actions.</text>`);

panels.forEach((panel, index) => {
  const y0 = top + index * (panelH + gap) + 18;
  const y = (v) => y0 + panelH - (v / panel.max) * panelH;
  out.push(`<text x="${left}" y="${y0 - 6}" font-weight="600">${esc(panel.title)}</text>`);
  out.push(`<rect x="${left}" y="${y0}" width="${plotW}" height="${panelH}" fill="#f9fafb" stroke="#e5e7eb"/>`);
  for (const frac of [0, 0.5, 1]) {
    const value = panel.max * frac;
    out.push(`<line x1="${left}" x2="${left + plotW}" y1="${y(value)}" y2="${y(value)}" stroke="#e5e7eb"/>`);
    out.push(`<text x="${left - 6}" y="${y(value) + 4}" text-anchor="end" fill="#6b7280">${Math.round(value)}</text>`);
  }
  if (panel.guide) {
    out.push(`<line x1="${left}" x2="${left + plotW}" y1="${y(panel.guide.v)}" y2="${y(panel.guide.v)}" stroke="#ea580c" stroke-dasharray="2 3"/>`);
    out.push(`<text x="${left + plotW - 4}" y="${y(panel.guide.v) - 4}" text-anchor="end" fill="#ea580c">${esc(panel.guide.label)}</text>`);
  }
  for (const bar of panel.bars ?? []) {
    for (const b of bar.items) {
      const w = Math.max(1, x(b.t + b.size) - x(b.t) - 0.5);
      out.push(`<rect x="${x(b.t).toFixed(1)}" y="${y(b.count).toFixed(1)}" width="${w.toFixed(1)}" height="${(y0 + panelH - y(b.count)).toFixed(1)}" fill="${bar.color}" opacity="0.85"/>`);
    }
  }
  let legendX = left + plotW;
  for (const series of [...(panel.series ?? [])].reverse()) {
    const points = series.points.filter((p) => p.v !== null && !Number.isNaN(p.v));
    if (points.length) {
      let d = `M${x(points[0].t).toFixed(1)},${y(points[0].v).toFixed(1)}`;
      for (const p of points.slice(1)) {
        d += series.smooth ? ` L${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}` : ` H${x(p.t).toFixed(1)} V${y(p.v).toFixed(1)}`;
      }
      out.push(`<path d="${d}" fill="none" stroke="${series.color}" stroke-width="2"${series.dash ? ` stroke-dasharray="${series.dash}"` : ""}/>`);
    }
    legendX -= 8 + series.label.length * 7 + 18;
    out.push(`<line x1="${legendX}" x2="${legendX + 14}" y1="${y0 - 10}" y2="${y0 - 10}" stroke="${series.color}" stroke-width="2"${series.dash ? ` stroke-dasharray="${series.dash}"` : ""}/>`);
    out.push(`<text x="${legendX + 18}" y="${y0 - 6}" fill="#374151">${esc(series.label)}</text>`);
  }
  if (index === panels.length - 1) {
    const step = (t1 - t0) / 60000 > 16 ? 2 : 1;
    for (let m = 0; t0 + m * 60000 <= t1; m += step) {
      const tx = x(t0 + m * 60000);
      out.push(`<line x1="${tx}" x2="${tx}" y1="${y0 + panelH}" y2="${y0 + panelH + 5}" stroke="#6b7280"/>`);
      out.push(`<text x="${tx}" y="${y0 + panelH + 18}" text-anchor="middle" fill="#6b7280">${m}</text>`);
    }
  }
});

actions.forEach((action, i) => {
  const ax = x(action.t).toFixed(1);
  out.push(`<line x1="${ax}" x2="${ax}" y1="${top + 10}" y2="${panelsBottom - gap + 18}" stroke="#111827" stroke-dasharray="3 3" opacity="0.6"/>`);
  out.push(`<text x="${ax}" y="${top + 8}" text-anchor="middle" font-weight="600">${i + 1}</text>`);
  out.push(`<text x="${left}" y="${panelsBottom + 20 + i * 17}">${i + 1}. ${esc(new Date(action.t).toISOString().slice(11, 19))}Z  ${esc(action.text.slice(8))}</text>`);
});
out.push("</svg>");

writeFileSync(join(dir, "chart.svg"), `${out.join("\n")}\n`);
console.log(`wrote ${join(dir, "chart.svg")} (${samples.length} samples, ${failed.length} failed and ${slow.length} slow requests, ${actions.length} actions)`);

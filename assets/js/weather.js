// HamForest weather page.
// Station readings come from weather.json, which the Raspberry Pi at home
// pushes to GitHub every 5 minutes. The page never talks to the Pi itself.
// Space weather (Kp, solar flux) is read straight from NOAA by the browser.

const DATA_URL = 'https://raw.githubusercontent.com/FroggyGit/hamforest-weather-data/main/weather.json';
const NOAA = 'https://services.swpc.noaa.gov/';
const STALE_MIN = 20; // readings older than this count as "station offline"

let wx = null;
let rangeDays = 1;

const $ = (id) => document.getElementById(id);
const fmtTime = (ts, withDay) =>
  new Date(ts * 1000).toLocaleString('en-GB', {
    timeZone: 'Europe/Berlin', weekday: withDay ? 'short' : undefined, hour: '2-digit', minute: '2-digit',
  });

// ---- Station readings ---------------------------------------------------
async function loadStation() {
  try {
    // the minute-stamp keeps browsers from showing an old copy
    const res = await fetch(`${DATA_URL}?m=${Math.floor(Date.now() / 60000)}`, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    wx = await res.json();
  } catch (e) {
    $('wx-status').textContent = 'Live data is not available right now. Please try again later.';
    return;
  }
  const age = (Date.now() / 1000 - (wx.last_seen || 0)) / 60;
  if (wx.now) {
    $('wx-t').textContent = `${wx.now.t.toFixed(1)} °C`;
    $('wx-h').textContent = `${Math.round(wx.now.h)} %`;
    if (wx.now.p != null) {
      $('wx-p').innerHTML = `${wx.now.p.toFixed(1)} <span class="u">hPa</span>`;
      $('wx-p2').textContent = pressureTrend(wx.now.p, wx.last_seen);
    }
  }
  $('wx-status').textContent = !wx.last_seen
    ? 'Waiting for the first reading from the station.'
    : age > STALE_MIN
      ? `The station is offline. Last reading at ${fmtTime(wx.last_seen, true)} (German time).`
      : `Updated ${fmtTime(wx.last_seen)} (German time). New readings every 5 minutes.`;
  drawCharts();
  drawBands(wx.bands);
}

// Pressure tendency over the last 3 hours, as weather observers report it
function pressureTrend(p, ts) {
  const past = (wx.history || []).filter((r) => r[3] != null && r[0] <= ts - 2.5 * 3600 && r[0] >= ts - 3.5 * 3600);
  if (!past.length) return 'trend after 3 hours of readings';
  const d = p - past[0][3];
  const amt = `${Math.abs(d).toFixed(1)} hPa in 3 h`;
  return d >= 1 ? `↑ rising, ${amt}` : d <= -1 ? `↓ falling, ${amt}` : `→ steady, ${d >= 0 ? '+' : '−'}${amt}`;
}

// ---- Charts: one per measure, each with its own axis ---------------------
const NS = 'http://www.w3.org/2000/svg';
const el = (name, attrs, parent) => {
  const n = document.createElementNS(NS, name);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(n);
  return n;
};

function niceTicks(min, max, count, whole) {
  const span = max - min || 1;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = (whole ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10]).map((m) => m * mag).find((s) => s >= step0 && (!whole || s >= 1));
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(+v.toFixed(6));
  return ticks;
}

function drawCharts() {
  if (!wx || !wx.history) return;
  const from = Date.now() / 1000 - rangeDays * 86400;
  const pts = wx.history.filter((p) => p[0] >= from);
  document.querySelectorAll('.chart').forEach((fig) => drawChart(fig, pts));
}

function drawChart(fig, pts) {
  const key = +fig.dataset.key;
  const unit = fig.dataset.unit;
  const color = fig.dataset.color;
  const name = fig.dataset.name;
  fig.innerHTML = '';
  const cap = document.createElement('figcaption');
  fig.appendChild(cap);
  if (pts.length < 2) {
    cap.innerHTML = `<b>${name}</b> · not enough readings yet`;
    return;
  }
  pts = pts.filter((p) => p[key] != null);
  if (pts.length < 2) {
    cap.innerHTML = `<b>${name}</b> · not enough readings yet`;
    return;
  }
  const vals = pts.map((p) => p[key]);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const dec = key === 2 ? 0 : 1;
  cap.innerHTML = `<b>${name}</b> · ${lo.toFixed(dec)} to ${hi.toFixed(dec)} ${unit}`;

  const W = Math.max(280, fig.clientWidth - 28), H = 200, L = 40, R = 10, T = 10, B = 24;
  const pad = { 1: 1, 2: 5, 3: 2 }[key];
  const ticks = niceTicks(lo - pad, hi + pad, 4, key === 2);
  const y0 = ticks[0], y1 = ticks[ticks.length - 1];
  const x0 = pts[0][0], x1 = pts[pts.length - 1][0];
  const X = (t) => L + ((t - x0) / (x1 - x0 || 1)) * (W - L - R);
  const Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);

  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img',
    'aria-label': `${name} over the last ${rangeDays === 1 ? '24 hours' : '7 days'}, from ${lo} to ${hi} ${unit}` }, fig);
  const grid = el('g', { class: 'grid' }, svg);
  const axis = el('g', { class: 'axis' }, svg);
  ticks.forEach((v) => {
    el('line', { x1: L, x2: W - R, y1: Y(v), y2: Y(v) }, grid);
    const t = el('text', { x: L - 6, y: Y(v) + 4, 'text-anchor': 'end' }, axis);
    t.textContent = v.toFixed(ticks.some((x) => x % 1) ? 1 : 0);
  });
  // time labels: every 6 h (24 h view) or every day (7 day view)
  const stepS = rangeDays === 1 ? 6 * 3600 : 86400;
  for (let t = Math.ceil(x0 / stepS) * stepS; t <= x1; t += stepS) {
    const lab = el('text', { x: X(t), y: H - 6, 'text-anchor': 'middle' }, axis);
    lab.textContent = rangeDays === 1 ? fmtTime(t) : new Date(t * 1000).toLocaleDateString('en-GB', { weekday: 'short' });
  }
  // line, broken where readings are missing (> 25 min gap)
  let d = '';
  pts.forEach((p, i) => {
    const gap = i === 0 || p[0] - pts[i - 1][0] > 1500;
    d += `${gap ? 'M' : 'L'}${X(p[0]).toFixed(1)},${Y(p[key]).toFixed(1)}`;
  });
  el('path', { d, fill: 'none', stroke: color, 'stroke-width': 2,
    'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);

  // hover / touch: crosshair + tooltip
  const cross = el('line', { y1: T, y2: H - B, stroke: 'var(--muted)', 'stroke-dasharray': '3 3', visibility: 'hidden' }, svg);
  const dot = el('circle', { r: 4.5, fill: color, stroke: '#fff', 'stroke-width': 2, visibility: 'hidden' }, svg);
  const tip = document.createElement('div');
  tip.className = 'tip';
  fig.appendChild(tip);
  const move = (ev) => {
    const box = svg.getBoundingClientRect();
    const sx = ((ev.clientX - box.left) / box.width) * W;
    const t = x0 + ((sx - L) / (W - L - R)) * (x1 - x0);
    let best = pts[0];
    for (const p of pts) if (Math.abs(p[0] - t) < Math.abs(best[0] - t)) best = p;
    const cx = X(best[0]), cy = Y(best[key]);
    cross.setAttribute('x1', cx); cross.setAttribute('x2', cx); cross.setAttribute('visibility', 'visible');
    dot.setAttribute('cx', cx); dot.setAttribute('cy', cy); dot.setAttribute('visibility', 'visible');
    tip.textContent = `${fmtTime(best[0], rangeDays > 1)} · ${best[key].toFixed(dec)} ${unit}`;
    const fb = fig.getBoundingClientRect();
    tip.style.left = `${box.left - fb.left + (cx / W) * box.width}px`;
    tip.style.top = `${box.top - fb.top + (cy / H) * box.height - 8}px`;
    tip.style.display = 'block';
  };
  const leave = () => {
    cross.setAttribute('visibility', 'hidden'); dot.setAttribute('visibility', 'hidden'); tip.style.display = 'none';
  };
  svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerdown', move);
  svg.addEventListener('pointerleave', leave);
}

document.querySelectorAll('.seg button').forEach((b) =>
  b.addEventListener('click', () => {
    rangeDays = +b.dataset.range;
    document.querySelectorAll('.seg button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    drawCharts();
  }));
window.addEventListener('resize', () => drawCharts());

// ---- Band conditions (from the station, via the Pi) -----------------------
function drawBands(b) {
  const t = $('bands');
  if (!b || !b.bands) {
    t.innerHTML = '<tr><td class="muted">Band conditions are not available yet.</td></tr>';
    return;
  }
  const cls = (v) => ({ Good: 'good', Fair: 'fair', Poor: 'poor' }[v] || '');
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  t.innerHTML =
    `<tr><th></th>${b.bands.map((r) => `<th>${esc(r[0])}</th>`).join('')}</tr>` +
    `<tr><th>Day</th>${b.bands.map((r) => `<td class="${cls(r[1])}">${esc(r[1])}</td>`).join('')}</tr>` +
    `<tr><th>Night</th>${b.bands.map((r) => `<td class="${cls(r[2])}">${esc(r[2])}</td>`).join('')}</tr>`;
  if (b.updated) {
    $('bands-info').insertAdjacentText('beforeend', ` Bands updated ${b.updated}.`);
  }
}

// ---- Space weather, straight from NOAA ------------------------------------
async function loadSpace() {
  try {
    const rows = await (await fetch(`${NOAA}products/noaa-planetary-k-index.json`)).json();
    const last = rows.filter((r) => !Array.isArray(r) || r[0] !== 'time_tag').pop();
    const kp = +(Array.isArray(last) ? last[1] : (last.Kp ?? last.kp));
    $('sw-kp').textContent = kp.toFixed(1);
    $('sw-kp2').textContent = kp >= 7 ? 'strong storm' : kp >= 5 ? 'geomagnetic storm' : kp >= 4 ? 'unsettled' : 'quiet';
  } catch (e) { $('sw-kp2').textContent = 'not available'; }
  try {
    const rows = (await (await fetch(`${NOAA}products/10cm-flux-30-day.json`)).json())
      .filter((r) => !Array.isArray(r) || r[0] !== 'time_tag');
    const flux = rows.map((r) => +(Array.isArray(r) ? r[1] : r.flux));
    const f = flux[flux.length - 1];
    $('sw-sfi').textContent = Math.round(f);
    $('sw-sfi2').textContent = f >= 150 ? 'high solar activity' : f >= 100 ? 'moderate solar activity' : 'low solar activity';
  } catch (e) { $('sw-sfi2').textContent = 'not available'; }
}

loadStation();
loadSpace();
setInterval(loadStation, 5 * 60 * 1000);
setInterval(loadSpace, 30 * 60 * 1000);

// HamForest — Logbook page: map, charts and table from assets/data/logbook.json.
// To update the numbers, run tools/logbook/build_logbook.py on a new log export.
(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const COL = { ft8: '#2f6b4f', ssb: '#c0582b', other: '#a3ad9f' };
  const NAMES = { ft8: 'FT8/FT4', ssb: 'SSB', other: 'Other' };
  const KEYS = ['ft8', 'ssb', 'other'];
  const fmt = (n) => Number(n).toLocaleString('en-US');
  const dfmt = (d) => d ? new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—';
  const mfmt = (k, long) => new Date(k + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: long ? 'long' : 'short', year: long ? 'numeric' : undefined, timeZone: 'UTC' });

  function el(tag, attrs, parent) {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function text(parent, x, y, s, attrs = {}) {
    const t = el('text', { x, y, ...attrs }, parent);
    t.textContent = s;
    return t;
  }

  // One tooltip per figure, positioned near the pointer.
  function tooltip(fig) {
    let t = fig.querySelector('.lg-tip');
    if (!t) { t = document.createElement('div'); t.className = 'lg-tip'; fig.appendChild(t); }
    return {
      show(ev, title, lines) {
        t.replaceChildren();
        const b = document.createElement('b'); b.textContent = title; t.appendChild(b);
        lines.forEach((l) => { const d = document.createElement('div'); d.textContent = l; t.appendChild(d); });
        t.style.display = 'block';
        const r = fig.getBoundingClientRect();
        let x = ev.clientX - r.left + 12, y = ev.clientY - r.top + 12;
        if (x + t.offsetWidth > r.width) x = Math.max(0, ev.clientX - r.left - t.offsetWidth - 12);
        if (y + t.offsetHeight > r.height) y = Math.max(0, ev.clientY - r.top - t.offsetHeight - 12);
        t.style.left = x + 'px'; t.style.top = y + 'px';
      },
      hide() { t.style.display = 'none'; },
    };
  }
  const hover = (node, tip, title, lines) => {
    node.addEventListener('pointermove', (ev) => tip.show(ev, title, lines()));
    node.addEventListener('pointerleave', () => tip.hide());
  };

  function clear(fig) {
    fig.querySelectorAll(':scope > svg').forEach((s) => s.remove());
  }
  function legend(fig) {
    const box = fig.querySelector('.lg-legend');
    if (!box || box.childElementCount) return;
    KEYS.forEach((k) => {
      const s = document.createElement('span');
      const i = document.createElement('i'); i.className = 'lg-sw'; i.style.background = COL[k];
      s.append(i, NAMES[k]); box.appendChild(s);
    });
  }

  // Horizontal bars, stacked by mode group when rows carry ft8/ssb/other.
  function hbars(fig, rows, label, extra) {
    clear(fig); legend(fig);
    const tip = tooltip(fig);
    const W = Math.max(280, fig.clientWidth - 28), bh = 22, gap = 7;
    const svg = el('svg', { viewBox: `0 0 ${W} ${rows.length * (bh + gap)}` });
    fig.appendChild(svg);
    const probe = text(svg, 0, 0, '');
    let lw = 0;
    rows.forEach((r) => { probe.textContent = label(r); lw = Math.max(lw, probe.getComputedTextLength()); });
    probe.remove();
    const left = lw + 10, right = 110;
    const max = Math.max(...rows.map((r) => r.qsos), 1);
    const sx = (v) => (v / max) * (W - left - right);
    rows.forEach((r, i) => {
      const y = i * (bh + gap);
      const g = el('g', {}, svg);
      text(g, left - 8, y + bh / 2, label(r), { 'text-anchor': 'end', 'dominant-baseline': 'middle' });
      const stacked = 'ft8' in r;
      let x = left;
      (stacked ? KEYS : ['qsos']).forEach((k) => {
        const w = sx(r[k]);
        if (w > 0) el('rect', { x, y, width: Math.max(1, w), height: bh, rx: stacked ? 0 : 3, fill: stacked ? COL[k] : COL.ft8 }, g);
        x += w;
      });
      text(g, x + 6, y + bh / 2, fmt(r.qsos) + (extra ? extra(r) : ''), { 'dominant-baseline': 'middle', class: 'val' });
      el('rect', { x: 0, y, width: W, height: bh, fill: 'transparent' }, g);
      hover(g, tip, label(r), () => [fmt(r.qsos) + ' QSOs'].concat(stacked ? KEYS.map((k) => `${NAMES[k]}: ${fmt(r[k])}`) : []).concat(extra ? [extra(r).replace(/^\s*·\s*/, '')] : []));
    });
  }

  // Stacked columns per month.
  function months(fig, rows) {
    clear(fig); legend(fig);
    const tip = tooltip(fig);
    const W = Math.max(280, fig.clientWidth - 28), H = 230, T = 8, B = 24, L = 34;
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
    fig.appendChild(svg);
    const max = Math.max(...rows.map((r) => r.qsos), 1);
    const step = Math.pow(10, Math.floor(Math.log10(max))) * (max / Math.pow(10, Math.floor(Math.log10(max))) > 5 ? 2 : 1);
    const top = Math.ceil(max / step) * step;
    const sy = (v) => H - B - (v / top) * (H - T - B);
    const grid = el('g', { class: 'grid' }, svg), axis = el('g', { class: 'axis' }, svg);
    for (let v = 0; v <= top; v += step) {
      el('line', { x1: L, x2: W, y1: sy(v), y2: sy(v) }, grid);
      text(axis, L - 6, sy(v), fmt(v), { 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    }
    const bw = (W - L) / rows.length, every = Math.max(1, Math.ceil(rows.length / (W / 52)));
    rows.forEach((r, i) => {
      const x = L + i * bw + bw * 0.12, w = bw * 0.76;
      const g = el('g', {}, svg);
      let acc = 0;
      KEYS.forEach((k) => {
        if (r[k]) el('rect', { x, width: w, y: sy(acc + r[k]), height: sy(acc) - sy(acc + r[k]), fill: COL[k] }, g);
        acc += r[k];
      });
      el('rect', { x: L + i * bw, width: bw, y: T, height: H - T - B, fill: 'transparent' }, g);
      if (i % every === 0) {
        const lbl = i === 0 || r.month.endsWith('-01') ? mfmt(r.month) + " '" + r.month.slice(2, 4) : mfmt(r.month);
        text(axis, x + w / 2, H - 6, lbl, { 'text-anchor': 'middle' });
      }
      hover(g, tip, mfmt(r.month, true), () => [fmt(r.qsos) + ' QSOs'].concat(KEYS.map((k) => `${NAMES[k]}: ${fmt(r[k])}`)));
    });
  }

  function projection(view, W, H) {
    return view === 'world'
      ? d3.geoNaturalEarth1().fitSize([W, H], { type: 'Sphere' })
      : d3.geoAzimuthalEqualArea().rotate([-12, -52]).fitExtent([[4, 4], [W - 4, H - 4]],
        { type: 'MultiPoint', coordinates: [[-24, 35], [42, 35], [-12, 71], [45, 68], [10, 33]] });
  }

  // World / Europe map.
  const mapState = { view: 'world', mode: 'all' };
  const modeLabel = { all: 'QSOs', ft8: 'FT8/FT4 QSOs', ssb: 'SSB QSOs', other: 'other-mode QSOs' };
  function drawMap(fig, world, data) {
    clear(fig);
    const tip = tooltip(fig);
    const W = Math.max(280, fig.clientWidth - 28);
    const H = mapState.view === 'world' ? Math.round(W * 0.5) : Math.min(620, Math.round(W * 0.75));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
    fig.appendChild(svg);
    const val = (r) => (mapState.mode === 'all' ? r.qsos : r[mapState.mode]);

    const byMap = new Map();
    data.by_entity.forEach((e) => {
      const c = byMap.get(e.map_id) || { qsos: 0, ft8: 0, ssb: 0, other: 0, ents: [] };
      KEYS.concat('qsos').forEach((k) => (c[k] += e[k]));
      c.ents.push(e);
      byMap.set(e.map_id, c);
    });
    const max = Math.max(1, ...[...byMap.values()].map(val));
    const op = (v) => 0.25 + 0.75 * (Math.log(v) / Math.log(Math.max(2, max)));

    const proj = projection(mapState.view, W, H);
    const path = d3.geoPath(proj);
    el('path', { d: path({ type: 'Sphere' }), fill: '#eef3f6', stroke: 'var(--border)' }, svg);

    const g = el('g', {}, svg);
    world.features.forEach((f) => {
      const d = path(f);
      if (!d) return;
      const r = byMap.get(String(f.id));
      const v = r ? val(r) : 0;
      const p = el('path', { d, fill: v > 0 ? COL.ft8 : '#dcd6c8', 'fill-opacity': v > 0 ? op(v) : 1, stroke: '#fff', 'stroke-width': 0.5 }, g);
      hover(p, tip, f.properties.name, () => {
        if (!v) return ['Not worked' + (mapState.mode === 'all' ? '' : ' in this mode')];
        const ents = r.ents.filter((e) => val(e) > 0);
        const lines = [`${fmt(v)} ${modeLabel[mapState.mode]}`];
        if (ents.length > 1 || ents[0].entity !== f.properties.name) ents.forEach((e) => lines.push(`${e.entity}: ${fmt(val(e))}`));
        return lines;
      });
    });

    const dots = data.by_entity.filter((e) => e.dot && val(e) > 0);
    const dmax = Math.max(2, ...dots.map(val));
    dots.forEach((e) => {
      const xy = proj(e.dot);
      if (!xy || xy[0] < 0 || xy[0] > W || xy[1] < 0 || xy[1] > H) return;
      const c = el('circle', { cx: xy[0], cy: xy[1], r: 3 + 5 * Math.sqrt((val(e) - 1) / (dmax - 1)), fill: COL.ssb, stroke: '#fff', 'stroke-width': 1 }, svg);
      hover(c, tip, e.entity, () => [`${fmt(val(e))} ${modeLabel[mapState.mode]}`, `DXCC ${e.dxcc}`]);
    });

    // Legend
    const lg = el('g', { class: 'axis', transform: `translate(8,${H - 10})` }, svg);
    let x = 0;
    [...new Set([1, Math.round(Math.sqrt(max)), max])].forEach((v) => {
      el('rect', { x, y: -9, width: 12, height: 10, fill: COL.ft8, 'fill-opacity': op(Math.max(v, 1)) }, lg);
      const t = text(lg, x + 16, 0, fmt(v));
      x += 28 + t.getComputedTextLength();
    });
    text(lg, x, 0, modeLabel[mapState.mode]);
  }

  // IOTA groups as dots on a plain map.
  const iotaState = { view: 'world' };
  function drawIota(fig, world, rows) {
    clear(fig);
    const tip = tooltip(fig);
    const W = Math.max(280, fig.clientWidth - 28);
    const H = iotaState.view === 'world' ? Math.round(W * 0.5) : Math.min(620, Math.round(W * 0.75));
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}` });
    fig.appendChild(svg);
    const proj = projection(iotaState.view, W, H);
    const path = d3.geoPath(proj);
    el('path', { d: path({ type: 'Sphere' }), fill: '#eef3f6', stroke: 'var(--border)' }, svg);
    const g = el('g', {}, svg);
    world.features.forEach((f) => { const d = path(f); if (d) el('path', { d, fill: '#dcd6c8', stroke: '#fff', 'stroke-width': 0.5 }, g); });
    rows.forEach((r) => {
      const xy = proj(r.dot);
      if (!xy || xy[0] < 0 || xy[0] > W || xy[1] < 0 || xy[1] > H) return;
      const c = el('circle', { cx: xy[0], cy: xy[1], r: 4 + 2 * Math.sqrt(r.qsos), fill: r.confirmed ? COL.ft8 : '#fff', stroke: COL.ft8, 'stroke-width': 2 }, svg);
      hover(c, tip, `${r.ref} ${r.name}`, () => [r.entity, `${fmt(r.qsos)} QSO${r.qsos === 1 ? '' : 's'}`, r.confirmed ? 'Confirmed' : 'Not confirmed yet']);
    });
    const lg = el('g', { class: 'axis', transform: `translate(14,${H - 12})` }, svg);
    el('circle', { cx: 0, cy: -4, r: 5, fill: COL.ft8, stroke: COL.ft8, 'stroke-width': 2 }, lg);
    const t1 = text(lg, 10, 0, 'Confirmed');
    const x2 = 26 + t1.getComputedTextLength();
    el('circle', { cx: x2, cy: -4, r: 5, fill: '#fff', stroke: COL.ft8, 'stroke-width': 2 }, lg);
    text(lg, x2 + 10, 0, 'Worked');
  }

  function iotaTable(rows) {
    const tb = document.getElementById('iota-rows');
    tb.replaceChildren();
    rows.forEach((r) => {
      const tr = tb.insertRow();
      [[r.ref], [r.name], [r.entity], [fmt(r.qsos), 'n'], [r.confirmed ? 'Yes' : 'No'], [dfmt(r.first)]]
        .forEach(([v, c]) => { const td = tr.insertCell(); if (c) td.className = c; td.textContent = v; });
    });
  }

  function table(rows) {
    const tb = document.getElementById('entity-rows');
    tb.replaceChildren();
    rows.forEach((r) => {
      const tr = tb.insertRow();
      [[r.entity], [r.continent], [fmt(r.qsos), 'n'], [fmt(r.ft8), 'n'], [fmt(r.ssb), 'n'], [fmt(r.other), 'n'], [r.bands], [r.confirmed ? 'Yes' : 'No'], [dfmt(r.first)]]
        .forEach(([v, c]) => { const td = tr.insertCell(); if (c) td.className = c; td.textContent = v; });
    });
  }

  function segs(id, key, redraw, state = mapState) {
    const box = document.getElementById(id);
    box.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      box.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      state[key] = b.dataset.v;
      redraw();
    });
  }

  async function init() {
    try {
      const [data, topo] = await Promise.all([
        fetch('assets/data/logbook.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
        fetch('assets/data/world-110m.json').then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      ]);
      const world = topojson.feature(topo, topo.objects.countries);
      const s = data.summary;
      document.getElementById('k-qsos').textContent = fmt(s.qsos);
      document.getElementById('k-ent').textContent = fmt(s.entities);
      document.getElementById('k-conf').textContent = fmt(s.confirmed);
      document.getElementById('k-calls').textContent = fmt(s.calls);
      document.getElementById('k-lotw').textContent = fmt(s.lotw);
      const top = data.by_entity[0];
      document.getElementById('lg-take').textContent =
        `${fmt(s.qsos)} QSOs with ${fmt(s.entities)} DXCC entities on ${s.continents} continents, ${dfmt(s.first)} to ${dfmt(s.last)}. ` +
        `${s.ft8_pct}% of them on FT8/FT4${top ? `, and ${top.entity} is worked most` : ''}.`;
      document.getElementById('lg-source').textContent =
        `From the RUMlogNG log export of ${s.export}. DXCC entities follow the codes RUMlogNG stored with each QSO.`;

      const mapFig = document.getElementById('map');
      const drawAll = () => {
        drawMap(mapFig, world, data);
        hbars(document.getElementById('modes'), data.by_mode, (r) => r.mode);
        hbars(document.getElementById('conts'), data.by_cont, (r) => r.name, (r) => `  · ${r.entities} entities`);
        hbars(document.getElementById('bands'), data.by_band, (r) => r.band);
        months(document.getElementById('months'), data.by_month);
        if (data.by_iota) drawIota(iotaFig, world, data.by_iota);
      };
      const iotaFig = document.getElementById('iota-map');
      if (data.iota) {
        const i = data.iota;
        document.getElementById('k-iota').textContent = fmt(i.groups);
        document.getElementById('k-iota-sub').textContent = i.continents.map((c) => `${c.continent} ${c.groups}`).join(' · ');
        document.getElementById('k-iota-conf').textContent = fmt(i.confirmed);
        document.getElementById('k-iota-qsos').textContent = fmt(i.qsos);
        iotaTable(data.by_iota);
        if (i.skipped) {
          document.getElementById('iota-note').append(` ${fmt(i.skipped)} more QSOs have an IOTA reference in the log that is left out for now, because it isn't valid or doesn't belong to the station's DXCC entity.`);
        }
        segs('iota-view', 'view', () => drawIota(iotaFig, world, data.by_iota), iotaState);
      }
      segs('map-view', 'view', () => drawMap(mapFig, world, data));
      segs('map-mode', 'mode', () => drawMap(mapFig, world, data));
      drawAll();
      table(data.by_entity);
      let w = window.innerWidth;
      window.addEventListener('resize', () => { if (window.innerWidth !== w) { w = window.innerWidth; drawAll(); } });
    } catch (e) {
      document.getElementById('lg-take').textContent = 'The logbook statistics could not be loaded. Please try again later.';
    }
  }
  init();
})();

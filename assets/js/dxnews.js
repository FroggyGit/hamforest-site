// HamForest — DX news page (dxnews.html) and the homepage "Latest DX news" box.
// Data: assets/data/dxnews.json, built from the weekly DARC DX Newsletter
// (DXNL) by .github/workflows/dxnews.yml (tools/dxnews/update_dxnews.py),
// which checks for a new issue every day.

(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Bold anything that looks like a callsign (letters, a digit, letters; optional /portable parts).
  const CALL = /\b((?:[A-Z\d]{1,3}\/)?(?:[A-Z]{1,2}|\d[A-Z]{1,2}|[A-Z]\d)\d{1,4}[A-Z]{1,5}(?:\/[A-Z\d]{1,4})?)\b/g;
  const NOT_CALLS = new Set(['G5RV', 'QO100']);
  const callify = (s) => esc(s).replace(CALL, (m) => (NOT_CALLS.has(m) ? m : `<b class="call">${m}</b>`));
  const longDate = (iso, fallback) => iso
    ? new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    : fallback;

  function card(e) {
    const tags = [e.iota && `<span class="tag">${esc(e.iota)}</span>`, e.prefix && `<span class="dx-prefix">${esc(e.prefix)}</span>`].filter(Boolean).join('');
    return `<article class="card dx-card"><div class="dx-head">${tags}<h3>${esc(e.head)}</h3></div><p>${callify(e.text)}</p></article>`;
  }

  function teaser(box, d) {
    const items = [...d.activities, ...d.iota].slice(0, 4);
    box.querySelector('.dx-teaser-issue').textContent = `DXNL ${d.issue} · ${longDate(d.date_iso, d.date)}`;
    box.querySelector('.dx-teaser-list').innerHTML = items.map((e) => `
      <li><span class="dx-prefix">${esc(e.prefix || e.iota || 'DX')}</span><span><b>${esc(e.head)}</b> ${callify(e.text.length > 140 ? e.text.slice(0, 137).replace(/\s+\S*$/, '') + '…' : e.text)}</span></li>`).join('');
  }

  function page(d) {
    document.getElementById('dx-sub').textContent = `DXNL ${d.issue} · ${longDate(d.date_iso, d.date)} · from the DARC DX committee`;
    const fetched = d.fetched ? new Date(d.fetched.replace(/Z$/, ':00Z')) : null;
    document.getElementById('dx-status').innerHTML =
      `A new DX Newsletter comes out every week, and this page checks for it daily. ` +
      `<a href="${esc(d.url)}">Read the original text</a> or browse <a href="${esc(d.archive)}">older issues</a>.` +
      (fetched ? ` <span class="small">Last checked ${esc(fetched.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}.</span>` : '');

    for (const key of ['activities', 'iota', 'news']) {
      const grid = document.querySelector(`#${key} .dx-grid`);
      grid.innerHTML = d[key].length ? d[key].map(card).join('') : '<p class="muted">Nothing in this issue.</p>';
    }
    document.querySelector('#iota .dx-qrgs').textContent = d.iota_qrgs.length ? 'IOTA frequencies (kHz): ' + d.iota_qrgs.map((q) => q.replace(/\s*kHz$/, '')).join(' · ') : '';

    // Calendar
    const calBody = document.querySelector('.dx-cal tbody');
    const calSeg = document.querySelector('#calendar .seg');
    const drawCal = (f) => {
      const rows = d.calendar.filter((r) => f === 'all' || r.new);
      calBody.innerHTML = rows.map((r) => `<tr${r.new ? ' class="new"' : ''}><td><b class="call">${esc(r.call)}</b>${r.new ? ' <span class="tag live">new</span>' : ''}</td><td>${esc(r.start || 'running')}</td><td>${esc(r.end || '?')}</td><td class="n">${r.dxnl}</td></tr>`).join('')
        || '<tr><td colspan="4" class="muted">No new calendar entries in this issue.</td></tr>';
    };
    calSeg.addEventListener('click', (ev) => {
      const b = ev.target.closest('button');
      if (!b) return;
      calSeg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      drawCal(b.dataset.f);
    });
    drawCal('all');

    // QSL routes
    const q = document.getElementById('qsl-q');
    const qBody = document.querySelector('.dx-qsl tbody');
    const drawQsl = () => {
      const s = q.value.trim().toUpperCase();
      const rows = s ? d.qsl.filter(([c, v]) => c.includes(s) || v.toUpperCase().includes(s)) : d.qsl;
      qBody.innerHTML = rows.slice(0, 400).map(([c, v]) => `<tr><td><b class="call">${esc(c)}</b></td><td>${esc(v)}</td></tr>`).join('')
        || `<tr><td colspan="2" class="muted">No QSL route for “${esc(s)}” in this issue.</td></tr>`;
    };
    q.addEventListener('input', drawQsl);
    drawQsl();

    document.getElementById('dx-credit').innerHTML =
      `News from the <a href="${esc(d.archive)}">DX Newsletter (DXNL)</a> no. ${d.issue}, a free weekly service of the DARC committee “DX”` +
      (d.editor ? `, edited by ${esc(d.editor)}` : '') + '.' +
      (d.thanks ? ` Sources credited in this issue: ${esc(d.thanks)}` : '');
  }

  const teaserBox = document.getElementById('dx-teaser');
  const isPage = !!document.getElementById('dx-sub');
  if (!teaserBox && !isPage) return;
  fetch('assets/data/dxnews.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { if (teaserBox) teaser(teaserBox, d); if (isPage) page(d); })
    .catch(() => {
      const msg = 'The DX news could not be loaded right now.';
      if (teaserBox) teaserBox.querySelector('.dx-teaser-list').innerHTML = `<li class="muted">${msg}</li>`;
      if (isPage) document.getElementById('dx-status').textContent = msg;
    });
})();

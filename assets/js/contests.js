// HamForest — "Contests this week" box on the homepage.
// Data: assets/data/contests.json, rebuilt every Monday from the DARC contest
// calendar by .github/workflows/contests.yml (tools/contests/update_contests.py).

(function () {
  const box = document.getElementById('contests');
  if (!box) return;
  const list = box.querySelector('.contest-days');
  const note = box.querySelector('.contest-note');
  const seg = box.querySelector('.seg');
  let data = null;
  let filter = 'all';

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const toDate = (s) => new Date(s.replace(/Z$/, ':00Z'));
  const utc = (d) => d.toISOString().slice(11, 16);
  const dayKey = (d) => d.toISOString().slice(0, 10);
  const dayName = (key) => new Date(key + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

  function render() {
    const now = new Date();
    const items = data.contests
      .map((c) => ({ ...c, s: toDate(c.start), e: toDate(c.end) }))
      .filter((c) => c.e > now)
      .filter((c) => filter === 'all' || (filter === 'vhf' ? c.vhf : !c.vhf));

    if (!items.length) {
      list.innerHTML = '<p class="muted">No more contests in this list for this week. A new week appears on Monday.</p>';
      return;
    }
    const days = new Map();
    for (const c of items) {
      const k = dayKey(c.s < now ? now : c.s); // running contests show under today
      if (!days.has(k)) days.set(k, []);
      days.get(k).push(c);
    }
    list.innerHTML = [...days].map(([k, cs]) => `
      <div class="contest-day">
        <h3>${esc(dayName(k))}</h3>
        <ul>${cs.map((c) => {
          const multi = dayKey(c.s) !== dayKey(new Date(c.e - 60000));
          const end = multi ? `${new Date(c.e).toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })} ${utc(c.e)}` : utc(c.e);
          const live = c.s <= now ? '<span class="tag live">on air</span>' : '';
          const name = c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.name)}</a>` : esc(c.name);
          return `<li${c.darc ? ' class="darc"' : ''}>
            <span class="time">${utc(c.s)}–${esc(end)}</span>
            <span class="what">${name}${live}<small>${esc([c.mode, c.band].filter(Boolean).join(' · '))}</small></span>
          </li>`;
        }).join('')}</ul>
      </div>`).join('');
  }

  seg.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    filter = b.dataset.f;
    seg.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    render();
  });

  fetch('assets/data/contests.json', { cache: 'no-cache' })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => {
      data = d;
      const upd = toDate(d.updated).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
      note.innerHTML = `All times UTC. From the <a href="${esc(d.source)}" target="_blank" rel="noopener">DARC contest calendar</a>, updated ${esc(upd)}. Always check the official rules.`;
      render();
    })
    .catch(() => {
      list.innerHTML = '<p class="muted">The contest list is being updated. Have a look at the <a href="https://www.darc.de/der-club/referate/conteste/ct-kalender/" target="_blank" rel="noopener">DARC contest calendar</a> in the meantime.</p>';
    });
})();

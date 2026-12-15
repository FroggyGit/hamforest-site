// HamForest — small helpers shared by every page.

// Mobile menu toggle
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.nav-toggle');
  if (btn) document.querySelector('.nav').classList.toggle('open');
});

// Current year in footer
document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

// List public GitHub repositories on the Projects page.
// Any public repo you create on GitHub shows up here automatically.
const GITHUB_USER = 'FroggyGit';
const HIDE_REPOS = ['hamforest-site', 'hamforest-weather-data']; // repos you don't want listed

async function loadRepos() {
  const box = document.getElementById('repo-list');
  if (!box) return;
  try {
    const res = await fetch(`https://api.github.com/users/${GITHUB_USER}/repos?sort=updated&per_page=100`);
    if (!res.ok) throw new Error(res.status);
    const repos = (await res.json()).filter((r) => !r.fork && !HIDE_REPOS.includes(r.name));
    if (!repos.length) {
      box.innerHTML = '<p class="muted">No public project repositories yet. New ones will appear here automatically.</p>';
      return;
    }
    box.innerHTML = repos.map((r) => `
      <article class="card">
        <h3>${escapeHtml(r.name)}</h3>
        <p>${escapeHtml(r.description || 'No description yet.')}</p>
        <div>${r.language ? `<span class="tag">${escapeHtml(r.language)}</span>` : ''}<span class="tag">Updated ${new Date(r.pushed_at).toLocaleDateString()}</span></div>
        <a class="more" href="${r.html_url}" target="_blank" rel="noopener">View on GitHub →</a>
      </article>`).join('');
  } catch (err) {
    box.innerHTML = `<p class="muted">Couldn't load projects right now. <a href="https://github.com/${GITHUB_USER}">See them on GitHub</a>.</p>`;
  }
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
loadRepos();

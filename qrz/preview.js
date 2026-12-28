// QRZ shows the bio in a sandboxed frame without scripts; this does the same.
const bio = document.getElementById('bio');
const copy = document.getElementById('copy');
let code = '';
fetch(`../${document.body.dataset.call}-qrz.html`, { cache: 'no-store' }).then((r) => {
  if (!r.ok) throw new Error(r.status);
  return r.text();
}).then((html) => {
  code = html;
  // Two addresses differ here: the photo is stored on QRZ, and our own pages load from this site.
  // QRZ removes <style> blocks when saving, so remove them here too: all styling must be inline.
  const shown = html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\/hampages\/do1oah\/Paraglider_Platz_xOTA_Setup_2109\.jpg/, '../preview-photo.jpg')
    .replace('src="https://hamforest.com/qrz/', 'src="../');
  bio.srcdoc = '<!DOCTYPE html><html style="overflow-y:hidden"><body style="margin:0;background:#fff">' +
    '<div style="padding:1em 1.4em;font-family:Arial,sans-serif;font-size:1.1em"><div style="padding:5px">' +
    shown + '</div></div></body></html>';
  setInterval(() => {
    const d = bio.contentDocument;
    if (d && d.body) bio.style.height = d.body.scrollHeight + 'px';
  }, 500);
}).catch(() => { copy.textContent = 'Could not load the page code'; copy.disabled = true; });
copy.addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(code); copy.textContent = 'Copied'; } catch (e) { copy.textContent = 'Copy failed'; }
  setTimeout(() => { copy.textContent = 'Copy code for QRZ'; }, 2000);
});

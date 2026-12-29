# hamforest.com (HamForest)

Website for HamForest: weather station, DIY projects, YouTube videos and downloads.
Plain HTML and CSS, hosted free on GitHub Pages. No build step: edit a file, commit, and the site updates within a minute or two.

## Where things live

| What | File |
| --- | --- |
| Pages | `index.html`, `weather.html`, `projects.html`, `videos.html`, `downloads.html` |
| Colours and layout | `assets/css/style.css` (brand colours are at the top) |
| Logo | `assets/img/logo.svg` and `favicon.svg` |
| GitHub project list | `assets/js/site.js` (lists public repos of FroggyGit automatically) |
| Download files | `downloads/files/` (add a row to `downloads.html` for each) |
| QRZ.com pages | `qrz/do1oah-qrz.html` and `qrz/pd1ah-qrz.html`, previewed at `hamforest.com/qrz/do1oah/` and `/qrz/pd1ah/` (not linked or indexed) |
| Custom domain | `CNAME` |

## Common tasks

- **Add a download:** put the file in `downloads/files/` and add a table row in `downloads.html`. Files over 25 MB go in a GitHub Release instead.
- **Add a project repo:** create a public repo on GitHub. It appears on the Projects page automatically.
- **Add a new page:** copy an existing page, give it its own `<title>`, description, canonical and `og:` tags in the `<head>`, and add its URL to `sitemap.xml`.
- **Search engines:** `sitemap.xml` and `robots.txt` tell Google and Bing what to index. The share image for links is `assets/img/social-preview.png` (1200×630).
- **Change a QRZ page:** edit `qrz/do1oah-qrz.html` or `qrz/pd1ah-qrz.html`, check it at `hamforest.com/qrz/`, press *Copy code for QRZ* and paste it into the source view of the QRZ biography editor. QRZ has no automatic publishing. QRZ removes `<style>` blocks, so all styling must be in `style=""` attributes. It also drops colours and sizes from `<h1>` to `<h3>`, so the headings are styled `<div>`s.
- **QRZ weather box:** `qrz/weather.html` is rebuilt every hour by a GitHub Action, because QRZ blocks JavaScript. Don't edit it by hand; change `tools/qrz/build_weather.py`.
- **YouTube videos:** `videos.html` shows the latest uploads of @HamForest automatically.

## Preview locally

```
python3 -m http.server 8000
```
Then open http://localhost:8000, or just double-click `index.html` (all links are relative, so it works as a local file too).

## Hourly QRZ weather from the Raspberry Pi

GitHub starts scheduled jobs hours late, so the Pi updates the QRZ weather box itself, at 7 minutes past every hour. The schedule in `qrz-weather.yml` stays as a fallback.

- Script: `tools/qrz/pi_update.sh`, started from the crontab of user `pi`. It works in `~/hamforest-weather/site` and logs to `~/hamforest-weather/qrz.log`.
- Sign-in: the deploy key `~/.ssh/hamforest_site_deploy` on the Pi, which can write to this repo only. To stop the updates, delete the key under Settings > Deploy keys.

# hamforest.com

Website for Ham Forest: weather station, DIY projects, YouTube videos and downloads.
Plain HTML and CSS, hosted free on GitHub Pages. No build step: edit a file, commit, and the site updates within a minute or two.

## Where things live

| What | File |
| --- | --- |
| Pages | `index.html`, `weather.html`, `projects.html`, `videos.html`, `downloads.html` |
| Colours and layout | `assets/css/style.css` (brand colours are at the top) |
| Logo | `assets/img/logo.svg` and `favicon.svg` |
| GitHub project list | `assets/js/site.js` (lists public repos of FroggyGit automatically) |
| Download files | `downloads/files/` (add a row to `downloads.html` for each) |
| Custom domain | `CNAME` |

## Common tasks

- **Add a download:** put the file in `downloads/files/` and add a table row in `downloads.html`. Files over 25 MB go in a GitHub Release instead.
- **Add a project repo:** create a public repo on GitHub. It appears on the Projects page automatically.
- **Show YouTube videos:** in `videos.html`, replace `CHANNEL_UPLOADS_ID` with the channel ID, starting with `UU` instead of `UC`.

## Preview locally

```
python3 -m http.server 8000
```
Then open http://localhost:8000.

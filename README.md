# stevendegroote.com — rebuild

Static HTML/CSS/JS portfolio. No build step, no dependencies, no external
fonts/CDNs — open `index.html` directly in a browser or serve the folder
with any static file server.

## Structure

```
index.html          Home — hero, stats, work grid, contact CTA
about.html           About — bio, skills, contact CTA
work/
  wdc.html           Weiss Distilling Company
  tgc.html           The Guidance Center
  emu.html           Eastern Michigan University Athletics
  hamaton.html       Hamaton Inc.
  dkdfs.html         DK Daily Fantasy Sports
  rush.html          Rush (acquired by TSM)
  ddjc.html          Dirty Dog Jazz Cafe
assets/
  css/style.css      Single shared stylesheet
  js/main.js         Mobile nav toggle only
  images/            Empty — drop real photos/logos/screenshots here
```

## TODO before going live

- **Email:** `hello@stevendegroote.com` is a placeholder used in every
  `mailto:` link and the footer. Replace with your real address (find/replace
  across all files).
- **LinkedIn:** every `href="https://www.linkedin.com/"` is a placeholder —
  swap in your actual profile URL.
- **Images:** every work page has a colored placeholder tile standing in for
  the client logo, plus a dashed "gallery placeholder" box where real project
  images should go (packaging, apparel, screens, social posts, etc.). Drop
  files into `assets/images/` and replace the placeholder `<div>`s with
  `<img>` tags.
- **About photo:** same idea — `about.html` has a placeholder tile where a
  headshot or workspace photo should go.
- **Content trims from the old site:** the About page drops the full
  personality-test breakdown and pie chart (kept a short "How I work"
  paragraph instead), and drops the hobbies/pets paragraph. If you want any
  of that back, it's easy to re-add — just say so.
- **Domain:** this is just files — pointing stevendegroote.com at wherever
  you host this (Netlify, Cloudflare Pages, GitHub Pages, etc.) is a separate
  step at your registrar/DNS, and not something I've touched.

## Local preview

Double-click `index.html`, or from this folder:

```powershell
python -m http.server 8080
# then open http://localhost:8080
```

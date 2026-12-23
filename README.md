# stevendegroote.com — rebuild

Static HTML/CSS/JS portfolio. No build step or dependencies — open `index.html`
directly in a browser or serve the folder with any static file server. When
enabled, the contact form loads Google reCAPTCHA.

Case-study galleries advance automatically and pause on interaction. Visitors can
use Play to start them when reduced motion is enabled. Image right-click and drag
are discouraged, but displayed images cannot be protected from copying.
Each case study repeats its project role beneath the My role heading.

The homepage board reveals the name and title together from left to right, then
rotates titles every seven seconds using independently timed colored flaps. Section
headings replay their flips after leaving the viewport and returning. Reduced
motion keeps all boards still and stops any in-progress heading flips.
A faint board texture connects the pages; moving a mouse or pen over it briefly
flips its background tiles. The decorative effect does not intercept clicks,
and reduced motion keeps it still.
Before each title change, the main board has a one-in-ten chance of playing a
player-versus-computer Pong match. The first side to score four goals wins.
Active play can continue beyond 15 seconds; 15 seconds without keyboard, pointer,
or touch-control input ends the match. It restores the current name and title
afterward, then resumes rotation and checks again before later title changes.
The visitor controls the gold left paddle with Up/Down, W/S, pointer movement over
the board, or touch buttons. Only the blue right paddle tracks the ball automatically.
The computer uses medium difficulty: short-lookahead aiming, a three-tick
reaction interval, limited paddle speed, and bounded aiming variation. Paddle contact
changes the shot angle, so visitors can place shots instead of facing a fixed
trajectory. The computer recenters while the ball travels away from it.
The easter egg is disabled for reduced motion and never affects the static header.

Other homepage Easter eggs:
- Tap/click the header name five times, with no more than three seconds between
  taps, to trigger a random surprise directly on the board, not a choice menu.
  The golden ticket has a five-percent chance per discovery; otherwise the
  surprise is a message, Snake, a gold wave, or player-versus-computer Pong.
  The creative-department message flips into the main board's tiles, without a
  duplicate plain-text caption. Reduced motion shows the message without flipping.
  A normal unmodified homepage-name click scrolls to the top; modified links
  retain normal browser behavior. Other pages keep their usual homepage links.
- Type `SNAKE` outside form fields to start a game. Arrow keys and touch direction
  buttons steer; edges wrap. Games end
  on self-collision, after 20 seconds, with Escape, or with Restore board.
- Type `GOLD` for a three-second celebration, or `PONG` for Pong.
- Between 10pm and 5am in the visitor's local time, a quarter of visits reveal a
  seven-second after-hours message instead of immediately starting rotation.
- The golden-ticket surprise, also triggered with `TICKET`, first paints a gold
  ticket on the main board for two seconds, then automatically opens the GIF
  popup. The dialog shows an original
  gold ticket design and a remotely hosted Tenor GIF of Charlie finding his
  ticket in the 1971 film without a visible attribution footer. No movie file is stored
  in the repository. Close, Escape, or the backdrop dismisses it; Play/Pause
  controls the GIF. Loading failures display an explicit error and offer retry.

Effects wait for pending flips, pause title rotation, and restore the current
title afterward. Restore board also stops Pong. Leaving or hiding the page
cleans up games and media; returning resumes rotation. Reduced motion disables
Snake, automatic after-hours messages, and rotating titles; gold waves remain
static and the movie GIF requires an explicit Play action. Five-click discoveries
exclude games when reduced motion is enabled. New discoveries replace the
current effect cleanly. Only active games show direction and Restore controls;
there are no clickable Easter-egg choices or standalone ticket tiles.

The favicon uses the same colored flaps, with a static icon when motion is
reduced or JavaScript is unavailable. Favicon animation support varies by browser.

Outlined marquee words fill solid white on hover.

The shared header name uses static split-flap cells on every page, keeping its
homepage link and accessible name. Without JavaScript, it remains plain text.

Case-study result numbers and the homepage product-launch cards use static
black-and-gold split-flap readouts. Launch cards highlight IRONCLAW and Weiss
using existing portfolio evidence, with links to the supporting experience and
case study. Readouts preserve screen-reader text and stay readable without
JavaScript; they do not join the hero's title rotation or Pong animation.

A shared Back to top button appears after scrolling 400 pixels. It returns focus
to the header homepage link and scrolls smoothly, or instantly with reduced motion.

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
  js/main.js         Favicon, mobile navigation, and case-study carousels
  js/home.js         Homepage interactions, including the Vestaboard's six rotating titles
  images/
    logos/           Client logo thumbnails used on the home-page work grid
    about/           About-page photo
    work/<slug>/     hero.jpg + gallery-N.jpg per case study
    original/        Full-size, untouched originals pulled from the old
                      Squarespace site (~39MB) — a backup, not used by any
                      page. Safe to exclude from deploys.
```

## TODO before going live

- **Email:** done — `contact@stevendegroote.com` (Google Workspace) is wired
  into every `mailto:` link and the footer.
- **LinkedIn:** done — every link points to
  `https://www.linkedin.com/in/degrootesteven/`.
- **Images:** done — every work page uses the real client logo as its hero
  and a 4-6 image gallery pulled from the old site, resized to web-friendly
  sizes (originals preserved in `assets/images/original/`). The heavy-metal
  "Steven DeGroote" chrome wordmark from the old homepage was deliberately
  left out as off-brand for a marketing/creative-lead portfolio — it's still
  in the originals backup if you want it back.
- **About photo:** using the hiking photo (`IMG_2226.jpg`) as a stand-in —
  none of the three photos on the old site was a dedicated headshot. Swap in
  a real headshot whenever you have one; just replace
  `assets/images/about/steven.jpg`.
- **Content trims from the old site:** confirmed — the About page drops the
  personality-test breakdown and pie chart (kept a short "How I work"
  paragraph instead) and drops the hobbies/pets paragraph.
- **Domain:** this is just files — pointing stevendegroote.com at wherever
  you host this (Netlify, Cloudflare Pages, GitHub Pages, etc.) is a separate
  step at your registrar/DNS, and not something I've touched.

## Contact form setup

The form remains disabled until its Apps Script endpoint is configured; the
email link remains available. The mail handler is in `contact/Code.gs`. It
validates inputs, checks a honeypot, verifies reCAPTCHA server-side and limits
attempts to 30 per hour across all visitors. This shared limit can be exhausted
by abuse; it and reCAPTCHA reduce spam but do not eliminate it. Apps Script
execution and email quotas also apply.

The handler requires an Apps Script web app deployed to execute as the owner
and accessible to visitors, with the secret stored in a script property named
`RECAPTCHA_SECRET`. Never put that secret in this repository or in the browser.
Set the homepage form's `data-endpoint` to the deployed `/exec` URL, then test
delivery and error cases before publishing the site. The registered site key
is public; permitted domains must also be configured in reCAPTCHA and in the
handler's `ALLOWED_HOSTS` list. The local `file:` preview cannot complete a
domain-restricted reCAPTCHA.

The client renders the widget from Google's `onload` readiness callback, not the
script element's load event, because the latter can fire before the API is ready.

Verified submissions post to a hidden response frame. The handler reports success
or failure to the site using an origin-checked message and a per-submission ID.
Only confirmed delivery opens `thank-you.html`, which returns to `index.html`
after 10 seconds and also provides a manual link. Errors stay on the form.
After changing `contact/Code.gs`, update the Apps Script web app deployment as
well as publishing the site files; pushing to GitHub does not update Apps Script.

Run the handler's local tests with `node --test tests/contact.test.js`.
Run the board's easter-egg tests with `node --test tests/vestaboard.test.js`.
Run shared navigation tests with `node --test tests/shared.test.js`.

## Local preview

Double-click `index.html`, or from this folder:

```powershell
python -m http.server 8080
# then open http://localhost:8080
```

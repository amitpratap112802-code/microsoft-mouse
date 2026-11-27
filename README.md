# Microsoft Mouse — Interactive Product Page

A single-page, framework-free product site for the *Microsoft Mouse* concept: a live 3D mouse you can repaint in six finishes, take apart, save as PNG, compare, and map the side buttons on.

**Live demo:** https://trymuseai.im/apps/975e5011f9980235/

> Concept/demo build. "Microsoft" and the four-square mark are trademarks of Microsoft Corporation; this repository is not affiliated with or endorsed by Microsoft.

## Features

- **3D configurator** — six finishes (Platinum, Matte Black, Sandstone, Sage, Cobalt, Poppy) that repaint the actual model in real time, plus saved-view thumbnails and a "Save PNG" export.
- **Exploded view** — scroll-driven teardown of shell, scroll wheel, PCB and battery.
- **Specs + buy band** — 10-row spec sheet, ₹4,499 buy card that follows the selected finish.
- **Compare strip** — six finishes side by side with rendered previews (blurhash-style swatch fallback, skipped on low-power devices and with `?lite`).
- **Button mapping** — remap upper/lower side buttons (Back, Forward, Copilot, Emoji, DPI cycle, Nothing), saved in `localStorage`, with reset.
- **FAQ** — pairing, macOS support, battery, charging, warranty.

## Run locally

It is a static site — no build step:

```bash
python3 -m http.server 8080
# open http://localhost:8080
```

`?lite` disables 3D thumbnails for weak devices; `prefers-reduced-motion` is respected.

## Deploy

**GitHub Pages** (included): push to `main`, then Settings → Pages → Source: **GitHub Actions**. The workflow in `.github/workflows/pages.yml` publishes the repo root.

**Any static host:** drag the folder into Netlify, Vercel, Cloudflare Pages, or S3 — no configuration needed.

## Structure

```
index.html            markup and copy
style.css             layout and sections
theme.css             colour system (light studio + charcoal studio)
layout.css            responsive grid and breakpoints
app.js                UI wiring: finishes, views, export, specs, buy card
scene.js              three.js scene, lighting, camera, scroll choreography
mouse-model.js         procedural mouse geometry and materials
cable.js              braided cable geometry
extras.js             compare strip, button mapping, FAQ behaviour
mobile-nav.js         small-screen navigation fallback
vendor/three.module.js pinned three.js build
licenses/             third-party licences (three.js, Poppins)
```

## Customise

- **Finish colours:** the `FINISHES` array in `mouse-model.js` (name, hex, roughness/metalness).
- **Copy and price:** `index.html` — specs band and buy card.
- **Studio palette:** CSS variables at the top of `theme.css`.

## Credits

three.js (MIT) — see `licenses/three.txt`. Typeface Poppins (SIL OFL) — see `licenses/Poppins-OFL.txt`.

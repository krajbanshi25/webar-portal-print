# Portal Print

Three postcards that open into the places they show. Point your phone at a card and it becomes a window: the photo fades out, and behind it is the full 360° scene, with depth, a frame you can look past, and a fern or two in front of the opening. Tap for night.

It runs in the mobile browser. No app, no account, nothing to install.

**Live:** [webar-portal-print-kr.netlify.app](https://webar-portal-print-kr.netlify.app). Open it on your phone, or on a laptop to get the QR code and the cards to scan off the screen.

<img src="docs/demo.gif" width="260" alt="Portal Print on an iPhone: a postcard on a laptop screen opens into a 3D forest scene" />

_Recorded on an iPhone 17, scanning the cards off a laptop screen._

## What it does

- **Image tracking on printed cards.** MindAR recognises each postcard and follows it at 30–60 fps on a mid-range phone.
- **A portal, not a sticker.** The card is cut out of a depth mask, so the world sits *behind* the paper and you see more of it as you move. The panorama is drawn with a small ray-tracing shader that lines the scene up with the printed photo at normal viewing distance, so the hand-off from paper to 3D is clean.
- **Day and night.** Night is graded from the same panorama (darker, bluer, the sky replaced by stars), with fireflies instead of pollen.
- **Ambient particles per place.** Pollen in the forest, mist over the grotto pool, falling snow on the path. All the motion runs in the vertex shader, so it costs almost nothing on the CPU.
- **Works without a printer.** On a laptop the page shows a QR code for your phone and a full-screen view of each card to scan off the screen.
- **Helpful when things go wrong.** Camera blocked, not HTTPS, no camera at all, camera in use by another app: each gets its own explanation instead of a blank screen.

## Tech

| | |
| --- | --- |
| Rendering | three.js r187, WebGL 2, custom GLSL for the sky and particles |
| Tracking | MindAR 1.2 image controller (TensorFlow.js), loaded on demand |
| Build | Vite 8, TypeScript 6 (strict), ESLint, Vitest |
| Assets | Poly Haven panoramas and a fern model (CC0), processed by scripts in `scripts/` |
| Hosting | Static. Netlify config included |

The code is split by job:

```
src/
  ar/         image-tracker.ts (camera, MindAR, projection), camera-errors.ts
  scene/      portal.ts, sky.ts (shader), particles.ts, assets.ts, stage.ts
  lib/        pano.ts (panorama maths, unit tested), worlds.ts, random.ts
  ui/         small DOM helpers, the QR code, badge.ts (keeps controls clear of Netlify's badge)
  worlds.json the three places: view direction, grading, particles, props
scripts/      fetch sources, build assets, compile targets, make the print PDF
```

I wrote my own small wrapper around MindAR's controller instead of using its bundled three.js helper. That helper imports `sRGBEncoding`, which no longer exists in current three.js, so it can't be built with r150+.

## The target images

These are what the phone looks for. They're 1500 × 1000 px JPEGs cut from the panoramas, and compiled into a single `public/targets/targets.mind` file.

| # | Card | File | Tracking features* |
| --- | --- | --- | --- |
| 1 | Pfälzer Forest, sandstone ledge in early spring | [`public/targets/forest.jpg`](public/targets/forest.jpg) | 51 / 36 |
| 2 | Blue Grotto, waterfall pool under an overhang | [`public/targets/grotto.jpg`](public/targets/grotto.jpg) | 53 / 31 |
| 3 | Snowy Forest Path, fresh snow in low winter sun | [`public/targets/snow.jpg`](public/targets/snow.jpg) | 37 / 23 |

\* Feature points MindAR found at its two main scales when compiling. More is better; anything over ~20 tracks well.

<p>
  <img src="public/targets/forest.jpg" width="32%" alt="Postcard 1: Pfälzer Forest" />
  <img src="public/targets/grotto.jpg" width="32%" alt="Postcard 2: Blue Grotto" />
  <img src="public/targets/snow.jpg" width="32%" alt="Postcard 3: Snowy Forest Path" />
</p>

**Print sheet:** [`public/targets/portal-print-postcards.pdf`](public/targets/portal-print-postcards.pdf). One card per A4 page, printed 180 × 120 mm with a caption. Print at 100% (not "fit to page"), on matte paper if you can.

## How to check it

You need a phone and something to point it at.

1. **Without printing.** Open the site on a laptop, click a postcard to show it full screen, and turn the screen brightness up. Open the same site on your phone (scan the QR code), tap *Start camera*, and point the phone at the laptop screen from about 30 cm.
2. **With printing.** Print the PDF and lay a card flat on a table in even light. Point the phone at it from 25–40 cm, so the whole card is in view.
3. Once the card opens, move the phone side to side. You should see past the frame edges into the scene. Tap *Night* to switch.

Things that make tracking worse: glossy paper under a lamp (glare), a card that's curled, very dim rooms, and holding the phone so close that the card fills more than the screen.

## Run it locally

Requires Node 22.12 or newer (there's an `.nvmrc`).

```bash
npm install
npm run dev
```

The dev server runs over HTTPS with a self-signed certificate, because browsers only give camera access to secure pages. To try it on a phone, open the **Network** URL Vite prints (`https://192.168.x.x:5173`) on a phone on the same Wi-Fi, accept the certificate warning, and you're in.

Other scripts:

```bash
npm run build            # typecheck + production build into dist/
npm run preview          # serve dist/ locally
npm test                 # unit tests (panorama maths, camera errors)
npm run lint
```

### Rebuilding the assets

Everything in `public/` is generated and committed, so you don't need to do this to run the project. If you change `src/worlds.json` (a different view, a new place):

```bash
npm run assets:fetch     # downloads the Poly Haven originals into .sources/ (about 30 MB, not committed)
npm run assets:build     # postcards, panoramas and props
npm run targets:compile  # rebuilds targets.mind, prints feature counts
npm run targets:sheet    # rebuilds the A4 PDF
```

## Deploy to Netlify from GitHub

1. Push this folder to its own GitHub repository.
2. In Netlify: **Add new site → Import an existing project → GitHub**, and pick the repository.
3. Netlify reads `netlify.toml`, so the settings fill themselves in: build command `npm run build`, publish directory `dist`, Node 22. Click **Deploy**.
4. Every push to `main` redeploys, and pull requests get preview URLs.

Netlify serves over HTTPS, so the camera works straight away. `netlify.toml` also sets a `Permissions-Policy` that allows the camera on this site only, and long cache lifetimes for the hashed JS and for the panoramas.

On the free plan Netlify adds a small "Powered by Netlify" badge to the bottom-right corner of every page. The page can't move or restyle it, so `src/ui/badge.ts` watches for it and moves up the controls that would sit underneath. On a paid plan you can turn the badge off under **Project configuration → General**, and the layout goes back to normal by itself.

GitHub Actions (`.github/workflows/ci.yml`) runs typecheck, lint, tests and a build on every push and pull request.

## Performance notes

- The first screen is about 200 KB gzipped. MindAR (1 MB) only loads when you tap *Start camera*, and the camera permission prompt appears while it downloads.
- Each panorama is a 4096 × 2048 WebP of 1.2–2.5 MB. Once the camera is running they're fetched one at a time in the background, and a card waits for its own world if you get to it first.
- Rendering is capped at a device pixel ratio of 2. Shadows and post-processing are off; they don't add much here.

## Known limitations

- **Tested on:** an iPhone 17 in Safari and an Android phone in Chrome. Before that, with a simulated camera in desktop and phone-sized Chrome (all three cards found and tracked, portal lined up), and in Safari in the iOS Simulator for layout and the "No camera found" screen. Tracking still depends on light and paper: matte cards in even light work best.
- On iPhones, TensorFlow.js runs on Safari's WebGL, which usually takes a little longer to start tracking than Chrome on Android.
- One card is tracked at a time.

## Licence

Code: MIT, see [LICENSE](LICENSE). Assets: CC0 from Poly Haven, see [CREDITS.md](CREDITS.md).

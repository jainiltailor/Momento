# Momento

Turn photos and videos into three things worth keeping, all inside the browser:

- **Story video**: a 15 to 90-second 9:16 MP4 cut to the beat of your own music,
  from the best part of the whole song, with modern animated edits and reel
  formats (photo dump, Wrapped, slow motion, glitch and hype, minimal, then and now).
- **Insta post**: a single photo, a carousel of up to 20 (with video slides), a
  seamless carousel, or a collage of up to 9, in 3:4, 4:5, square or landscape;
  caption ideas, the best part of a song to pick, and the carousel as a reel.
- **E-album**: a classic, collage or magazine-style album as a print-ready PDF,
  with designs (wedding, travel journal, baby, birthday, graduation, minimal,
  film), photo-book sizes, chapter pages, two-page spreads and a flipbook video.

Nothing is uploaded and nothing is stored. Media is processed on the device,
kept in memory only, and cleared on refresh, on close or with Start over.
Outputs are download-only.

## Requirements

- Node.js 22.12 or newer (see `.nvmrc`), npm 10 or newer
- .NET SDK 10, for the optional Google Photos server and its tests
- A modern browser. Chrome and Edge are the best tested; Safari and Firefox
  are supported (see Browser support)

## Run it locally

```bash
npm ci
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

To try it on your phone, run `npm run dev:phone` and open the `https://`
network URL on a phone on the same Wi-Fi. The certificate is self-signed, so
accept the browser warning once. HTTPS is needed because phones only allow
video encoding, the share sheet and workers on secure pages.

## How to use it

1. **Get started** → add photos and videos: the phone's gallery, files, a
   whole folder, drag-and-drop, or Google Photos. Up to 500 items and 1 GB
   in total (whichever comes first); videos up to 10 minutes.
2. Quality checks run on their own: blurry, dark, near-duplicate photos,
   faces, and each video's best moments.
3. **Continue** → the overview. Tabs for **Post · Story · Album** stay at the
   top and keep your work as you switch. **Make all three** builds every tab
   with sensible defaults; **Download everything** gives one ZIP.
4. Answer a few quick questions. The first, **What's this for?**, is
   optional and shared by all three: a few words such as "Riya's 21st
   birthday in Goa" give titles, captions and fitting defaults.
5. Pick one of **three options**, change anything with the controls or in
   your own words ("handwritten font, a bit warmer", "use photo 3 first",
   "on page 2 make it black and white", "faster cuts"), then download.

## On-device models and video fallback

`npm ci` runs `scripts/setup-models.mjs`, which:

- copies the MediaPipe runtime into `public/mediapipe/`;
- copies the ffmpeg.wasm core (the video encoder for browsers without
  WebCodecs) into `public/ffmpeg/`;
- downloads the face model (about 230 KB) and a small image classifier
  (EfficientNet-Lite0, about 18 MB) into `public/models/`. The classifier
  recognises what's in each photo (a beach, a dog, food…) so album pages
  get fitting captions.

All three folders are git-ignored. If a download fails (for example
offline), the app still works: without the face model there is no face
detection, and without the classifier captions come from colours and
time of day. Retry with `npm run setup:models`.

## Google Photos (optional)

Google Photos needs the small local server in `server/` (ASP.NET Core,
.NET 10). It handles the Google sign-in and streams the photos you pick
straight to the browser. It keeps nothing: the access token and the list of
picked items live in memory for up to an hour, and Start over signs you out.

One-time setup in the [Google Cloud console](https://console.cloud.google.com/):

1. Create a project and enable the **Google Photos Picker API**.
2. Under **Google Auth Platform**, set up the consent screen as
   **External**, publishing status **Testing**, and add your own Google
   account (and any testers) as **test users**.
3. Under **Clients**, create an **OAuth client ID** of type **Web
   application** with the authorized redirect URI
   `http://localhost:5173/api/google/callback`.
4. Store the client ID and secret for the server (never in git):

   ```bash
   cd server/Momento.Server
   dotnet user-secrets set "Google:ClientId" "YOUR_CLIENT_ID"
   dotnet user-secrets set "Google:ClientSecret" "YOUR_CLIENT_SECRET"
   ```

Then run the server next to the web app, in a second terminal:

```bash
npm run server   # http://localhost:5080, reached through the dev server at /api
npm run dev
```

A **Google Photos** button appears next to "Choose files" when the server is
running and set up. Google only allows `localhost` (or a public HTTPS domain)
as a redirect, so Google Photos works on the computer running the app, not
on a phone over Wi-Fi; phones use their own gallery picker instead.

## Scripts

| Command                | What it does                           |
| ---------------------- | -------------------------------------- |
| `npm run dev`          | Start the dev server                   |
| `npm run dev:phone`    | Dev server over HTTPS on your network  |
| `npm run build`        | Production build into `dist/`          |
| `npm run preview`      | Serve the production build locally     |
| `npm run server`       | Start the local server (Google Photos) |
| `npm run server:test`  | Server tests (xUnit)                   |
| `npm run lint`         | ESLint                                 |
| `npm run typecheck`    | TypeScript, no output                  |
| `npm test`             | Unit tests (Vitest)                    |
| `npm run format`       | Prettier                               |
| `npm run setup:models` | Download the on-device models again    |

## Architecture

All processing runs in the browser. The only server code is the optional
Google Photos pass-through.

| Part             | How                                                                                            |
| ---------------- | ---------------------------------------------------------------------------------------------- |
| UI and state     | React 19, TypeScript, Zustand                                                                  |
| Reading media    | File API, exifr (dates), heic2any (HEIC), a small MP4 `mvhd` reader for video dates            |
| Analysis         | Web Worker for sharpness, exposure and hashing; MediaPipe face detector and image classifier   |
| Posts and albums | Recipes rendered on canvas: face-aware crops, looks, text; pdf-lib for PDFs; fflate ZIPs       |
| Music            | Web Audio decode; own FFT, beats, song sections (intro/verse/chorus/drop) in a worker          |
| Story video      | Cut plan from beats and sections, canvas effects, Mediabunny + WebCodecs, ffmpeg.wasm fallback |
| Google Photos    | ASP.NET Core minimal API: OAuth with PKCE, Picker API, streamed media                          |

```
server/
  Momento.Server/        ASP.NET Core: Google sign-in and media pass-through
  Momento.Server.Tests/  xUnit tests
src/
  app/                App shell, screens, Start over
  components/         Shared UI (header, error boundary)
  features/media/     Picking files and folders, limits, metadata, thumbnails
  features/analysis/  Quality scores, near-duplicates, faces, video moments, device check
  features/context/   Reads the optional "What's this for?" text
  features/wizard/    Preference wizard shared by all modules
  features/edit/      Change requests in plain words, and edit controls
  features/output/    Variations, previews, undo, downloads, quality choice
  features/post/      Insta post module
  features/album/     E-album module: layouts, print and digital PDF
  features/music/     Song decoding, BPM, beats, sections, best 30 seconds
  features/story/     Story video: cut plan, live preview, audio mix, MP4 encoding
  features/google/    Google Photos picker flow (talks to the local server)
  lib/render/         Recipes, face-aware crops, looks (filters), text, page rendering
  lib/                Small shared helpers (canvas, downloads, formatting, ids)
  test/               Test setup
  styles.css          Design tokens and base styles
```

## Browser support

| Feature                       | Chrome / Edge               | Safari (16.4+)         | Firefox (130+)                         |
| ----------------------------- | --------------------------- | ---------------------- | -------------------------------------- |
| Library, posts, albums        | Yes                         | Yes                    | Yes                                    |
| HEIC photos                   | Converted                   | Native                 | Converted                              |
| Story video encoding          | WebCodecs                   | WebCodecs              | WebCodecs, or the ffmpeg.wasm fallback |
| Story looks on video frames   | Yes                         | Photos only (baked in) | Yes                                    |
| HEVC (iPhone) videos as input | Most recent Windows and Mac | Yes                    | Depends on the system                  |

Very large album pages (A3, 30 cm square) print at about 280 DPI, because
Safari on iPhone and iPad can't draw canvases over about 16.7 million pixels.

## Troubleshooting

- **"Face detection is off"**: run `npm run setup:models` (needs internet
  once).
- **A file "could not be opened"**: the browser can't decode that format
  (often HEVC video outside Safari). Convert it, or try Safari or Edge.
- **Making the video is slow or fails**: choose a lower quality in the
  "Make the video" panel, use fewer or shorter videos, close other tabs and
  keep the tab in front (the screen is kept awake while rendering where the
  browser allows).
- **Google Photos button missing**: the server isn't running
  (`npm run server`), or the client ID and secret aren't set.
- **Google sign-in says the app isn't verified**: expected in Testing
  mode. Continue with an account listed as a test user.
- **`run.sh` stops at "dotnet"**: install the .NET 10 SDK (needed from
  milestone 7).

## Milestone workflow

Each milestone arrives as a folder in `.milestones/N/`:

| Path          | Purpose                                                           |
| ------------- | ----------------------------------------------------------------- |
| `files/`      | The repo files for this milestone (not committed, ignored by git) |
| `COMMIT_MSG`  | Commit message                                                    |
| `NOTES.md`    | What was built, how to try it, known limits                       |
| `CHANGES.md`  | Files added, changed and removed                                  |
| `deleted.txt` | Files to remove (only when needed)                                |

Review the files, then from the repo root run:

```bash
bash .milestones/run.sh N
```

It copies the files in, runs `npm ci`, lint, typecheck, tests, build and
(from milestone 7) `dotnet test`, then commits and tags `milestone-N`. It
never pushes. On Windows, run it from Git Bash.

| Milestone                                | Status |
| ---------------------------------------- | ------ |
| 0. Project setup                         | Done   |
| 1. Media ingestion                       | Done   |
| 2. Media analysis                        | Done   |
| 3. Wizard, context, edits and Insta post | Done   |
| 4. E-album                               | Done   |
| 5. Music analysis                        | Done   |
| 6. Story video                           | Done   |
| 7. Google Photos                         | Done   |
| 8. Polish and hardening                  | Done   |
| 9. Album captions and book preview       | Done   |
| 10. Song structure and modern edits      | Done   |
| 11. Instagram format fixes               | Done   |
| 12. Reel templates                       | Done   |
| 13. Carousel upgrade and face-safe crops | Done   |
| 14. One upload, three tabs; photo shapes | Done   |
| 15. Album designs and print              | Done   |

## Privacy

- Media never leaves the device and is kept only in memory for the open tab.
  Edits are kept in memory too, as small recipes.
- No local storage, analytics or third-party scripts. Fonts, models and
  encoders are served locally.
- The only cookie is the optional Google Photos server's session cookie
  (HttpOnly, removed when the browser closes or on Start over).
- The dev and preview servers send cross-origin isolation headers (COOP and
  COEP), which the video encoder fallback needs and which keep third-party
  resources out of the page.

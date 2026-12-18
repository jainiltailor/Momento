# Momento

Turn photos and videos into three things worth keeping, all inside the browser:

- **Story video**: a 30-second 9:16 video cut to the beat of your own music.
- **Insta post**: a single photo, a carousel of up to 10, or a collage.
- **E-album**: a classic, collage or magazine-style album as a print-ready PDF.

Nothing is uploaded and nothing is stored. Media is processed on the device and
everything is cleared when the page is refreshed or closed. Outputs are
download-only.

## Requirements

- Node.js 22.12 or newer (see `.nvmrc`)
- .NET SDK 10 (only for the optional Google Photos server)
- npm 10 or newer
- A modern browser: Chrome, Edge, Firefox or Safari (desktop or mobile)

## Run it locally

```bash
npm ci
npm run dev
```

Open the URL Vite prints (usually http://localhost:5173).

To try it on your phone, run `npm run dev:phone` and open the `https://` network
URL on a phone on the same Wi-Fi. The certificate is self-signed, so accept the
browser warning once. HTTPS is needed because phones only allow video encoding,
the share sheet and workers on secure pages.

## Face detection model and video fallback

`npm ci` runs `scripts/setup-models.mjs`, which copies the MediaPipe runtime
into `public/mediapipe/` and the ffmpeg.wasm core (the video encoder for
browsers without WebCodecs) into `public/ffmpeg/`, and downloads the face
model (about 230 KB) into `public/models/`. Both folders are git-ignored. If the download fails (for
example offline), the app works without face detection; retry with
`npm run setup:models`.

## Google Photos (optional)

Google Photos needs the small local server in `server/` (ASP.NET Core,
.NET 10). It handles the Google sign-in and streams the photos you pick
straight to the browser. It keeps nothing: the access token and the list of
picked items live in memory for up to an hour, and Start over signs you out.

One-time setup in the [Google Cloud console](https://console.cloud.google.com/):

1. Create a project and enable the **Google Photos Picker API**.
2. Under **Google Auth Platform → Branding/Audience**, set up the consent
   screen as **External**, publishing status **Testing**, and add your own
   Google account (and any testers) as **test users**.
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
on a phone over Wi-Fi; phones can use their own gallery picker instead.

## Scripts

| Command             | What it does                          |
| ------------------- | ------------------------------------- |
| `npm run dev`       | Start the dev server                  |
| `npm run dev:phone` | Dev server over HTTPS on your network |
| `npm run build`     | Production build into `dist/`         |
| `npm run preview`   | Serve the production build locally    |
| `npm run lint`      | ESLint                                |
| `npm run typecheck` | TypeScript, no output                 |
| `npm test`          | Unit tests (Vitest)                   |
| `npm run format`    | Prettier                              |

## Project layout

```
server/
  Momento.Server/        ASP.NET Core: Google sign-in and media pass-through
  Momento.Server.Tests/  xUnit tests
src/
  app/              App shell, screens, Start over
  components/       Shared UI components
  features/media/     Picking files and folders, limits, metadata, thumbnails
  features/analysis/  Quality scores, near-duplicates, faces, video moments, device check
  features/context/   Reads the optional "What's this for?" text
  features/wizard/    Preference wizard shared by all modules
  features/edit/      Change requests in plain words, and edit controls
  features/output/    Variations, previews, undo, downloads, quality choice
  features/post/      Insta post module
  features/album/     E-album module: layouts, print and digital PDF
  features/music/     Song decoding, BPM, beats, energy, best 30 seconds
  features/story/     Story video: cut plan, live preview, audio mix, MP4 encoding
  features/google/    Google Photos picker flow (talks to the local server)
  lib/render/         Recipes, face-aware crops, looks (filters), text, page rendering
  lib/              Small shared helpers (canvas, formatting, ids)
  test/             Test setup
  styles.css        Design tokens and base styles
```

## Status

| Milestone          | Status |
| ------------------ | ------ |
| 0. Project setup   | Done   |
| 1. Media ingestion | Done   |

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

It copies the files in, runs `npm ci`, lint, typecheck, tests and build, then
commits and tags `milestone-N`. It never pushes. On Windows, run it from Git
Bash.

## Privacy

- Media never leaves the device and is kept only in memory for the open tab.
- No cookies, local storage, analytics or third-party scripts.
- The dev and preview servers send cross-origin isolation headers (COOP and
  COEP), which the video encoder fallback needs and which block third-party
  resources from loading into the page.

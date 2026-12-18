# Milestone 8: polish and hardening

## What was built

- **Error boundary** (`components/ErrorBoundary.tsx`): if a screen crashes
  (for example running out of memory on a phone), you get "Something went
  wrong" with a button back. Your photos stay loaded.
- **Smaller first load**: the post, album and story screens load on first
  use. The main bundle is about 85 KB gzipped.
- **Accessibility**: a "Skip to content" link, and focus moves to each new
  screen's heading. Live regions for progress were already in place.
- **Story video**:
  - A Quality menu (4K, 2K, 1080p, 720p, up to what the video supports),
    so slow or low-memory devices can render faster.
  - The screen is kept awake while a video or PDF renders, where the
    browser supports it (Wake Lock API).
  - On Safari, which can't apply canvas filters while drawing, the chosen
    look is baked into each photo once (`story/grade.ts`).
- **Album**: a clear message if a PDF fails to render, usually for lack of
  memory, with what to try.
- **README**: rewritten as the project's guide. It covers how to use the
  app, the architecture, browser support, troubleshooting, Google Photos
  setup and the milestone status.

## Checked

- 93 web tests and 12 server tests pass; lint, typecheck and build are
  clean.
- In Chrome (desktop and a 390 px phone viewport): the library, the post
  wizard and results, and album and story previews all work with no page
  errors.

## Still worth checking on real devices

I could only run Chromium here. Please try:

- Safari on an iPhone: the gallery picker, HEIC photos, a story video
  (WebCodecs) and "Save to gallery".
- Firefox on desktop: a story video; it may use the ffmpeg.wasm fallback at
  720p.
- Google Photos end to end with your OAuth client.

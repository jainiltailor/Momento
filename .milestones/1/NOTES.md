# Milestone 1: media ingestion

## What was built

- **Library screen** (Home → Get started): add photos and videos, see them in
  capture order, remove any item, and see usage against the limits.
- **Pickers**: "Choose from gallery" on phones (the phone's own photo picker,
  including iCloud Photos on iPhone), "Choose files" and "Choose a folder" on
  desktop, plus drag-and-drop of files and whole folders.
- **Limits** (`src/features/media/limits.ts`): 100 items, 2 GB, 10-minute
  videos. Files over a limit are skipped with one short notice per reason.
  Duplicates (same name, size and modified time) are skipped. Hidden system
  files such as `.DS_Store` and `Thumbs.db` are ignored silently.
- **Reading** (`read.ts`): photos are decoded with `createImageBitmap`; HEIC is
  converted to JPEG with heic2any only when the browser can't decode it
  (Safari can). Videos are opened in a hidden `<video>` for size, length and a
  thumbnail frame. Up to 3 files are read at once.
- **Capture dates**: EXIF `DateTimeOriginal` for photos; the `mvhd` creation
  time for MP4/MOV, read from small slices of the file. Falls back to the
  file's modified time.
- **Start over** in the header clears everything and revokes object URLs.
  Reads still in progress are discarded.

## Try it

```bash
npm run dev
```

Pick a mix of photos (include an iPhone HEIC if you have one), a couple of
videos and a non-media file. On a phone use `npm run dev:phone`.

## Known limits

- Unreadable files (for example HEVC videos in a browser without HEVC support)
  are removed with a notice rather than kept.
- heic2any is about 1.3 MB; it is only downloaded the first time a HEIC photo
  needs converting.

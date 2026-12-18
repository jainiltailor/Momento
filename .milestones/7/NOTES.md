# Milestone 7: Google Photos

## What was built

- **Local server** (`server/Momento.Server`, ASP.NET Core minimal API,
  .NET 10): `npm run server` starts it on `http://localhost:5080`. The Vite
  dev and preview servers proxy `/api` to it, so the browser only ever talks
  to its own origin. That keeps cookies simple and works with the
  cross-origin isolation headers.
- **Sign-in** (`Google/OAuth.cs`): authorization code flow with PKCE (S256),
  asking only for `photospicker.mediaitems.readonly`, with online access, so
  no refresh token is ever issued. State is checked on the callback.
- **Picker** (`Google/PickerClient.cs`, `Google/Endpoints.cs`):
  - `POST /api/google/sessions` creates a picker session.
  - `GET /api/google/sessions/{id}` is polled until the user is done.
  - `GET /api/google/sessions/{id}/items` lists the picked items. Base URLs
    stay on the server; the browser gets name, type, size and date.
  - `GET /api/google/media/{session}/{item}` streams the bytes straight
    through: `=d` for photos (original, with Exif minus location), `=dv` for
    videos.
  - `DELETE /api/google/sessions/{id}` and `POST /api/google/signout`
    (revokes the token).
- **Nothing stored** (`Google/SessionStore.cs`): the access token, the
  pending sign-in and the picked items' URLs live in an in-memory cache with
  a one-hour sliding expiry, behind an HttpOnly session cookie (gone when
  the browser closes). Logs are at Warning level, so no URLs or file names
  are logged. Responses carry `Cross-Origin-Resource-Policy: same-origin`.
- **Web app** (`src/features/google/`): a "Google Photos" button next to
  Choose files and Choose a folder, shown only when the server is running
  and set up.
  - The sign-in opens in a popup, and the app watches the server for the
    result (cross-origin isolation cuts the link to popups).
  - Google's picker opens in the same popup and closes itself when you're
    done.
  - Picked files then go through the normal library pipeline: limits,
    HEIC, dates, analysis. Downloads stop at the 100-item and 2 GB limits,
    with a note.
  - Start over also signs you out.

## Set up

Follow "Google Photos (optional)" in the README: enable the Picker API,
configure the consent screen in Testing mode with yourself as a test user,
create a Web OAuth client with redirect `http://localhost:5173/api/google/callback`,
then `dotnet user-secrets set` the client ID and secret.

## Tests

- Server: 12 xUnit tests, covering the PKCE challenge against the RFC 7636
  test vector, the authorize URL, session creation and polling config,
  paging, content URLs, expired tokens, the cookie, sign-in required and
  state checks.
- Web: 3 tests of the flow (sign-in popup, waiting, limits, session
  clean-up, blocked popup).
- By hand: server plus `vite preview`, checking status, the redirect to
  Google, the cookie and 401 before sign-in.

## Known limits

- I couldn't reach Google from my build environment, so the real sign-in
  and picking haven't been run end to end. Please try it once you've set up
  the OAuth client, and tell me what happens.
- Works on the computer running the app (Google allows only localhost or a
  public HTTPS domain as a redirect), not on a phone over Wi-Fi.
- In Testing mode only your listed test users can sign in. A public launch
  needs Google's verification.
- `run.sh 7` and later need the .NET 10 SDK.

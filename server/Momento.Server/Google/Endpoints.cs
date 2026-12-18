using Microsoft.Extensions.Options;

namespace Momento.Server.Google;

/// <summary>
/// /api/google: sign-in, picker sessions and a pass-through for the picked
/// files. The browser can't fetch Google Photos content itself (it needs the
/// access token in a header and isn't served for cross-origin use), so the
/// server streams each file straight through without storing it.
/// </summary>
public static class Endpoints
{
    public static void MapGooglePhotos(this IEndpointRouteBuilder app)
    {
        var api = app.MapGroup("/api/google");

        api.MapGet("/status", (HttpContext ctx, SessionStore store, IOptions<GoogleOptions> options) =>
        {
            var session = store.Find(ctx.Request.Cookies[SessionStore.CookieName]);
            return Results.Ok(new { configured = options.Value.IsConfigured, signedIn = session?.SignedIn == true });
        });

        api.MapGet("/start", (HttpContext ctx, SessionStore store, OAuth oauth, IOptions<GoogleOptions> options) =>
        {
            if (!options.Value.IsConfigured) return Results.Text(Page("Google Photos isn't set up on this server. See the README."), "text/html", statusCode: 503);
            var session = store.Find(ctx.Request.Cookies[SessionStore.CookieName]);
            if (session is null)
            {
                var (id, created) = store.Create();
                session = created;
                ctx.Response.Cookies.Append(SessionStore.CookieName, id, new CookieOptions
                {
                    HttpOnly = true,
                    SameSite = SameSiteMode.Lax,
                    Secure = ctx.Request.IsHttps,
                    Path = "/api/google",
                    // A session cookie: gone when the browser closes.
                });
            }
            session.PendingState = OAuth.RandomToken();
            session.PendingVerifier = OAuth.RandomToken(48);
            return Results.Redirect(oauth.AuthorizeUrl(session.PendingState, session.PendingVerifier));
        });

        api.MapGet("/callback", async (HttpContext ctx, SessionStore store, OAuth oauth, string? code, string? state, string? error, CancellationToken ct) =>
        {
            var session = store.Find(ctx.Request.Cookies[SessionStore.CookieName]);
            if (error is not null) return Results.Text(Page("Sign-in was cancelled. You can close this window."), "text/html");
            if (session is null || code is null || state is null || state != session.PendingState || session.PendingVerifier is null)
            {
                return Results.Text(Page("Sign-in expired. Close this window and try again."), "text/html", statusCode: 400);
            }
            var verifier = session.PendingVerifier;
            session.PendingState = null;
            session.PendingVerifier = null;
            try
            {
                var token = await oauth.ExchangeCodeAsync(code, verifier, ct);
                session.AccessToken = token.AccessToken;
                session.TokenExpires = DateTimeOffset.UtcNow.AddSeconds(token.ExpiresIn);
            }
            catch (GoogleApiException e)
            {
                return Results.Text(Page(e.Message), "text/html", statusCode: 502);
            }
            return Results.Text(Page("Signed in to Google Photos. You can close this window.", close: true), "text/html");
        });

        api.MapPost("/sessions", (HttpContext ctx, SessionStore store, PickerClient picker, CancellationToken ct) =>
            WithToken(ctx, store, async (session, token) =>
            {
                var created = await picker.CreateSessionAsync(token, ct);
                session.Picked.TryAdd(created.Id, []);
                return Results.Ok(new
                {
                    id = created.Id,
                    pickerUri = created.PickerUri,
                    pollIntervalMs = PollingConfig.ToMilliseconds(created.PollingConfig?.PollInterval, 3000),
                    timeoutMs = PollingConfig.ToMilliseconds(created.PollingConfig?.TimeoutIn, 600_000),
                });
            }));

        api.MapGet("/sessions/{id}", (string id, HttpContext ctx, SessionStore store, PickerClient picker, CancellationToken ct) =>
            WithToken(ctx, store, async (session, token) =>
            {
                if (!session.Picked.ContainsKey(id)) return Results.NotFound();
                var s = await picker.GetSessionAsync(token, id, ct);
                return Results.Ok(new { mediaItemsSet = s.MediaItemsSet });
            }));

        api.MapGet("/sessions/{id}/items", (string id, HttpContext ctx, SessionStore store, PickerClient picker, CancellationToken ct) =>
            WithToken(ctx, store, async (session, token) =>
            {
                if (!session.Picked.ContainsKey(id)) return Results.NotFound();
                var items = await picker.ListItemsAsync(token, id, ct);
                session.Picked[id] = items.ToDictionary(i => i.Id);
                // Base URLs stay on the server; the browser gets only what it shows.
                return Results.Ok(items.Select(i => new
                {
                    id = i.Id,
                    type = i.Type == "VIDEO" ? "video" : "image",
                    filename = i.MediaFile.Filename ?? i.Id,
                    mimeType = i.MediaFile.MimeType,
                    createTime = i.CreateTime,
                    width = i.MediaFile.MediaFileMetadata?.Width,
                    height = i.MediaFile.MediaFileMetadata?.Height,
                    ready = i.Type != "VIDEO" || i.MediaFile.MediaFileMetadata?.VideoMetadata?.ProcessingStatus is null or "READY",
                }));
            }));

        api.MapGet("/media/{sessionId}/{itemId}", (string sessionId, string itemId, HttpContext ctx, SessionStore store, PickerClient picker, CancellationToken ct) =>
            WithToken(ctx, store, async (session, token) =>
            {
                if (!session.Picked.TryGetValue(sessionId, out var items) || !items.TryGetValue(itemId, out var item))
                {
                    return Results.NotFound();
                }
                var upstream = await picker.OpenContentAsync(token, item, ct);
                ctx.Response.RegisterForDispose(upstream);
                var type = upstream.Content.Headers.ContentType?.MediaType ?? item.MediaFile.MimeType ?? "application/octet-stream";
                ctx.Response.Headers.CacheControl = "no-store";
                if (upstream.Content.Headers.ContentLength is { } len) ctx.Response.ContentLength = len;
                // Streamed straight through: nothing is buffered to disk.
                return Results.Stream(await upstream.Content.ReadAsStreamAsync(ct), type);
            }));

        api.MapDelete("/sessions/{id}", (string id, HttpContext ctx, SessionStore store, PickerClient picker, CancellationToken ct) =>
            WithToken(ctx, store, async (session, token) =>
            {
                if (session.Picked.TryRemove(id, out _)) await picker.DeleteSessionAsync(token, id, ct);
                return Results.NoContent();
            }));

        api.MapPost("/signout", async (HttpContext ctx, SessionStore store, OAuth oauth, CancellationToken ct) =>
        {
            var id = ctx.Request.Cookies[SessionStore.CookieName];
            var session = store.Find(id);
            if (session?.AccessToken is { } token) await oauth.RevokeAsync(token, ct);
            if (id is not null) store.Remove(id);
            ctx.Response.Cookies.Delete(SessionStore.CookieName, new CookieOptions { Path = "/api/google" });
            return Results.NoContent();
        });
    }

    private static async Task<IResult> WithToken(HttpContext ctx, SessionStore store, Func<BrowserSession, string, Task<IResult>> action)
    {
        var session = store.Find(ctx.Request.Cookies[SessionStore.CookieName]);
        if (session is null || !session.SignedIn || session.AccessToken is null)
        {
            return Results.Json(new { error = "Sign in to Google Photos first." }, statusCode: 401);
        }
        try
        {
            return await action(session, session.AccessToken);
        }
        catch (GoogleApiException e)
        {
            if (e.Status == 401) session.AccessToken = null;
            return Results.Json(new { error = e.Message }, statusCode: e.Status);
        }
    }

    /// <summary>A tiny page for the sign-in popup.</summary>
    internal static string Page(string message, bool close = false) => $$"""
        <!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Momento</title><style>body{font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;background:#fbf8f4;color:#1f1b2e}p{max-width:22rem;text-align:center;font-size:1.1rem}</style></head>
        <body><p>{{System.Net.WebUtility.HtmlEncode(message)}}</p>{{(close ? "<script>setTimeout(()=>window.close(),800)</script>" : "")}}</body></html>
        """;
}

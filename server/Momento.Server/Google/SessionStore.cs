using System.Collections.Concurrent;
using Microsoft.Extensions.Caching.Memory;

namespace Momento.Server.Google;

/// <summary>
/// What the server holds for one browser tab, in memory only: the access
/// token, the pending sign-in, and the picked items' URLs. Nothing is written
/// to disk or logs, and everything expires after an hour of inactivity.
/// </summary>
public sealed class BrowserSession
{
    public string? AccessToken { get; set; }
    public DateTimeOffset TokenExpires { get; set; }
    public string? PendingState { get; set; }
    public string? PendingVerifier { get; set; }

    /// <summary>Picked items per picker session id, by item id.</summary>
    public ConcurrentDictionary<string, Dictionary<string, PickedMediaItem>> Picked { get; } = new();

    public bool SignedIn => AccessToken is not null && TokenExpires > DateTimeOffset.UtcNow.AddSeconds(30);

    public void Forget()
    {
        AccessToken = null;
        PendingState = null;
        PendingVerifier = null;
        Picked.Clear();
    }
}

public sealed class SessionStore(IMemoryCache cache)
{
    public const string CookieName = "momento_gp";
    private static readonly TimeSpan Idle = TimeSpan.FromHours(1);

    public BrowserSession? Find(string? id) =>
        id is not null && cache.TryGetValue<BrowserSession>(Key(id), out var s) ? s : null;

    public (string Id, BrowserSession Session) Create()
    {
        var id = OAuth.RandomToken(24);
        var session = new BrowserSession();
        cache.Set(Key(id), session, new MemoryCacheEntryOptions { SlidingExpiration = Idle });
        return (id, session);
    }

    public void Remove(string id)
    {
        if (Find(id) is { } s) s.Forget();
        cache.Remove(Key(id));
    }

    private static string Key(string id) => $"gp:{id}";
}

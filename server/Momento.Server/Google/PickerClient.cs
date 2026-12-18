using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json.Serialization;

namespace Momento.Server.Google;

/// <summary>The Google Photos Picker API: sessions, picked items, and their bytes.</summary>
public sealed class PickerClient(HttpClient http)
{
    public const string Base = "https://photospicker.googleapis.com/v1";

    private static HttpRequestMessage Request(HttpMethod method, string url, string token)
    {
        var req = new HttpRequestMessage(method, url);
        req.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return req;
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response, CancellationToken ct)
    {
        if (!response.IsSuccessStatusCode)
        {
            var status = (int)response.StatusCode;
            throw new GoogleApiException(
                status == 401 ? "Your Google sign-in has expired. Sign in again." : $"Google Photos returned an error ({status}).",
                status == 401 ? 401 : 502);
        }
        return await response.Content.ReadFromJsonAsync<T>(ct) ?? throw new GoogleApiException("Empty response from Google Photos.");
    }

    public async Task<PickingSession> CreateSessionAsync(string token, CancellationToken ct)
    {
        using var req = Request(HttpMethod.Post, $"{Base}/sessions", token);
        req.Content = JsonContent.Create(new { });
        using var res = await http.SendAsync(req, ct);
        return await ReadAsync<PickingSession>(res, ct);
    }

    public async Task<PickingSession> GetSessionAsync(string token, string sessionId, CancellationToken ct)
    {
        using var req = Request(HttpMethod.Get, $"{Base}/sessions/{Uri.EscapeDataString(sessionId)}", token);
        using var res = await http.SendAsync(req, ct);
        return await ReadAsync<PickingSession>(res, ct);
    }

    public async Task DeleteSessionAsync(string token, string sessionId, CancellationToken ct)
    {
        using var req = Request(HttpMethod.Delete, $"{Base}/sessions/{Uri.EscapeDataString(sessionId)}", token);
        using var _ = await http.SendAsync(req, ct);
    }

    /// <summary>All picked items of a session, following page tokens.</summary>
    public async Task<List<PickedMediaItem>> ListItemsAsync(string token, string sessionId, CancellationToken ct)
    {
        var items = new List<PickedMediaItem>();
        string? page = null;
        for (var guard = 0; guard < 50; guard++)
        {
            var url = $"{Base}/mediaItems?sessionId={Uri.EscapeDataString(sessionId)}&pageSize=100";
            if (page is not null) url += $"&pageToken={Uri.EscapeDataString(page)}";
            using var req = Request(HttpMethod.Get, url, token);
            using var res = await http.SendAsync(req, ct);
            var body = await ReadAsync<MediaItemsPage>(res, ct);
            items.AddRange(body.MediaItems ?? []);
            page = body.NextPageToken;
            if (string.IsNullOrEmpty(page)) break;
        }
        return items;
    }

    /// <summary>
    /// The content URL for an item: "=d" downloads a photo with its Exif data
    /// (Google removes location), "=dv" a video.
    /// </summary>
    public static string ContentUrl(PickedMediaItem item) =>
        item.MediaFile.BaseUrl + (item.Type == "VIDEO" ? "=dv" : "=d");

    /// <summary>Open the item's bytes as a stream. The caller disposes the response.</summary>
    public async Task<HttpResponseMessage> OpenContentAsync(string token, PickedMediaItem item, CancellationToken ct)
    {
        var req = Request(HttpMethod.Get, ContentUrl(item), token);
        var res = await http.SendAsync(req, HttpCompletionOption.ResponseHeadersRead, ct);
        if (!res.IsSuccessStatusCode)
        {
            var status = (int)res.StatusCode;
            res.Dispose();
            throw new GoogleApiException($"Could not download this item ({status}).", status == 401 ? 401 : 502);
        }
        return res;
    }
}

public sealed record PickingSession(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("pickerUri")] string? PickerUri,
    [property: JsonPropertyName("pollingConfig")] PollingConfig? PollingConfig,
    [property: JsonPropertyName("expireTime")] string? ExpireTime,
    [property: JsonPropertyName("mediaItemsSet")] bool MediaItemsSet);

public sealed record PollingConfig(
    [property: JsonPropertyName("pollInterval")] string? PollInterval,
    [property: JsonPropertyName("timeoutIn")] string? TimeoutIn)
{
    /// <summary>Durations come as strings like "5s" or "1.5s".</summary>
    public static int ToMilliseconds(string? duration, int fallback)
    {
        if (string.IsNullOrEmpty(duration) || !duration.EndsWith('s')) return fallback;
        return double.TryParse(duration[..^1], System.Globalization.CultureInfo.InvariantCulture, out var s)
            ? (int)Math.Round(s * 1000)
            : fallback;
    }
}

public sealed record MediaItemsPage(
    [property: JsonPropertyName("mediaItems")] List<PickedMediaItem>? MediaItems,
    [property: JsonPropertyName("nextPageToken")] string? NextPageToken);

public sealed record PickedMediaItem(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("createTime")] string? CreateTime,
    [property: JsonPropertyName("type")] string? Type,
    [property: JsonPropertyName("mediaFile")] MediaFile MediaFile);

public sealed record MediaFile(
    [property: JsonPropertyName("baseUrl")] string BaseUrl,
    [property: JsonPropertyName("mimeType")] string? MimeType,
    [property: JsonPropertyName("filename")] string? Filename,
    [property: JsonPropertyName("mediaFileMetadata")] MediaFileMetadata? MediaFileMetadata);

public sealed record MediaFileMetadata(
    [property: JsonPropertyName("width")] int? Width,
    [property: JsonPropertyName("height")] int? Height,
    [property: JsonPropertyName("videoMetadata")] VideoMetadata? VideoMetadata);

public sealed record VideoMetadata([property: JsonPropertyName("processingStatus")] string? ProcessingStatus);

using System.Net;
using System.Text;
using Momento.Server.Google;

namespace Momento.Server.Tests;

internal sealed class FakeHandler(Func<HttpRequestMessage, HttpResponseMessage> respond) : HttpMessageHandler
{
    public List<HttpRequestMessage> Requests { get; } = [];

    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        Requests.Add(request);
        return Task.FromResult(respond(request));
    }

    public static HttpResponseMessage Json(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status) { Content = new StringContent(json, Encoding.UTF8, "application/json") };
}

public class PickerClientTests
{
    [Fact]
    public async Task CreateSession_sends_the_token_and_reads_polling_config()
    {
        var handler = new FakeHandler(_ => FakeHandler.Json("""
            {"id":"s1","pickerUri":"https://photos.google.com/picker/s1","pollingConfig":{"pollInterval":"5s","timeoutIn":"1800s"},"mediaItemsSet":false}
            """));
        var client = new PickerClient(new HttpClient(handler));
        var s = await client.CreateSessionAsync("tok", CancellationToken.None);
        Assert.Equal("s1", s.Id);
        Assert.Equal(5000, PollingConfig.ToMilliseconds(s.PollingConfig?.PollInterval, 0));
        Assert.Equal(1_800_000, PollingConfig.ToMilliseconds(s.PollingConfig?.TimeoutIn, 0));
        Assert.Equal("Bearer tok", handler.Requests[0].Headers.Authorization?.ToString());
        Assert.Equal(HttpMethod.Post, handler.Requests[0].Method);
    }

    [Fact]
    public async Task ListItems_follows_page_tokens()
    {
        var handler = new FakeHandler(req => req.RequestUri!.Query.Contains("pageToken=p2")
            ? FakeHandler.Json("""{"mediaItems":[{"id":"b","type":"VIDEO","mediaFile":{"baseUrl":"https://lh3/b","mimeType":"video/mp4","filename":"b.mp4"}}]}""")
            : FakeHandler.Json("""{"mediaItems":[{"id":"a","type":"PHOTO","createTime":"2024-07-01T10:00:00Z","mediaFile":{"baseUrl":"https://lh3/a","mimeType":"image/jpeg","filename":"a.jpg","mediaFileMetadata":{"width":4032,"height":3024}}}],"nextPageToken":"p2"}"""));
        var client = new PickerClient(new HttpClient(handler));
        var items = await client.ListItemsAsync("tok", "s1", CancellationToken.None);
        Assert.Equal(["a", "b"], items.Select(i => i.Id));
        Assert.Equal(4032, items[0].MediaFile.MediaFileMetadata?.Width);
        Assert.Equal(2, handler.Requests.Count);
    }

    [Fact]
    public void ContentUrl_downloads_photos_with_d_and_videos_with_dv()
    {
        var photo = new PickedMediaItem("a", null, "PHOTO", new MediaFile("https://lh3/a", "image/jpeg", "a.jpg", null));
        var video = photo with { Type = "VIDEO", MediaFile = photo.MediaFile with { BaseUrl = "https://lh3/v" } };
        Assert.Equal("https://lh3/a=d", PickerClient.ContentUrl(photo));
        Assert.Equal("https://lh3/v=dv", PickerClient.ContentUrl(video));
    }

    [Fact]
    public async Task Expired_tokens_become_401_errors()
    {
        var client = new PickerClient(new HttpClient(new FakeHandler(_ => FakeHandler.Json("{}", HttpStatusCode.Unauthorized))));
        var e = await Assert.ThrowsAsync<GoogleApiException>(() => client.GetSessionAsync("tok", "s1", CancellationToken.None));
        Assert.Equal(401, e.Status);
    }
}

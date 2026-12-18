using System.Net;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Momento.Server.Tests;

public class EndpointTests(WebApplicationFactory<Program> factory) : IClassFixture<WebApplicationFactory<Program>>
{
    private HttpClient Client(bool configured = false) =>
        factory.WithWebHostBuilder(b =>
        {
            b.UseSetting("AllowedHosts", "*");
            if (configured)
            {
                b.UseSetting("Google:ClientId", "test-client");
                b.UseSetting("Google:ClientSecret", "test-secret");
            }
        }).CreateClient(new WebApplicationFactoryClientOptions { AllowAutoRedirect = false });

    [Fact]
    public async Task Status_reports_not_configured_without_credentials()
    {
        var status = await Client().GetFromJsonAsync<Dictionary<string, bool>>("/api/google/status");
        Assert.False(status!["configured"]);
        Assert.False(status["signedIn"]);
    }

    [Fact]
    public async Task Start_sets_a_session_cookie_and_redirects_to_google()
    {
        var res = await Client(configured: true).GetAsync("/api/google/start");
        Assert.Equal(HttpStatusCode.Redirect, res.StatusCode);
        Assert.StartsWith("https://accounts.google.com/", res.Headers.Location!.ToString());
        var cookie = res.Headers.GetValues("Set-Cookie").Single();
        Assert.Contains("momento_gp=", cookie);
        Assert.Contains("httponly", cookie.ToLowerInvariant());
        Assert.DoesNotContain("expires", cookie.ToLowerInvariant());
    }

    [Fact]
    public async Task Picker_endpoints_need_a_sign_in()
    {
        var client = Client(configured: true);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.PostAsync("/api/google/sessions", null)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/google/media/s/i")).StatusCode);
    }

    [Fact]
    public async Task Callback_with_a_wrong_state_is_rejected()
    {
        var res = await Client(configured: true).GetAsync("/api/google/callback?code=x&state=nope");
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Responses_carry_isolation_friendly_headers()
    {
        var res = await Client().GetAsync("/api/health");
        Assert.Equal("same-origin", res.Headers.GetValues("Cross-Origin-Resource-Policy").Single());
    }
}

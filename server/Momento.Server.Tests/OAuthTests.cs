using Momento.Server.Google;

namespace Momento.Server.Tests;

public class OAuthTests
{
    [Fact]
    public void CodeChallenge_matches_the_RFC_7636_example()
    {
        // RFC 7636, Appendix B.
        Assert.Equal("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM", OAuth.CodeChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk"));
    }

    [Fact]
    public void RandomToken_is_url_safe_and_unique()
    {
        var a = OAuth.RandomToken();
        var b = OAuth.RandomToken();
        Assert.NotEqual(a, b);
        Assert.Matches("^[A-Za-z0-9_-]{43}$", a);
    }

    [Fact]
    public void AuthorizeUrl_asks_only_for_the_picker_scope_with_PKCE()
    {
        var oauth = new OAuth(new HttpClient(), new GoogleOptions { ClientId = "cid", ClientSecret = "s", RedirectUri = "http://localhost:5173/api/google/callback" });
        var url = new Uri(oauth.AuthorizeUrl("st", "verifier"));
        var q = System.Web.HttpUtility.ParseQueryString(url.Query);
        Assert.Equal("accounts.google.com", url.Host);
        Assert.Equal(GoogleOptions.Scope, q["scope"]);
        Assert.Equal("S256", q["code_challenge_method"]);
        Assert.Equal(OAuth.CodeChallenge("verifier"), q["code_challenge"]);
        Assert.Equal("online", q["access_type"]);
        Assert.Equal("st", q["state"]);
    }
}

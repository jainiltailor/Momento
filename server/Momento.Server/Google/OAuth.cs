using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json.Serialization;

namespace Momento.Server.Google;

/// <summary>OAuth 2.0 authorization code flow with PKCE against Google.</summary>
public sealed class OAuth(HttpClient http, GoogleOptions options)
{
    public const string AuthorizeEndpoint = "https://accounts.google.com/o/oauth2/v2/auth";
    public const string TokenEndpoint = "https://oauth2.googleapis.com/token";
    public const string RevokeEndpoint = "https://oauth2.googleapis.com/revoke";

    /// <summary>A random URL-safe string for state and PKCE verifiers.</summary>
    public static string RandomToken(int bytes = 32) => Base64Url(RandomNumberGenerator.GetBytes(bytes));

    /// <summary>The S256 code challenge for a PKCE verifier (RFC 7636).</summary>
    public static string CodeChallenge(string verifier) => Base64Url(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));

    public static string Base64Url(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    public string AuthorizeUrl(string state, string verifier)
    {
        var query = new Dictionary<string, string>
        {
            ["client_id"] = options.ClientId,
            ["redirect_uri"] = options.RedirectUri,
            ["response_type"] = "code",
            ["scope"] = GoogleOptions.Scope,
            ["state"] = state,
            ["code_challenge"] = CodeChallenge(verifier),
            ["code_challenge_method"] = "S256",
            // Only the access token is needed, for this session; no refresh token is requested.
            ["access_type"] = "online",
            ["include_granted_scopes"] = "true",
            ["prompt"] = "select_account",
        };
        return AuthorizeEndpoint + "?" + string.Join("&", query.Select(kv => $"{kv.Key}={Uri.EscapeDataString(kv.Value)}"));
    }

    public async Task<TokenResponse> ExchangeCodeAsync(string code, string verifier, CancellationToken ct)
    {
        using var response = await http.PostAsync(TokenEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["code"] = code,
            ["client_id"] = options.ClientId,
            ["client_secret"] = options.ClientSecret,
            ["redirect_uri"] = options.RedirectUri,
            ["grant_type"] = "authorization_code",
            ["code_verifier"] = verifier,
        }), ct);
        if (!response.IsSuccessStatusCode)
        {
            throw new GoogleApiException($"Sign-in failed ({(int)response.StatusCode}).");
        }
        return await response.Content.ReadFromJsonAsync<TokenResponse>(ct)
            ?? throw new GoogleApiException("Sign-in failed (empty token).");
    }

    public async Task RevokeAsync(string accessToken, CancellationToken ct)
    {
        using var _ = await http.PostAsync(RevokeEndpoint, new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["token"] = accessToken,
        }), ct);
    }
}

public sealed record TokenResponse(
    [property: JsonPropertyName("access_token")] string AccessToken,
    [property: JsonPropertyName("expires_in")] int ExpiresIn,
    [property: JsonPropertyName("scope")] string? Scope);

public sealed class GoogleApiException(string message, int status = 502) : Exception(message)
{
    public int Status { get; } = status;
}

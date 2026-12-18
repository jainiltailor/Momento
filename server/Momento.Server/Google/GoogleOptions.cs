namespace Momento.Server.Google;

/// <summary>OAuth client settings. Set them with user-secrets or environment variables, never in git.</summary>
public sealed class GoogleOptions
{
    public string ClientId { get; set; } = "";
    public string ClientSecret { get; set; } = "";

    /// <summary>Must match an "Authorized redirect URI" of the OAuth client exactly.</summary>
    public string RedirectUri { get; set; } = "http://localhost:5173/api/google/callback";

    public bool IsConfigured => !string.IsNullOrWhiteSpace(ClientId) && !string.IsNullOrWhiteSpace(ClientSecret);

    public const string Scope = "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";
}

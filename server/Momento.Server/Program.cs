using Momento.Server.Google;

var builder = WebApplication.CreateBuilder(args);

builder.Services.Configure<GoogleOptions>(builder.Configuration.GetSection("Google"));
builder.Services.AddSingleton(sp => sp.GetRequiredService<Microsoft.Extensions.Options.IOptions<GoogleOptions>>().Value);
builder.Services.AddMemoryCache();
builder.Services.AddSingleton<SessionStore>();
builder.Services.AddHttpClient<OAuth>();
builder.Services.AddHttpClient<PickerClient>(c => c.Timeout = TimeSpan.FromMinutes(10));

var app = builder.Build();

// Same headers as the web app, so responses can be used under cross-origin isolation.
app.Use(async (ctx, next) =>
{
    ctx.Response.Headers["Cross-Origin-Resource-Policy"] = "same-origin";
    ctx.Response.Headers["X-Content-Type-Options"] = "nosniff";
    ctx.Response.Headers["Referrer-Policy"] = "no-referrer";
    await next();
});

app.MapGet("/api/health", () => Results.Ok(new { ok = true }));
app.MapGooglePhotos();

app.Run();

/// <summary>Exposed for integration tests.</summary>
public partial class Program;

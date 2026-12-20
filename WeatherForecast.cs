using System;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;

namespace Pulpit4;

// Use the clock's location, current conditions and Warsaw time. No client-supplied URLs.
internal static class WeatherForecast
{
    internal const string Url = Main.WeatherUrl + "&forecast_days=7"
        + "&hourly=temperature_2m,weather_code,is_day,precipitation_probability"
        + "&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max";
    static readonly HttpClient Client = new() {
        Timeout = TimeSpan.FromSeconds(8), MaxResponseContentBufferSize = 512 * 1024
    };
    static readonly SemaphoreSlim Gate = new(1,1);
    static JsonElement? cached;
    static DateTimeOffset updated, next;
    static bool stale;

    internal static void Map(WebApplication app)
    {
        app.MapGet("/api/forecast", async (CancellationToken cancel) => {
            await Gate.WaitAsync(cancel);
            try {
                if (DateTimeOffset.UtcNow >= next) {
                    try {
                        using var response = JsonDocument.Parse(await Client.GetStringAsync(Url, cancel));
                        var data = response.RootElement;
                        if (!HasTimes(data,"hourly") && !HasTimes(data,"daily"))
                            throw new JsonException("Empty forecast");
                        cached = data.Clone();
                        updated = DateTimeOffset.UtcNow;
                        next = updated.AddMinutes(10);
                        stale = false;
                    } catch (Exception e) when (!cancel.IsCancellationRequested &&
                             e is HttpRequestException or TaskCanceledException or JsonException) {
                        next = DateTimeOffset.UtcNow.AddSeconds(30);
                        stale = true;
                    }
                }
                if (DateTimeOffset.UtcNow - updated > TimeSpan.FromHours(3)) cached = null;
                return new { updated, stale, data=cached };
            } finally { Gate.Release(); }
        });
    }

    static bool HasTimes(JsonElement data,string section) =>
        data.ValueKind == JsonValueKind.Object && data.TryGetProperty(section,out var values) &&
        values.ValueKind == JsonValueKind.Object && values.TryGetProperty("time",out var times) &&
        times.ValueKind == JsonValueKind.Array && times.GetArrayLength() > 0;
}

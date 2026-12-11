using System;
using System.Collections.Generic;
using System.IO;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace Pulpit4;

internal static class DiscordPairing
{
    internal const string AppId = "1580715236959457323";
    static readonly HttpClient Client = new(new HttpClientHandler { AllowAutoRedirect = false });
    static readonly string TokenFile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Pulpit4", "discord.dat");
    static Window? dialog;

    internal static string? Load()
    {
        try {
            return Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(TokenFile), null, DataProtectionScope.CurrentUser));
        } catch (Exception ex) when (ex is IOException or CryptographicException or UnauthorizedAccessException) {
            return null;
        }
    }

    internal static void Save(string token)
    {
        var encrypted = ProtectedData.Protect(Encoding.UTF8.GetBytes(token), null, DataProtectionScope.CurrentUser);
        Directory.CreateDirectory(Path.GetDirectoryName(TokenFile)!);
        File.WriteAllBytes(TokenFile + ".tmp", encrypted);
        File.Move(TokenFile + ".tmp", TokenFile, true);
    }

    internal static async Task<string> Exchange(string code, string secret, CancellationToken ct)
    {
        using var form = new FormUrlEncodedContent(new Dictionary<string,string> {
            ["client_id"] = AppId, ["client_secret"] = secret,
            ["grant_type"] = "authorization_code", ["code"] = code,
            ["redirect_uri"] = "http://127.0.0.1:8765/callback"
        });
        using var result = await Client.PostAsync("https://discord.com/api/oauth2/token", form, ct);
        using var json = JsonDocument.Parse(await result.Content.ReadAsStringAsync(ct));
        if (!result.IsSuccessStatusCode) {
            var reason = json.RootElement.TryGetProperty("error", out var error) ? error.GetString() : "";
            return reason switch {
                "invalid_client" => "invalid_client",
                "invalid_grant" => "invalid_grant",
                _ => "token_error"
            };
        }
        return json.RootElement.GetProperty("access_token").GetString() ?? "token_error";
    }

    internal static void Show()
    {
        if (dialog != null) { dialog.Activate(); return; }
        var body = new StackPanel { Margin = new Thickness(24) };
        var intro = new TextBlock { Text = $"Pulpit44   ·   {AppId}", FontSize = 19, FontWeight = FontWeights.SemiBold };
        body.Children.Add(intro);
        body.Children.Add(new TextBlock { Text = "Wklej tajny klucz klienta z zakładki OAuth2 aplikacji Pulpit44. Po kliknięciu zatwierdź dostęp w Discordzie.", Margin = new Thickness(0,12,0,10) });
        var secret = new PasswordBox { FontSize = 18, Padding = new Thickness(8) };
        body.Children.Add(secret);
        var button = new Button { Content = "Połącz z Discordem", Margin = new Thickness(0,14,0,10) };
        body.Children.Add(button);
        var hint = new TextBlock { Text = "Windows zapisze zaszyfrowany token dostępu. Klucz klienta jest używany tylko przy łączeniu." };
        body.Children.Add(hint);
        var window = new Window {
            Title = "Pulpit 4 · Discord", Width = 470, SizeToContent = SizeToContent.Height,
            WindowStartupLocation = WindowStartupLocation.CenterScreen, Background = new SolidColorBrush(Color.FromRgb(25,28,40)),
            Content = body, ResizeMode = ResizeMode.NoResize
        };
        dialog = window;
        var cancel = new CancellationTokenSource();
        window.Closed += (_,_) => { cancel.Cancel(); dialog = null; };
        button.Click += async (_,_) => {
            var value = secret.Password.Trim();
            secret.Clear();
            if (value.Length < 16 || value == AppId || value.Contains("://") || value.Contains(' ')) {
                hint.Text = "Sprawdź, czy w polu znajduje się tajny klucz klienta aplikacji Pulpit44."; return;
            }
            button.IsEnabled = false;
            hint.Text = "Czekam na zgodę w aplikacji Discord na komputerze…";
            try {
                var response = await DiscordVoice.Read(secret:value, cancellation:cancel.Token);
                hint.Text = response.Status switch {
                    "idle" => "Połączono. Dołącz do rozmowy, żeby zobaczyć uczestników.",
                    "connected" => "Połączono. Sterowanie jest dostępne na telefonie.",
                    "invalid_client" => "Discord odrzucił dane aplikacji (invalid_client). Sprawdź, czy klucz pochodzi z OAuth2 aplikacji Pulpit44.",
                    "invalid_grant" => "Kod zgody wygasł lub został odrzucony. Połącz ponownie.",
                    "connection" => "Otwórz Discord na tym samym koncie Windows.",
                    "consent" => "Discord nie udzielił zgody RPC lub upłynął czas oczekiwania.",
                    "authentication" => "Discord odrzucił uwierzytelnienie sesji RPC.",
                    "permissions" => "Sesja przyjęta. Discord nie udostępnił danych głosowych.",
                    "storage" => "Windows nie zapisał tokenu w profilu użytkownika.",
                    _ => "Nie udało się pobrać tokenu z Discorda. Sprawdź połączenie internetowe."
                };
                if (response.Status is "connected" or "idle") {
                    secret.Visibility = Visibility.Collapsed;
                    button.Visibility = Visibility.Collapsed;
                }
            } finally { button.IsEnabled = true; }
        };
        window.Show();
        window.Activate();
        secret.Focus();
    }
}

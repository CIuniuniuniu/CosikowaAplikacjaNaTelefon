using System;
using System.Diagnostics;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace Pulpit4;

internal static class UsbStartup
{
    internal static async Task Run(bool quiet)
    {
        var folder = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Pulpit4");
        Directory.CreateDirectory(folder);
        var status = Path.Combine(folder, "usb-status.txt");
        var errors = Path.Combine(folder, "usb-error.log");
        var label = new TextBlock {
            Text = "Uruchamianie połączenia USB…", FontSize = 16,
            TextWrapping = TextWrapping.Wrap, Foreground = Brushes.White,
            Margin = new Thickness(0, 12, 0, 18)
        };
        var body = new StackPanel { Margin = new Thickness(22) };
        body.Children.Add(new TextBlock {
            Text = "Pulpit 4   /   USB", FontSize = 19, FontWeight = FontWeights.SemiBold,
            Foreground = new SolidColorBrush(Color.FromRgb(150, 228, 194))
        });
        body.Children.Add(label);
        var progress = new ProgressBar { Height = 4, IsIndeterminate = true };
        body.Children.Add(progress);
        var window = new Window {
            Title = "Pulpit 4 USB", Width = 450, SizeToContent = SizeToContent.Height,
            WindowStartupLocation = WindowStartupLocation.CenterScreen, ShowInTaskbar = false,
            ResizeMode = ResizeMode.NoResize, Background = new SolidColorBrush(Color.FromRgb(20, 32, 36)),
            Content = body
        };
        if (!quiet) window.Show();
        var script = Path.Combine(AppContext.BaseDirectory, "Panel-USB.ps1");
        if (!File.Exists(script)) throw new FileNotFoundException("Brak pliku Panel-USB.ps1. Pobierz pełny instalator.");
        var start = new ProcessStartInfo(Path.Combine(Environment.SystemDirectory, @"WindowsPowerShell\v1.0\powershell.exe")) {
            UseShellExecute = false, CreateNoWindow = true, WorkingDirectory = AppContext.BaseDirectory
        };
        foreach (var arg in new[] { "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script })
            start.ArgumentList.Add(arg);
        var previousStatus = File.GetLastWriteTimeUtc(status);
        var previousError = File.GetLastWriteTimeUtc(errors);
        using var controller = Process.Start(start) ?? throw new IOException("Windows nie uruchomił obsługi USB.");
        if (quiet) return;
        var watch = Stopwatch.StartNew();
        var lastMessage = "";
        while (window.IsVisible) {
            await Task.Delay(350);
            try {
                if (File.GetLastWriteTimeUtc(errors) > previousError) {
                    var lines = File.ReadAllLines(errors);
                    if (lines.Length > 0) { label.Text = lines[^1]; break; }
                }
                if (File.GetLastWriteTimeUtc(status) > previousStatus) {
                    var message = File.ReadAllText(status).Trim();
                    if (message.Length > 20) {
                        lastMessage = message.Substring(20);
                        label.Text = lastMessage;
                        if (lastMessage.StartsWith("Telefon potwierdzil", StringComparison.Ordinal)) {
                            label.Text = "Połączono. Panel działa na telefonie.";
                            await Task.Delay(1300);
                            return;
                        }
                    }
                }
            } catch (IOException) { continue; }
            if (controller.HasExited && controller.ExitCode != 0) {
                label.Text = $"Windows zakończył uruchamianie panelu (kod {controller.ExitCode}). Sprawdź Historię ochrony w Zabezpieczeniach Windows.";
                break;
            }
            if (watch.Elapsed.TotalSeconds > 45 && lastMessage.Length == 0) {
                label.Text = "Brak odpowiedzi programu USB. Jeśli Windows wyświetlił powiadomienie o blokadzie, sprawdź Historię ochrony.";
                break;
            }
        }
        progress.Visibility = Visibility.Collapsed;
        while (window.IsVisible) await Task.Delay(250);
    }
}

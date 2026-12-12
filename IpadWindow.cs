using System;
using System.Linq;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace Pulpit4;

internal sealed class IpadWindow : Window
{
    internal IpadWindow(Main host)
    {
        Title = "Pulpit 4 · iPad";
        Width = 480;
        SizeToContent = SizeToContent.Height;
        WindowStartupLocation = WindowStartupLocation.CenterScreen;
        Background = new SolidColorBrush(Color.FromRgb(14, 19, 24));
        var body = new StackPanel { Margin = new Thickness(28) };
        Content = body;
        TextBlock Line(string text, int size = 15)
        {
            var line = new TextBlock { Text = text, FontSize = size, Margin = new Thickness(0, 5, 0, 10) };
            body.Children.Add(line);
            return line;
        }
        Line("Pulpit 4   /   iPad", 26);
        Line("Wybierz domową sieć komputera. Podłącz iPada do tej samej sieci Wi-Fi.");
        var networks = NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.OperationalStatus == OperationalStatus.Up)
            .Select(n => new { n.Name, Info = n.GetIPProperties() })
            .OrderByDescending(n => n.Info.GatewayAddresses.Any(g => g.Address.AddressFamily == AddressFamily.InterNetwork))
            .SelectMany(n => n.Info.UnicastAddresses.Where(u => IpadAccess.IsPrivate(u.Address))
                .Select(u => new { Label = n.Name + "   " + u.Address, Access = new IpadAccess(u.Address, u.IPv4Mask) }))
            .ToList();
        if (networks.Count == 0)
        {
            Line("Brak lokalnego adresu IPv4. Połącz komputer z routerem i uruchom panel ponownie.");
            return;
        }
        var choices = new ComboBox { ItemsSource = networks.Select(n => n.Label), SelectedIndex = 0, FontSize = 16, Padding = new Thickness(6) };
        body.Children.Add(choices);
        var button = new Button { Content = "Uruchom panel", Margin = new Thickness(0, 15, 0, 8) };
        body.Children.Add(button);
        var instructions = Line("Połączenie HTTP działa do zamknięcia tego okna. Używaj zaufanej sieci domowej.");
        var address = Line("", 22);
        var code = Line("", 28);
        code.Foreground = Brushes.LightGreen;
        IpadAccess? active = null;
        button.Click += async (_, _) =>
        {
            if (active == null)
            {
                button.IsEnabled = choices.IsEnabled = false;
                var access = networks[choices.SelectedIndex].Access;
                try { await host.StartUsb("", access); }
                catch (Exception ex)
                {
                    instructions.Text = "Nie udało się uruchomić panelu. " + ex.Message;
                    button.IsEnabled = choices.IsEnabled = true;
                    return;
                }
                active = access;
                button.IsEnabled = true;
                button.Content = "Odłącz urządzenie i wygeneruj nowy kod";
                address.Text = $"http://{access.Address}:{IpadAccess.Port}";
            }
            instructions.Text = "Wpisz adres w Safari, a następnie jednorazowy kod. Zostaw to okno otwarte.";
            code.Text = active.Reset();
        };
        Closed += (_, _) => Application.Current.Shutdown();
    }
}

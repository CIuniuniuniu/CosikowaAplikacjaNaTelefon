using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Windows;

namespace Pulpit4;
public partial class App : System.Windows.Application
{
    protected override async void OnStartup(StartupEventArgs e)
    {
        base.OnStartup(e);
        try{
            if(e.Args.Contains("--start-usb") || string.Equals(Path.GetFileName(Environment.ProcessPath),"START-USB.exe",StringComparison.OrdinalIgnoreCase)){
                var powershell=Path.Combine(Environment.SystemDirectory,@"WindowsPowerShell\v1.0\powershell.exe");
                Process.Start(new ProcessStartInfo(powershell){
                    Arguments="-NoProfile -NonInteractive -ExecutionPolicy Bypass -File \""+Path.Combine(AppContext.BaseDirectory,"Panel-USB.ps1")+"\"",
                    UseShellExecute=true,WindowStyle=ProcessWindowStyle.Hidden,WorkingDirectory=AppContext.BaseDirectory
                });
                Shutdown();
                return;
            }
            var window=new Main();
            MainWindow=window;
            if(!e.Args.Contains("--usb")){
                window.Show();
                return;
            }
            window.ShowInTaskbar=false;
            var token=Environment.GetEnvironmentVariable("PULPIT4_SESSION");
            Environment.SetEnvironmentVariable("PULPIT4_SESSION",null);
            if(token?.Length!=64)throw new InvalidOperationException("Uruchom panel przez START-USB.exe.");
            await window.StartUsb(token);
        }catch(Exception ex){
            var dir=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Pulpit4");
            Directory.CreateDirectory(dir);
            File.AppendAllText(Path.Combine(dir,"usb-error.log"),$"{DateTime.Now:s} {ex.Message}{Environment.NewLine}");
            if(!e.Args.Contains("--usb"))System.Windows.MessageBox.Show(ex.Message,"Pulpit 4 USB");
            Shutdown(1);
        }
    }
}

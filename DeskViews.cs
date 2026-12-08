using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;
namespace Pulpit4;
public partial class Main
{
    string view="Muzyka",musicUrl="";
    DateTime weatherDue;
    static readonly HttpClient weatherClient=new(){Timeout=TimeSpan.FromSeconds(9)};
    static readonly string[] views={"Muzyka","Na co dzień","Zegar"};
    string PrefPath=>Path.Combine(folder,"widok.json");
    void InitViews(){
        try{
            var saved=JsonSerializer.Deserialize<string[]>(File.ReadAllText(PrefPath));
            if(saved is {Length:2}){view=views.Contains(saved[0])?saved[0]:views[0];musicUrl=saved[1]??"";}
        }catch(IOException){}catch(JsonException){}catch(UnauthorizedAccessException){}
        MusicLink.Text=musicUrl;
        foreach(var title in views){
            var b=new Button{Content=title};b.Click+=(_,_)=>{view=title;ShowView();SavePrefs();SettingsPane.Visibility=Visibility.Collapsed;};Modes.Children.Add(b);
        }
        ShowView();
    }
    void ShowView(){
        MusicView.Visibility=view=="Muzyka"?Visibility.Visible:Visibility.Collapsed;
        DailyView.Visibility=view=="Na co dzień"?Visibility.Visible:Visibility.Collapsed;
        ClockView.Visibility=view=="Zegar"?Visibility.Visible:Visibility.Collapsed;
        Clock.Visibility=view=="Zegar"?Visibility.Collapsed:Visibility.Visible;
        BigClock.Text=DateTime.Now.ToString("HH:mm");
        foreach(Button b in Modes.Children)b.FontWeight=b.Content.Equals(view)?FontWeights.Bold:FontWeights.Normal;
        if(view=="Zegar")_=UpdateWeather();
    }
    void OpenSettings(object sender,RoutedEventArgs e)=>SettingsPane.Visibility=SettingsPane.IsVisible?Visibility.Collapsed:Visibility.Visible;
    void ToggleSound(object sender,RoutedEventArgs e)=>SoundPane.Visibility=SoundPane.IsVisible?Visibility.Collapsed:Visibility.Visible;
    void SavePrefs(){
        try{Directory.CreateDirectory(folder);File.WriteAllText(PrefPath,JsonSerializer.Serialize(new[]{view,musicUrl}));}
        catch(Exception ex){Status.Text=ex.Message;}
    }
    static string? SpotifyUri(string url){
        if(!Uri.TryCreate(url,UriKind.Absolute,out var u)||u.Scheme!="https"||u.Host!="open.spotify.com")return null;
        var match=System.Text.RegularExpressions.Regex.Match(u.AbsolutePath,@"^/(?:intl-[a-z]+/)?(track|album|playlist|artist)/([A-Za-z0-9]+)/?$");
        return match.Success?$"spotify:{match.Groups[1].Value}:{match.Groups[2].Value}":null;
    }
    void SaveMusic(object sender,RoutedEventArgs e){
        var url=MusicLink.Text.Trim();
        if(url!="" && SpotifyUri(url)==null){Status.Text="Wklej link do utworu, albumu, wykonawcy lub playlisty z open.spotify.com.";return;}
        musicUrl=url;SavePrefs();SettingsPane.Visibility=Visibility.Collapsed;
    }
    internal const string WeatherUrl="https://api.open-meteo.com/v1/forecast?latitude=50.52&longitude=22.14&current=temperature_2m,apparent_temperature,weather_code,is_day&timezone=Europe%2FWarsaw";
    async System.Threading.Tasks.Task UpdateWeather(){
        if(DateTime.UtcNow<weatherDue)return;weatherDue=DateTime.UtcNow.AddMinutes(10);
        try{
            using var doc=JsonDocument.Parse(await weatherClient.GetStringAsync(WeatherUrl));var c=doc.RootElement.GetProperty("current");
            var condition=Condition(c.GetProperty("weather_code").GetInt32(),c.GetProperty("is_day").GetInt32()!=0);
            Outside.Text=$"{condition}   {c.GetProperty("temperature_2m").GetDouble():0.#}°C";
            Feels.Text=$"Odczuwalna {c.GetProperty("apparent_temperature").GetDouble():0.#}°C";
            Observed.Text="Open-Meteo · "+c.GetProperty("time").GetString()?.Replace('T',' ');
        }catch{Observed.Text="Brak aktualizacji · ponowienie za minutę";if(Feels.Text=="")Outside.Text="Pogoda niedostępna";weatherDue=DateTime.UtcNow.AddMinutes(1);}
    }
    static string Condition(int code,bool day)=>code switch{
        0=>day?"☀ Słonecznie":"☾ Bezchmurnie",1 or 2=>"⛅ Przejaśnienia",3=>"☁ Pochmurno",45 or 48=>"🌫 Mgła",
        >=71 and <=77 or 85 or 86=>"❄ Śnieg",>=95=>"⚡ Burza",>=51 and <=57=>"🌧 Mżawka",>=61 and <=82=>"🌧 Deszcz",_=>"☁"};
    void InstallBraveHold(Button b){
        var timer=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(550)};bool held=false;
        timer.Tick+=(_,_)=>{timer.Stop();held=true;b.ReleaseMouseCapture();BraveMenu(b);};
        b.PreviewTouchDown+=(_,e)=>{e.Handled=true;held=false;b.CaptureTouch(e.TouchDevice);timer.Start();};
        b.PreviewTouchUp+=(_,e)=>{
            e.Handled=true;timer.Stop();b.ReleaseTouchCapture(e.TouchDevice);
            if(!held)Launch(b,e);held=false;
        };
        b.LostTouchCapture+=(_,_)=>timer.Stop();
        b.PreviewMouseLeftButtonDown+=(_,_)=>{held=false;timer.Start();};
        b.PreviewMouseLeftButtonUp+=(_,_)=>timer.Stop();b.MouseLeave+=(_,_)=>timer.Stop();
        b.Click+=(sender,e)=>{timer.Stop();if(!held)Launch(sender,e);held=false;};
        b.PreviewMouseRightButtonUp+=(_,e)=>{e.Handled=true;BraveMenu(b);};
        System.Windows.Input.Stylus.SetIsPressAndHoldEnabled(b,false);
    }
    record Link(string Name,string Url,string Profile="");
    static IEnumerable<Link> Emails(){
        string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BraveSoftware","Brave-Browser","User Data");
        if(!Directory.Exists(root))return Array.Empty<Link>();
        var links=new List<Link>();
        foreach(var directory in Directory.GetDirectories(root)){
            string file=Path.Combine(directory,"Bookmarks");if(!File.Exists(file))continue;
            try{
                using var doc=JsonDocument.Parse(File.ReadAllText(file));
                foreach(var node in doc.RootElement.GetProperty("roots").EnumerateObject())Walk(node.Value,false);
                void Walk(JsonElement node,bool gm){
                    if(node.ValueKind!=JsonValueKind.Object)return;
                    var name=node.TryGetProperty("name",out var n)?n.GetString():"";
                    if(node.TryGetProperty("children",out var children)){
                        foreach(var child in children.EnumerateArray())Walk(child,gm||string.Equals(name,"GM",StringComparison.OrdinalIgnoreCase));
                    }else if(gm && node.TryGetProperty("url",out var u) && Uri.TryCreate(u.GetString(),UriKind.Absolute,out var uri) && uri.Scheme is "http" or "https")
                        links.Add(new Link(name??uri.Host,uri.AbsoluteUri,Path.GetFileName(directory)));
                }
            }catch(IOException){}catch(JsonException){}catch(UnauthorizedAccessException){}
        }
        return links;
    }
    void BraveMenu(Button b){
        var menu=new ContextMenu{PlacementTarget=b,Placement=System.Windows.Controls.Primitives.PlacementMode.Bottom};
        MenuItem Item(Link link){var item=new MenuItem{Header=link.Name,MinHeight=44};item.Click+=(_,_)=>OpenBrave(link);return item;}
        foreach(var link in new[]{new Link("Messenger","https://www.messenger.com/"),new Link("YouTube","https://www.youtube.com/"),new Link("Instagram","https://www.instagram.com/")})menu.Items.Add(Item(link));
        var mail=new MenuItem{Header="✉  Maile · GM",MinHeight=44};
        try{foreach(var link in Emails())mail.Items.Add(Item(link));}catch(Exception ex){Status.Text=ex.Message;}
        if(mail.Items.Count==0)mail.Items.Add(new MenuItem{Header="Dodaj zakładki do folderu GM w Brave.",IsEnabled=false});
        menu.Items.Add(mail);menu.IsOpen=true;
    }
    static string BraveJa(){
        string path=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BraveSoftware","Brave-Browser","User Data","Local State");
        using var state=JsonDocument.Parse(File.ReadAllText(path));
        foreach(var entry in state.RootElement.GetProperty("profile").GetProperty("info_cache").EnumerateObject()){
            if(entry.Value.TryGetProperty("name",out var name) && string.Equals(name.GetString()?.Trim(),"ja",StringComparison.OrdinalIgnoreCase))return entry.Name;
        }
        throw new InvalidOperationException("W Brave brakuje profilu o nazwie „ja”. Sprawdź nazwę w ustawieniach profili Brave.");
    }
    void OpenBrave(Link link){
        try{
            string config=Path.Combine(folder,"Brave.path");
            string? exe=File.Exists(config)?File.ReadAllText(config):null;
            exe??=new[]{Environment.SpecialFolder.ProgramFiles,Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.LocalApplicationData}
                .Select(p=>Path.Combine(Environment.GetFolderPath(p),"BraveSoftware","Brave-Browser","Application","brave.exe")).FirstOrDefault(File.Exists);
            var info=new ProcessStartInfo(exe??"brave.exe"){UseShellExecute=true};
            info.ArgumentList.Add("--profile-directory="+(link.Profile==""?BraveJa():link.Profile));
            if(link.Url!="")info.ArgumentList.Add(link.Url);Process.Start(info);
        }catch(Exception ex){Status.Text=ex.Message;}
    }
}

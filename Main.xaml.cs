using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Media.Imaging;
using Windows.Storage.Streams;
using System.Collections.Generic;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Shapes;
using System.Windows.Threading;
using Windows.Media.Control;
using Screen=System.Windows.Forms.Screen;
using Session=Windows.Media.Control.GlobalSystemMediaTransportControlsSession;
using Manager=Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager;
namespace Pulpit4;
public partial class Main:Window
{
    readonly string folder=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Pulpit4");
    readonly DispatcherTimer timer=new(){Interval=TimeSpan.FromSeconds(2)};
    readonly List<Ring> meters=new();
    readonly Ring dial=new("GŁOŚNOŚĆ",new SolidColorBrush(Color.FromRgb(68,214,44)),true);
    Manager? manager;
    Session? session;
    bool busy;
    string currentAlbum="";
    string? artworkKey;
    Guid trackId;
    bool canSeek;
    double trackSeconds;
    void ArrangeDesk(){
        bool wide=ActualWidth>=590;
        Desk.ColumnDefinitions[0].Width=new GridLength(wide?1.12:1,GridUnitType.Star);
        Desk.ColumnDefinitions[1].Width=wide?new GridLength(1,GridUnitType.Star):new GridLength(0);
        Performance.Margin=new Thickness(0,0,wide?12:0,0);
        Grid.SetRow(Controls,wide?0:1);Grid.SetColumn(Controls,wide?1:0);
    }
    async Task Artwork(string key,IRandomAccessStreamReference? thumbnail){
        if(key==artworkKey && Cover.Source!=null)return;
        if (key != artworkKey) trackId = Guid.NewGuid();
        artworkKey=key;Cover.Source=null;
        if(thumbnail==null)return;
        try{
            using var stream=await thumbnail.OpenReadAsync();
            if(stream.Size==0 || stream.Size>8*1024*1024)return;
            using var reader=new DataReader(stream.GetInputStreamAt(0));
            uint count=await reader.LoadAsync((uint)stream.Size);
            byte[] data=new byte[count];reader.ReadBytes(data);
            using var memory=new MemoryStream(data);
            var image=new BitmapImage();image.BeginInit();image.DecodePixelWidth=180;
            image.CacheOption=BitmapCacheOption.OnLoad;image.StreamSource=memory;image.EndInit();image.Freeze();
            Cover.Source=image;
        }catch(Exception){Cover.Source=null;}
    }
    DateTime nextQuota;
    Screen CurrentScreen=>Screen.FromHandle(new WindowInteropHelper(this).Handle);
    public Main(){
        InitializeComponent();
        InitViews();
        SizeChanged+=(_,_)=>ArrangeDesk();
        var brands=new ResourceDictionary{Source=new Uri("pack://application:,,,/Pulpit4;component/Brand.xaml",UriKind.Absolute)};
        SpotifyMark.Source=(DrawingImage)brands["spotify"];
        DialHost.Child=dial;
        dial.Changed+=n=>{if(AudioLevel.Read(n)==null){dial.Set(null);Status.Text="Windows nie udostępnia urządzenia audio.";}};
        foreach(var (name,color) in new[]{("CPU","#44D62C"),("GPU","#A58BFF"),("RAM","#FFAD57")}){
            var ring=new Ring(name,(Brush)new BrushConverter().ConvertFromString(color)!);
            Meters.Children.Add(new Viewbox{Child=ring,Height=90,StretchDirection=StretchDirection.DownOnly});meters.Add(ring);
        }
        foreach(var name in new[]{"Brave","Discord","Spotify","League of Legends","Eksplorator","ChatGPT"}){
            var icon=name switch{"Brave"=>"brave","Discord"=>"discord","Spotify"=>"spotify","League of Legends"=>"leagueoflegends","Eksplorator"=>"folder",_=>"openai"};
            var content=new StackPanel{Orientation=Orientation.Horizontal};
            content.Children.Add(new Image{Source=(DrawingImage)brands[icon],Width=24,Height=24,Margin=new Thickness(0,0,10,0)});
            content.Children.Add(new TextBlock{Text=name=="League of Legends"?"League":name});
            var button=new Button{Content=content,Tag=name,ToolTip=name,Padding=new Thickness(6)};
            System.Windows.Automation.AutomationProperties.SetName(button,name);if(name=="Brave")InstallBraveHold(button);else button.Click+=Launch;Apps.Children.Add(button);
        }
        Loaded+=async (_,_)=>{
            timer.Tick+=async (_,_)=>await Refresh();timer.Start();await Refresh();};
        Closed+=(_,_)=>{timer.Stop();if(usb!=null)_=usb.StopAsync();};
    }
    async Task Refresh(){
        Clock.Text=DateTime.Now.ToString("HH:mm");
        BigClock.Text=Clock.Text;
        if(view=="Zegar")_=UpdateWeather();
        if(busy)return;busy=true;
        try{
            if(view=="Muzyka"){
                if(SoundPane.IsVisible){
                    var audio=AudioLevel.Read();
                    if(!dial.IsMouseCaptured && !dial.AreAnyTouchesCaptured)dial.Set(audio?.Percent);
                    AudioTitle.Text=audio?.Muted==true?"Dźwięk komputera · wyciszony":"Dźwięk komputera";
                    Mute.Content=audio.HasValue?(audio.Value.Muted?"Włącz dźwięk":"Wycisz"):"Wycisz / włącz";
                }
                await RefreshMedia();
            }else if(view=="Na co dzień"){
                var values=await Task.Run(Hardware.Metrics);
                for(int i=0;i<Math.Min(values.Length,meters.Count);i++)meters[i].Set(values[i]);
                if(DateTime.UtcNow>=nextQuota){nextQuota=DateTime.UtcNow.AddMinutes(1);Quota.Text=await Task.Run(Quotas.Read);}
            }
        }catch(Exception e){Status.Text=e.Message;}finally{busy=false;}
    }
    async Task RefreshMedia(){
        try{
            manager??=await Manager.RequestAsync();
            session=manager.GetSessions().FirstOrDefault(s=>s.SourceAppUserModelId.Contains("Spotify",StringComparison.OrdinalIgnoreCase));
            if(session!=null){
                var data=await session.TryGetMediaPropertiesAsync();
                var info=session.GetPlaybackInfo();
                Track.Text=string.IsNullOrWhiteSpace(data.Title)?"Spotify":data.Title;Artist.Text=data.Artist;currentAlbum=data.AlbumTitle??"";
                Play.Content=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?"\uE769":"\uE768";
                System.Windows.Automation.AutomationProperties.SetName(Play,Play.Content.Equals("\uE769")?"Pauza":"Wznów");
                try{
                    canSeek = false;
                    var timeline=session.GetTimelineProperties();
                    trackSeconds = (timeline.EndTime - timeline.StartTime).TotalSeconds;
                    canSeek = trackSeconds > 0 && info.Controls.IsPlaybackPositionEnabled;
                    double rate=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?(info.PlaybackRate??1):0;
                    var progress=Playback.Timeline(timeline.StartTime,timeline.EndTime,timeline.Position,timeline.LastUpdatedTime,DateTimeOffset.UtcNow,rate);
                    Timeline.Visibility=progress.HasValue?Visibility.Visible:Visibility.Collapsed;
                    if(progress is {} v){Progress.Value=v.Percent;Times.Text=v.Label;}
                }catch{Timeline.Visibility=Visibility.Collapsed;}
                await Artwork(data.Title+"\n"+data.Artist+"\n"+data.AlbumTitle,data.Thumbnail);
                Play.IsEnabled=info.Controls.IsPlayPauseToggleEnabled || (info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?info.Controls.IsPauseEnabled:info.Controls.IsPlayEnabled);Prev.IsEnabled=info.Controls.IsPreviousEnabled;Next.IsEnabled=info.Controls.IsNextEnabled;return;
            }
        }catch{manager=null;session=null;}
        Cover.Source=null;artworkKey=null;Timeline.Visibility=Visibility.Collapsed;
        Track.Text="Włącz muzykę";Artist.Text="Rozpocznij odtwarzanie w aplikacji Spotify na PC.";Play.Content="\uE768";Play.IsEnabled=Prev.IsEnabled=Next.IsEnabled=false;
    }
    static async Task<bool> ToggleMedia(Session current){
        var info=current.GetPlaybackInfo();
        if(info.Controls.IsPlayPauseToggleEnabled && await current.TryTogglePlayPauseAsync())return true;
        return info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?
            await current.TryPauseAsync():await current.TryPlayAsync();
    }
    async void MediaClick(object sender,RoutedEventArgs e){
        var s=session;if(s==null)return;
        try{bool ok=sender==Play?await ToggleMedia(s):sender==Prev?await s.TrySkipPreviousAsync():await s.TrySkipNextAsync();if(!ok)Status.Text="Spotify odrzuciło polecenie.";}
        catch(Exception ex){Status.Text=ex.Message;}
    }
    void Volume(object sender,RoutedEventArgs e)=>Hardware.Volume(byte.Parse((string)((Button)sender).Tag));
    void Lock(object sender,RoutedEventArgs e){
        if(!Hardware.LockWorkStation())Status.Text="Windows odrzucił blokadę.";
    }
    void Launch(object sender,RoutedEventArgs e){
        string name=(string)((Button)sender).Tag;
        if(name=="Brave"){OpenBrave(new Link("Brave",""));return;}
        if(name=="League of Legends"){
            try{LaunchLeague();}catch(Exception ex){Status.Text=ex.Message;}return;
        }
        string target=name switch{"Brave"=>"brave.exe","Discord"=>"discord://","Spotify"=>"spotify:","Eksplorator"=>"explorer.exe","ChatGPT"=>@"shell:AppsFolder\OpenAI.ChatGPT-Desktop_2p2nqsd0c76g0!ChatGPT","Limity"=>"https://chatgpt.com/codex/settings/usage","League of Legends"=>@"C:\Riot Games\League of Legends\LeagueClient.exe",_=>throw new ArgumentException()};
        string config=System.IO.Path.Combine(folder,name+".path");
        try{
            bool custom=name is "Brave" or "Discord" or "Spotify" or "League of Legends";
            if(custom && File.Exists(config))target=File.ReadAllText(config);
            try{Process.Start(new ProcessStartInfo(target){UseShellExecute=true});}
            catch when(custom){
                var picker=new Microsoft.Win32.OpenFileDialog{Title="Wskaż program "+name,Filter="Aplikacja Windows|*.exe"};
                if(picker.ShowDialog(this)!=true)return;
                Process.Start(new ProcessStartInfo(picker.FileName){UseShellExecute=true});
                Directory.CreateDirectory(folder);File.WriteAllText(config,picker.FileName);
            }
        }catch(Exception ex){Status.Text=ex.Message;}
    }
    void LaunchLeague(){
        string config=System.IO.Path.Combine(folder,"RiotClient.path");
        string? exe=File.Exists(config)?File.ReadAllText(config):null;
        var metadata=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData),"Riot Games","RiotClientInstalls.json");
        if(!File.Exists(exe) && File.Exists(metadata)){
            using var doc=JsonDocument.Parse(File.ReadAllText(metadata));
            foreach(var key in new[]{"rc_live","rc_default"}){
                if(doc.RootElement.TryGetProperty(key,out var field) && File.Exists(field.GetString())){exe=field.GetString();break;}
            }
        }
        if(!File.Exists(exe))exe=DriveInfo.GetDrives().Where(d=>d.DriveType==DriveType.Fixed).Select(d=>System.IO.Path.Combine(d.Name,"Riot Games","Riot Client","RiotClientServices.exe")).FirstOrDefault(File.Exists);
        if(!File.Exists(exe)){
            var picker=new Microsoft.Win32.OpenFileDialog{Title="Wskaż RiotClientServices.exe na komputerze",Filter="Riot Client|RiotClientServices.exe"};
            if(picker.ShowDialog()!=true)return;
            exe=picker.FileName;Directory.CreateDirectory(folder);File.WriteAllText(config,exe);
        }
        var launch=new ProcessStartInfo(exe){UseShellExecute=false};
        launch.ArgumentList.Add("--launch-product=league_of_legends");launch.ArgumentList.Add("--launch-patchline=live");
        using var riot = Process.Start(launch);
        if (riot == null) return;

        const string launcher = @"C:\Program Files (x86)\Overwolf\OverwolfLauncher.exe";
        try
        {
            var addon = new ProcessStartInfo(launcher) { UseShellExecute = false };
            addon.ArgumentList.Add("-launchapp");
            addon.ArgumentList.Add("pibhbkkgefgheeglaeemkkfjlhidhcedalapdggh");
            using var overwolf = Process.Start(addon);
        }
        catch (System.ComponentModel.Win32Exception)
        {
            Status.Text = "Riot uruchomiony. Sprawdź instalację Overwolf w Program Files (x86).";
        }
    }

    async Task<bool> SeekSpotify(string? value)
    {
        var parts = value?.Split('.');
        var player = session;
        if (player == null || parts?.Length != 2 || !Guid.TryParse(parts[0], out var expected)
            || expected != trackId || !int.TryParse(parts[1], out int position) || position is < 0 or > 10000)
            return false;
        try
        {
            var song = await player.TryGetMediaPropertiesAsync();
            if (expected != trackId || artworkKey != song.Title + "\n" + song.Artist + "\n" + song.AlbumTitle
                || !player.GetPlaybackInfo().Controls.IsPlaybackPositionEnabled) return false;
            var timeline = player.GetTimelineProperties();
            var length = timeline.EndTime - timeline.StartTime;
            if (length <= TimeSpan.Zero) return false;
            var target = timeline.StartTime.Ticks + (long)(length.Ticks * (position / 10000.0));
            if (timeline.MaxSeekTime > timeline.MinSeekTime)
                target = Math.Clamp(target, timeline.MinSeekTime.Ticks, timeline.MaxSeekTime.Ticks);
            return await player.TryChangePlaybackPositionAsync(target);
        }
        catch (Exception) { return false; }
    }
    void Full(bool on){WindowState=WindowState.Normal;WindowStyle=on?WindowStyle.None:WindowStyle.SingleBorderWindow;WindowState=on?WindowState.Maximized:WindowState.Normal;}
    void Fullscreen(object sender,RoutedEventArgs e)=>Full(WindowStyle!=WindowStyle.None);
    protected override void OnPreviewKeyDown(System.Windows.Input.KeyEventArgs e){base.OnPreviewKeyDown(e);if(e.Key==System.Windows.Input.Key.Escape && WindowStyle==WindowStyle.None)Full(false);}
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd,IntPtr after,int x,int y,int w,int h,uint flags);
    void Move(Screen target){var a=target.WorkingArea;SetWindowPos(new WindowInteropHelper(this).Handle,IntPtr.Zero,a.Left,a.Top,Math.Min(980,a.Width),Math.Min(750,a.Height),0x14);}
    void MoveScreen(object sender,RoutedEventArgs e){
        var screens=Screen.AllScreens;
        if(screens.Length<2){Status.Text="Windows widzi jeden ekran. Połącz telefon w spacedesk i wybierz Rozszerz.";return;}
        var current=CurrentScreen.DeviceName;bool full=WindowStyle==WindowStyle.None;Full(false);
        Move(screens[(Array.FindIndex(screens,s=>s.DeviceName==current)+1)%screens.Length]);if(full)Full(true);
    }
}

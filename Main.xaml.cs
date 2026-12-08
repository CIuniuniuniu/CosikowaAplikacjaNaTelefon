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
public record Profile(string Name,string Device,Mode Mode,bool Full);
public partial class Main:Window
{
    readonly string folder=System.IO.Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Pulpit4");
    List<Profile> profiles=new();
    readonly DispatcherTimer timer=new(){Interval=TimeSpan.FromSeconds(2)};
    readonly List<Ring> meters=new();
    readonly Ring dial=new("GŁOŚNOŚĆ",new SolidColorBrush(Color.FromRgb(68,214,44)),true);
    Manager? manager;
    Session? session;
    bool busy;
    string? artworkKey;
    void ArrangeDesk(){
        bool wide=ActualWidth>=590;
        Desk.ColumnDefinitions[0].Width=new GridLength(wide?1.12:1,GridUnitType.Star);
        Desk.ColumnDefinitions[1].Width=wide?new GridLength(1,GridUnitType.Star):new GridLength(0);
        Performance.Margin=new Thickness(0,0,wide?12:0,0);
        Grid.SetRow(Controls,wide?0:1);Grid.SetColumn(Controls,wide?1:0);
    }
    async Task Artwork(string key,IRandomAccessStreamReference? thumbnail){
        if(key==artworkKey && Cover.Source!=null)return;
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
        var brands=new ResourceDictionary{Source=new Uri("Brand.xaml",UriKind.Relative)};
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
        try{profiles=JsonSerializer.Deserialize<List<Profile>>(File.ReadAllText(System.IO.Path.Combine(folder,"profile.json")))??new();}catch(IOException){}catch(JsonException){}catch(UnauthorizedAccessException){}
        profiles=profiles.Where(p=>p!=null && !string.IsNullOrWhiteSpace(p.Name) && !string.IsNullOrEmpty(p.Device) && p.Mode!=null).ToList();
        RenderProfiles();
        Loaded+=async (_,_)=>{
            if(Environment.GetCommandLineArgs().Contains("--usb")){
                string? token=Environment.GetEnvironmentVariable("PULPIT4_SESSION");
                Environment.SetEnvironmentVariable("PULPIT4_SESSION",null);
                if(token?.Length!=64){Status.Text="Uruchom USB przez START-USB.cmd.";return;}
                try{await StartUsb(token);WindowState=WindowState.Minimized;}
                catch(Exception ex){Status.Text="Uruchomienie USB: "+ex.Message;}
                return;
            }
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
                for(int i=0;i<values.Length;i++)meters[i].Set(values[i]);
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
                Track.Text=string.IsNullOrWhiteSpace(data.Title)?"Spotify":data.Title;Artist.Text=data.Artist;
                Play.Content=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?"\uE769":"\uE768";
                System.Windows.Automation.AutomationProperties.SetName(Play,Play.Content.Equals("\uE769")?"Pauza":"Wznów");
                try{
                    var timeline=session.GetTimelineProperties();
                    double rate=info.PlaybackStatus==GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing?(info.PlaybackRate??1):0;
                    var progress=Playback.Timeline(timeline.StartTime,timeline.EndTime,timeline.Position,timeline.LastUpdatedTime,DateTimeOffset.UtcNow,rate);
                    Timeline.Visibility=progress.HasValue?Visibility.Visible:Visibility.Collapsed;
                    if(progress is {} v){Progress.Value=v.Percent;Times.Text=v.Label;}
                }catch{Timeline.Visibility=Visibility.Collapsed;}
                await Artwork(data.Title+"\n"+data.Artist+"\n"+data.AlbumTitle,data.Thumbnail);
                Play.IsEnabled=info.Controls.IsPlayPauseToggleEnabled;Prev.IsEnabled=info.Controls.IsPreviousEnabled;Next.IsEnabled=info.Controls.IsNextEnabled;return;
            }
        }catch{manager=null;session=null;}
        Cover.Source=null;artworkKey=null;Timeline.Visibility=Visibility.Collapsed;
        Track.Text="Włącz muzykę";Artist.Text="Rozpocznij odtwarzanie w aplikacji Spotify na PC.";Play.Content="\uE768";Play.IsEnabled=Prev.IsEnabled=Next.IsEnabled=false;
    }
    async void MediaClick(object sender,RoutedEventArgs e){
        var s=session;if(s==null)return;
        try{bool ok=sender==Play?await s.TryTogglePlayPauseAsync():sender==Prev?await s.TrySkipPreviousAsync():await s.TrySkipNextAsync();if(!ok)Status.Text="Spotify odrzuciło polecenie.";}
        catch(Exception ex){Status.Text=ex.Message;}
    }
    void Volume(object sender,RoutedEventArgs e)=>Hardware.Volume(byte.Parse((string)((Button)sender).Tag));
    void Lock(object sender,RoutedEventArgs e){
        if(MessageBox.Show(this,"Zablokować sesję Windows?","Blokada PC",MessageBoxButton.YesNo)==MessageBoxResult.Yes && !Hardware.LockWorkStation())Status.Text="Windows odrzucił blokadę.";
    }
    void Launch(object sender,RoutedEventArgs e){
        string name=(string)((Button)sender).Tag;
        if(name=="Brave"){OpenBrave(new Link("Brave",""));return;}
        if(name=="League of Legends"){
            try{LaunchLeague();}catch(Exception ex){Status.Text=ex.Message;}return;
        }
        string target=name switch{"Brave"=>"brave.exe","Discord"=>"discord://","Spotify"=>"spotify:","Eksplorator"=>"explorer.exe","ChatGPT"=>"https://chatgpt.com/","Limity"=>"https://chatgpt.com/codex/settings/usage","League of Legends"=>@"C:\Riot Games\League of Legends\LeagueClient.exe",_=>throw new ArgumentException()};
        if(name=="Spotify" && SpotifyUri(musicUrl) is string uri)target=uri;
        string config=System.IO.Path.Combine(folder,name+".path");
        try{
            bool custom=name is "Brave" or "Discord" or "Spotify" or "League of Legends";
            if(custom && !(name=="Spotify" && SpotifyUri(musicUrl)!=null) && File.Exists(config))target=File.ReadAllText(config);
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
        Process.Start(launch);
    }
    void Full(bool on){FullButton.Content=on?"Przywróć okno":"Pełny ekran";WindowState=WindowState.Normal;WindowStyle=on?WindowStyle.None:WindowStyle.SingleBorderWindow;WindowState=on?WindowState.Maximized:WindowState.Normal;}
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
    void RenderProfiles(){
        Profiles.Children.Clear();
        if(profiles.Count==0)Profiles.Children.Add(new TextBlock{Text="Zapisz ekran i jego tryb, aby wracać do nich jednym dotknięciem.",Margin=new Thickness(0,0,0,8)});
        foreach(var p in profiles){
            var button=new Button{Content=p.Name,ToolTip=p.Device+" · "+p.Mode};button.Click+=(_,_)=>ApplyProfile(p);Profiles.Children.Add(button);
        }
    }
    void StoreProfiles(List<Profile> list){
        Directory.CreateDirectory(folder);
        var path=System.IO.Path.Combine(folder,"profile.json");
        var tmp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            File.WriteAllText(tmp,JsonSerializer.Serialize(list));
            File.Move(tmp,path,true);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
        profiles=list;RenderProfiles();
    }
    void NewProfile(object sender,RoutedEventArgs e){
        var dialog=new Window{Owner=this,Title="Profile wyświetlacza",SizeToContent=SizeToContent.WidthAndHeight,WindowStartupLocation=WindowStartupLocation.CenterOwner,Background=Background};
        var stack=new StackPanel{Margin=new Thickness(18),Width=275};dialog.Content=stack;
        var select=new ComboBox{MinHeight=42,Margin=new Thickness(0,0,0,8)};
        select.Items.Add("Utwórz nowy profil");foreach(var item in profiles)select.Items.Add(item.Name);select.SelectedIndex=0;
        stack.Children.Add(select);
        var name=new TextBox{Text="Profil "+(profiles.Count+1),MaxLength=40,FontSize=18};
        var screens=new ComboBox{ItemsSource=Screen.AllScreens.Select(s=>s.DeviceName).ToList(),SelectedItem=CurrentScreen.DeviceName,MinHeight=36};
        var modes=new ComboBox{MinHeight=36};var full=new CheckBox{Content="Pełny ekran",IsChecked=true,Foreground=Brushes.White,Margin=new Thickness(0,12,0,8)};
        void LoadModes(){if(screens.SelectedItem is string d){modes.ItemsSource=Hardware.Modes(d).OrderByDescending(m=>m.Width).ThenByDescending(m=>m.Height).ThenByDescending(m=>m.Hz).ToList();modes.SelectedItem=Hardware.Current(d);}}
        foreach(var (label,control) in new (string,Control)[]{("Nazwa",name),("Monitor Windows",screens),("Rozdzielczość i odświeżanie",modes)}){stack.Children.Add(new TextBlock{Text=label,Margin=new Thickness(0,9,0,4)});stack.Children.Add(control);}
        stack.Children.Add(full);var save=new Button{Content="Zapisz profil"};stack.Children.Add(save);
        var remove=new Button{Content="Usuń wybrany profil",Visibility=Visibility.Collapsed};stack.Children.Add(remove);
        select.SelectionChanged+=(_,_)=>{
            int index=select.SelectedIndex-1;
            remove.Visibility=index>=0?Visibility.Visible:Visibility.Collapsed;
            if(index<0){name.Text="Profil "+(profiles.Count+1);screens.SelectedItem=CurrentScreen.DeviceName;full.IsChecked=true;return;}
            var selected=profiles[index];name.Text=selected.Name;screens.SelectedItem=selected.Device;
            modes.SelectedItem=selected.Mode;full.IsChecked=selected.Full;
        };
        remove.Click+=(_,_)=>{
            int index=select.SelectedIndex-1;if(index<0)return;
            var selected=profiles[index];
            if(MessageBox.Show(dialog,"Usunąć profil „"+selected.Name+"”?","Profile",MessageBoxButton.YesNo)!=MessageBoxResult.Yes)return;
            try{StoreProfiles(profiles.Where(p=>p!=selected).ToList());dialog.Close();}
            catch(Exception err){MessageBox.Show(dialog,err.Message);}
        };
        try{
            LoadModes();screens.SelectionChanged+=(_,_)=>{try{LoadModes();}catch{modes.ItemsSource=null;}};
            save.Click+=(_,_)=>{
                if(name.Text.Trim()==""||screens.SelectedItem is not string d||modes.SelectedItem is not Mode m)return;
                var editing=select.SelectedIndex>0?profiles[select.SelectedIndex-1]:null;
                if(profiles.Any(x=>x!=editing && x.Name.Equals(name.Text.Trim(),StringComparison.OrdinalIgnoreCase))){
                    MessageBox.Show(dialog,"Ta nazwa jest już zajęta. Wybierz inny profil do edycji albo zmień nazwę.");return;
                }
                var list=profiles.Where(x=>x!=editing).Append(new Profile(name.Text.Trim(),d,m,full.IsChecked==true)).ToList();
                try{StoreProfiles(list);dialog.Close();}
                catch(Exception err){MessageBox.Show(dialog,err.Message);}
            };
            dialog.ShowDialog();
        }catch(Exception ex){Status.Text=ex.Message;}
    }
    void ApplyProfile(Profile p){
        try{
            var screen=Screen.AllScreens.FirstOrDefault(s=>s.DeviceName==p.Device);
            if(screen==null){Status.Text="Monitor profilu jest odłączony.";return;}
            var before=Hardware.Current(p.Device);
            if(before!=p.Mode){
                if(!Hardware.Apply(p.Device,p.Mode)){Status.Text="Windows odrzucił tryb wyświetlania.";return;}
                var confirm=new Window{Owner=this,Title="Potwierdź tryb ekranu",SizeToContent=SizeToContent.WidthAndHeight,WindowStartupLocation=WindowStartupLocation.CenterOwner,Background=Background};
                var keep=new Button{Content="Zachowaj ustawienia · 15 s",Margin=new Thickness(16)};
                confirm.Content=keep;keep.Click+=(_,_)=>confirm.DialogResult=true;
                var rollback=new DispatcherTimer{Interval=TimeSpan.FromSeconds(15)};rollback.Interval=TimeSpan.FromMilliseconds(250);
                var deadline=DateTime.UtcNow.AddSeconds(15);
                rollback.Tick+=(_,_)=>{
                    int left=(int)Math.Ceiling((deadline-DateTime.UtcNow).TotalSeconds);
                    if(left<=0)confirm.Close();else keep.Content=$"Zachowaj ustawienia · {left} s";
                };rollback.Start();
                bool accepted=false;
                try{accepted=confirm.ShowDialog()==true;}finally{rollback.Stop();if(!accepted)Status.Text=Hardware.Apply(p.Device,before)?"Przywrócono poprzedni tryb.":"Sprawdź tryb w ustawieniach Windows.";}
                if(!accepted)return;
            }
            Full(false);Move(screen);if(p.Full)Full(true);Status.Text="Aktywny profil: "+p.Name;
        }catch(Exception ex){Status.Text=ex.Message;}
    }
}

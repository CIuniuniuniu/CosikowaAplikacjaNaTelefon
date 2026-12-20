using System;
using System.IO;
using System.Linq;
using System.Net;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Controls;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Logging;

namespace Pulpit4;
public partial class Main
{
    const int UsbPort=43871;
    WebApplication? usb;
    Link[] phoneMail=Array.Empty<Link>();
    string? usbArtworkKey,usbArtwork;
    string? ipadCoverId, ipadCover, ipadTrack;
    DateTime usbQuotaDue;
    string usbQuota="—";
    static bool SpotifyProcessRunning(){
        var processes=Process.GetProcessesByName("Spotify");
        try{
            using var self=Process.GetCurrentProcess();
            return processes.Any(p=>p.SessionId==self.SessionId);
        }catch(InvalidOperationException){return false;}
        finally{foreach(var p in processes)p.Dispose();}
    }
    internal async Task StartUsb(string token, IpadAccess? ipad = null){
        var builder=WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        var address = ipad?.Address ?? IPAddress.Loopback;
        int port = ipad == null ? UsbPort : IpadAccess.Port;
        builder.WebHost.ConfigureKestrel(k => k.Listen(address, port));
        var app=builder.Build();
        app.Use(async (ctx,next)=>{
            if(ctx.Request.Host.Host != address.ToString() || ctx.Request.Host.Port != port ||
               (ipad != null && !ipad.IsLocal(ctx.Connection.RemoteIpAddress))){ctx.Response.StatusCode=403;return;}
            ctx.Response.Headers.CacheControl="no-store";
            // The garage preview alone can be embedded by the local settings page.
            ctx.Response.Headers["X-Frame-Options"]=ctx.Request.Path=="/garage/avensis.html"?"SAMEORIGIN":"DENY";
            ctx.Response.Headers["Referrer-Policy"]="no-referrer";
            if (ctx.Request.Path.StartsWithSegments("/api"))
            {
                string header = ctx.Request.Headers["Authorization"].ToString();
                if (ipad != null ? !ipad.Accepts(header) : header != "Bearer " + token)
                {
                    ctx.Response.StatusCode = 401;
                    return;
                }
            }
            await next(ctx);
        });
        var root=AppContext.BaseDirectory;
        Studio.Map(app);
        NetworkTile.Map(app);
        WeatherForecast.Map(app);
        foreach(var asset in new[]{"avensis.html","avensis.png","cars.js","scenery.js","road.js"}){
            var mime=asset.EndsWith(".html")?"text/html; charset=utf-8":asset.EndsWith(".png")?"image/png":"text/javascript";
            app.MapGet("/garage/"+asset,()=>Results.File(Path.Combine(root,"Usb","garage",asset),mime));
        }
        var spotifyMeter = new SpotifyMeter();
        app.MapGet("/api/spotify-levels", () => Results.Json(spotifyMeter.Read(app.Lifetime.ApplicationStopping)));
        IResult Page(string name) => Results.File(Path.Combine(root,"Usb",name),"text/html; charset=utf-8");
        app.MapGet("/", () => Page(ipad == null ? "index.html" : "ipad.html"));
        if (ipad != null)
        {
            app.MapPost("/pair", (HttpContext context) => {
                var key = ipad.Pair(context.Request.Headers["X-Pulpit-Code"].ToString());
                return key == null ? Results.Unauthorized() : Results.Text(key);
            });
            app.MapGet("/panel", () => Page("index.html"));
        }
        foreach(var file in new[]{"panel.js","personal.js","panel.css","player.js","player.css","studio.js","studio.css","lyrics.js","lyrics.css","board.css","clockvoice.css","preferences.css","preferences.js","automations.js",
            "island.js","island.css","garage.js","garage.css","network.js","network.css","forecast.js","forecast.css","miniAudio.js","miniAudio.css"}){
            app.MapGet("/"+file,()=>Results.File(Path.Combine(root,"Usb",file),file.EndsWith("js")?"text/javascript":"text/css"));
        }
        foreach(var font in new[]{"spacegrotesk","bodonimoda","barlowcondensed"})
            app.MapGet("/fonts/"+font+".font",()=>Results.File(Path.Combine(root,"Usb","fonts",font+".font"),"application/octet-stream"));
        app.MapGet("/api/custom",async ()=>await Dispatcher.InvokeAsync(()=>Results.Json(ReadCustomApps().Select(a=>new{id=a.Id,name=a.Name,icon=ShortcutIcon(a)}).ToArray())));
        foreach(var icon in new[]{"brave","discord","spotify","leagueoflegends","folder","openai"})
            app.MapGet("/icons/"+icon+".svg",()=>Results.File(Path.Combine(root,"Preview","icons",icon+".svg"),"image/svg+xml"));
        app.MapGet("/api/state/{mode}",async (string mode, HttpContext context)=>{
            if(mode=="daily"){
                var metrics=await Task.Run(Hardware.Metrics);
                if(DateTime.UtcNow>=usbQuotaDue){
                    usbQuotaDue=DateTime.UtcNow.AddMinutes(1);
                    usbQuota=await Task.Run(Quotas.Read);
                }
                return Results.Json(new{metrics,quota=usbQuota});
            }
            if(mode=="clock")return await Dispatcher.InvokeAsync(async ()=>{
                await UpdateWeather();return Results.Json(new{temperature=weatherTemp,condition=weatherCondition,outside=Outside.Text,feels=Feels.Text,observed=Observed.Text});
            }).Task.Unwrap();
            if(mode!="music" && mode!="mini")return Results.NotFound();
            return await Dispatcher.InvokeAsync(async ()=>{
                await RefreshMedia();
                // Keep the original iPad mini from decoding the same image on each poll.
                if (ipad != null && mode == "music" && context.Request.Query["compact"] == "1")
                {
                    if (Cover.Source is not System.Windows.Media.Imaging.BitmapSource source)
                    {
                        ipadCover = ipadCoverId = null;
                    }
                    else if (ipadCover == null || ipadTrack != artworkKey)
                    {
                        double scale = Math.Min(1, 320.0 / Math.Max(source.PixelWidth, source.PixelHeight));
                        var resized = new System.Windows.Media.Imaging.TransformedBitmap(source,
                            new System.Windows.Media.ScaleTransform(scale, scale));
                        var encoder = new System.Windows.Media.Imaging.JpegBitmapEncoder { QualityLevel = 84 };
                        encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(resized));
                        using var data = new MemoryStream();
                        encoder.Save(data);
                        ipadCover = "data:image/jpeg;base64," + Convert.ToBase64String(data.ToArray());
                        ipadCoverId = Guid.NewGuid().ToString("N");
                        ipadTrack = artworkKey;
                    }
                    var level = AudioLevel.Read();
                    return Results.Json(new {
                        title = Track.Text, artist = Artist.Text, album = session == null ? "" : currentAlbum, playing = Play.Content.Equals("\uE769"),
                        open = session != null || SpotifyProcessRunning(),
                        play = session != null && Play.IsEnabled, prev = Prev.IsEnabled, next = Next.IsEnabled,
                        coverId = ipadCoverId, cover = context.Request.Query["art"] == ipadCoverId ? null : ipadCover,
                        trackId, canSeek, trackSeconds,
                        progress = Timeline.Visibility == Visibility.Visible ? (double?)Progress.Value : null,
                        times = Times.Text, volume = level?.Percent, muted = level?.Muted
                    });
                }
                if(Cover.Source is System.Windows.Media.Imaging.BitmapSource image && usbArtworkKey!=artworkKey){
                    var encoder=new System.Windows.Media.Imaging.PngBitmapEncoder();encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(image));
                    using var data=new MemoryStream();encoder.Save(data);usbArtwork="data:image/png;base64,"+Convert.ToBase64String(data.ToArray());usbArtworkKey=artworkKey;
                }
                if(mode=="mini")return Results.Json(new{trackId,canSeek,trackSeconds=Timeline.Visibility==Visibility.Visible?trackSeconds:0,open=session!=null || SpotifyProcessRunning(),title=session==null?"Spotify":Track.Text,artist=session==null?"":Artist.Text,album=session==null?"":currentAlbum,progress=Timeline.Visibility==Visibility.Visible?(double?)Progress.Value:null,times=Times.Text,play=session!=null && Play.IsEnabled,playing=session!=null && Play.Content.Equals("\uE769"),prev=Prev.IsEnabled,next=Next.IsEnabled,cover=Cover.Source==null?null:usbArtwork});
                var audio=AudioLevel.Read();
                return Results.Json(new{title=Track.Text,artist=Artist.Text,playing=Play.Content.Equals("\uE769"),play=Play.IsEnabled,prev=Prev.IsEnabled,next=Next.IsEnabled,cover=Cover.Source==null?null:usbArtwork,
                    trackId, canSeek, trackSeconds, progress=Timeline.Visibility==Visibility.Visible?(double?)Progress.Value:null,times=Times.Text,volume=audio?.Percent,muted=audio?.Muted});
            }).Task.Unwrap();
        });
        app.MapGet("/api/lyrics/{id:guid}",async (Guid id)=>{
            var song=await Dispatcher.InvokeAsync(()=>session==null||id!=trackId||string.IsNullOrWhiteSpace(Artist.Text)
                ? null : new Lyrics.Song(id,Track.Text,Artist.Text,currentAlbum,
                    Timeline.Visibility==Visibility.Visible?(int)Math.Round(trackSeconds):0));
            if(song==null)return Results.Json(new Lyrics.Result("missing"));
            return Results.Json(await Lyrics.Read(song));
        });
        app.MapGet("/api/mail",async ()=>{
            var snapshot=(await Task.Run(()=>Emails().ToArray()));
            return await Dispatcher.InvokeAsync(()=>{phoneMail=snapshot;return Results.Json(snapshot.Select((l,i)=>new{id=i,name=l.Name}));});
        });
        app.MapGet("/api/discord",async ()=>Results.Json(await DiscordVoice.Read()));
        app.MapPost("/api/action/discord",async (string value)=>{
            if(value is not ("mute" or "deaf" or "leave") && !value.StartsWith("join:",StringComparison.Ordinal))return Results.BadRequest();
            var result=await DiscordVoice.Read(value);
            return result.Status is "connected" or "joined" or "left" ? Results.Ok() : Results.Text(result.Message,statusCode:409);
        });
        long displayGeneration = 0;
        app.MapGet("/api/display",()=>Results.Json(new { generation=System.Threading.Interlocked.Read(ref displayGeneration) }));
        app.MapPost("/api/display",()=>{
            System.Threading.Interlocked.Increment(ref displayGeneration);
            return Results.NoContent();
        });
        app.MapGet("/api/ready",()=>Results.Ok());
        app.MapPost("/api/action/{action}",async (string action,string? value)=>await Dispatcher.InvokeAsync(async ()=>{
            Status.Text="";
            switch(action){
                case "pick-app":_=Dispatcher.BeginInvoke(new Action(()=>{try{PickCustomApp();}catch(Exception ex){Status.Text=ex.Message;}}));break;
                case "custom" when ReadCustomApps().FirstOrDefault(a=>a.Id==value) is CustomApp appShortcut:
                    if(!File.Exists(appShortcut.File))return Results.Text("Plik aplikacji jest niedostępny.",statusCode:409);
                    Process.Start(new ProcessStartInfo(appShortcut.File){UseShellExecute=true});break;
                case "volume" when int.TryParse(value,out int n) && n>=0 && n<=100:return AudioLevel.Read(n)!=null?Results.Ok():Results.StatusCode(409);
                case "pair-discord": DiscordPairing.Show();break;
                case "mute":Hardware.Volume(173);break;
                case "lock":return Hardware.LockWorkStation()?Results.Ok():Results.StatusCode(409);
                case "seek":
                    return await SeekSpotify(value) ? Results.Ok()
                        : Results.Text("Spotify nie pozwala teraz przewinąć utworu.", statusCode:409);
                case "media" when session!=null:
                    bool ok=value switch{"play"=>await ToggleMedia(session),"next"=>await session.TrySkipNextAsync(),"prev"=>await session.TrySkipPreviousAsync(),_=>false};
                    return ok?Results.Ok():Results.StatusCode(409);
                case "launch" when value is "Brave" or "Discord" or "Spotify" or "League of Legends" or "Eksplorator" or "ChatGPT":
                    Status.Text="";Launch(new Button{Tag=value},new RoutedEventArgs());if(Status.Text!="")return Results.Text(Status.Text,statusCode:409);break;
                case "site" when value is "messenger" or "youtube" or "instagram":OpenBrave(new Link(value,"https://www."+value+".com/"));break;
                case "mail" when int.TryParse(value,out int i)&&i>=0&&i<phoneMail.Length:OpenBrave(phoneMail[i]);break;
                default:return Results.BadRequest();
            }
            return Status.Text==""?Results.Ok():Results.Text(Status.Text,statusCode:409);
        }).Task.Unwrap());
        await app.StartAsync();usb=app;
        // A console window can be closed without executing PowerShell's finally block.
        if(int.TryParse(Environment.GetEnvironmentVariable("PULPIT4_PARENT"),out int parentId))
            _=CloseWithLauncher(parentId);
    }
    async Task CloseWithLauncher(int parentId){
        try{
            using var parent=Process.GetProcessById(parentId);
            await parent.WaitForExitAsync();
        }catch(ArgumentException){}
        await Dispatcher.InvokeAsync(Close);
    }
}

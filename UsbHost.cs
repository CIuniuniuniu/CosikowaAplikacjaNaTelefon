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
    internal async Task StartUsb(string token){
        var builder=WebApplication.CreateSlimBuilder();
        builder.Logging.ClearProviders();
        builder.WebHost.ConfigureKestrel(k=>k.Listen(IPAddress.Loopback,UsbPort));
        var app=builder.Build();
        app.Use(async (ctx,next)=>{
            if(ctx.Request.Host.Host!="127.0.0.1" || ctx.Request.Host.Port!=UsbPort){ctx.Response.StatusCode=403;return;}
            ctx.Response.Headers.CacheControl="no-store";
            ctx.Response.Headers["X-Frame-Options"]="DENY";
            ctx.Response.Headers["Referrer-Policy"]="no-referrer";
            if(ctx.Request.Path.StartsWithSegments("/api") &&
               ctx.Request.Headers["Authorization"].ToString()!="Bearer "+token){ctx.Response.StatusCode=401;return;}
            await next(ctx);
        });
        var root=AppContext.BaseDirectory;
        app.MapGet("/",()=>Results.File(Path.Combine(root,"Usb","index.html"),"text/html; charset=utf-8"));
        foreach(var file in new[]{"panel.js","personal.js","panel.css"}){
            app.MapGet("/"+file,()=>Results.File(Path.Combine(root,"Usb",file),file.EndsWith("js")?"text/javascript":"text/css"));
        }
        foreach(var font in new[]{"spacegrotesk","bodonimoda","barlowcondensed"})
            app.MapGet("/fonts/"+font+".font",()=>Results.File(Path.Combine(root,"Usb","fonts",font+".font"),"application/octet-stream"));
        app.MapGet("/api/custom",async ()=>await Dispatcher.InvokeAsync(()=>Results.Json(ReadCustomApps().Select(a=>new{id=a.Id,name=a.Name,icon=ShortcutIcon(a)}).ToArray())));
        foreach(var icon in new[]{"brave","discord","spotify","leagueoflegends","folder","openai"})
            app.MapGet("/icons/"+icon+".svg",()=>Results.File(Path.Combine(root,"Preview","icons",icon+".svg"),"image/svg+xml"));
        app.MapGet("/api/state/{mode}",async (string mode)=>{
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
                if(Cover.Source is System.Windows.Media.Imaging.BitmapSource image && usbArtworkKey!=artworkKey){
                    var encoder=new System.Windows.Media.Imaging.PngBitmapEncoder();encoder.Frames.Add(System.Windows.Media.Imaging.BitmapFrame.Create(image));
                    using var data=new MemoryStream();encoder.Save(data);usbArtwork="data:image/png;base64,"+Convert.ToBase64String(data.ToArray());usbArtworkKey=artworkKey;
                }
                if(mode=="mini")return Results.Json(new{open=session!=null || SpotifyProcessRunning(),title=session==null?"Spotify":Track.Text,artist=session==null?"":Artist.Text,album=session==null?"":currentAlbum,play=session!=null && Play.IsEnabled,playing=session!=null && Play.Content.Equals("\uE769"),prev=Prev.IsEnabled,next=Next.IsEnabled,cover=Cover.Source==null?null:usbArtwork});
                var audio=AudioLevel.Read();
                return Results.Json(new{title=Track.Text,artist=Artist.Text,playing=Play.Content.Equals("\uE769"),play=Play.IsEnabled,prev=Prev.IsEnabled,next=Next.IsEnabled,cover=Cover.Source==null?null:usbArtwork,
                    progress=Timeline.Visibility==Visibility.Visible?(double?)Progress.Value:null,times=Times.Text,volume=audio?.Percent,muted=audio?.Muted});
            }).Task.Unwrap();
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
        var preview=new DiscordPreview();
        Closed+=(_,_)=>preview.Stop();
        app.MapPost("/api/preview/start",async ()=>await Dispatcher.InvokeAsync(async ()=>{
            if((await DiscordVoice.Read()).Voice==null)return Results.Text("Najpierw dołącz do rozmowy.",statusCode:409);
            return await preview.Start(this) ? Results.Ok() : Results.Text("Nie wybrano okna lub przechwytywanie jest niedostępne.",statusCode:409);
        }).Task.Unwrap());
        app.MapPost("/api/preview/stop",async ()=>await Dispatcher.InvokeAsync(()=>{preview.Stop();return Results.Ok();}));
        app.MapGet("/api/preview/frame",async ()=>await Dispatcher.InvokeAsync(async ()=>{
            var jpeg=await preview.Frame();
            if(jpeg!=null)return Results.File(jpeg,"image/jpeg");
            return preview.Active?Results.NoContent():Results.StatusCode(410);
        }).Task.Unwrap());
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

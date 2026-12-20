using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO.MemoryMappedFiles;
using System.Linq;
using System.Management;
using System.Net.Http;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using NAudio.CoreAudioApi;

namespace Pulpit4;

internal static class Studio
{
    record Sensor(string Name,string Device,string Kind,double Value);
    record Sample(double?[] Metrics,List<Sensor> Sensors,double? Fps,DateTime At);
    static readonly object gate=new();
    static Task<Sample>? sampling;
    static DateTime next;
    static Task<Sample> Snapshot(){
        lock(gate){
            if(sampling==null || (sampling.IsCompleted && DateTime.UtcNow>=next)){
                next=DateTime.UtcNow.AddSeconds(2);
                sampling=Task.Run(()=>new Sample(Hardware.Metrics(),Sensors(),Fps(),DateTime.UtcNow));
            }
            return sampling;
        }
    }

    static List<Sensor> Sensors(){
        var values=new List<Sensor>();
        try{
            const string scope=@"root\LibreHardwareMonitor";
            var devices=new Dictionary<string,string>();
            using var hardware=new ManagementObjectSearcher(scope,"SELECT Identifier, Name FROM Hardware");
            using var rows=hardware.Get();
            foreach(ManagementObject h in rows)using(h)devices[(string)h["Identifier"]]=(string)h["Name"];
            using var query=new ManagementObjectSearcher(scope,"SELECT Name, Parent, SensorType, Value FROM Sensor");
            using var result=query.Get();
            foreach(ManagementObject r in result)using(r){
                if(r["SensorType"] is not string kind || kind is not ("Temperature" or "Power" or "Fan" or "Clock" or "Load" or "Throughput" or "Data" or "SmallData"))continue;
                if(r["Value"]==null)continue;
                var v=Convert.ToDouble(r["Value"]);
                var device=r["Parent"]?.ToString()??"";
                if(double.IsFinite(v))values.Add(new((string)r["Name"],devices.GetValueOrDefault(device,device),kind,Math.Round(v,1)));
            }
        }catch(ManagementException){}catch(UnauthorizedAccessException){}catch(System.Runtime.InteropServices.COMException){}
        return values;
    }

    // RTSS_SHARED_MEMORY v2, read-only. Ignore stale application slots.
    static double? Fps(){
        try{
            using var map=MemoryMappedFile.OpenExisting("RTSSSharedMemoryV2",MemoryMappedFileRights.Read);
            using var view=map.CreateViewAccessor(0,0,MemoryMappedFileAccess.Read);
            if(view.ReadUInt32(0)!=0x52545353 || view.ReadUInt32(4)>>16!=2)return null;
            long stride=view.ReadUInt32(8),offset=view.ReadUInt32(12);
            if(stride<288 || offset<20)return null;
            uint newest=3000;
            double? fps=null;
            for(int i=0;i<Math.Min(1024u,view.ReadUInt32(16));i++){
                long p=offset+i*stride;
                if(p+288>view.Capacity)break;
                if(view.ReadUInt32(p)==0)continue;
                uint end=view.ReadUInt32(p+276),age=unchecked((uint)Environment.TickCount-end);
                uint span=unchecked(end-view.ReadUInt32(p+272)),frames=view.ReadUInt32(p+280);
                if(age>=newest || span==0 || span>10000 || frames==0)continue;
                double rate=frames*1000d/span;
                if(rate>2000)continue;
                newest=age;fps=Math.Round(rate,1);
            }
            return fps;
        }catch(Exception){return null;}
    }

    record Channel(string Id,string Name,string Device,int Volume,bool Muted,float Peak,string EndpointId);
    internal record Change(string Id,int Volume,bool Muted);
    static string Id(string key)=>Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(key)));
    static List<Channel> Mixer(Change? change=null){
        var list=new List<Channel>();
        try{Collect(list,change);}
        catch(System.Runtime.InteropServices.COMException){ /* No Windows Audio service. */ }
        return list;
    }
    static void Collect(List<Channel> list,Change? change,bool playbackOnly=false){
        using var devices=new MMDeviceEnumerator();
        using var self=Process.GetCurrentProcess();
        foreach(var device in devices.EnumerateAudioEndPoints(playbackOnly?DataFlow.Render:DataFlow.All,DeviceState.Active))
        using(device)try{
            var output=device.AudioEndpointVolume;
            string id=Id(device.ID),name=device.FriendlyName;
            if(change?.Id==id){
                output.MasterVolumeLevelScalar=change.Volume/100f;
                output.Mute=change.Muted;
            }
            bool capture=device.DataFlow==DataFlow.Capture;
            list.Add(new(id,capture?"Wejście":"Wyjście",name,(int)Math.Round(output.MasterVolumeLevelScalar*100),output.Mute,device.AudioMeterInformation.MasterPeakValue,id));
            if(capture)continue;
            var sessions=device.AudioSessionManager.Sessions;
            for(int i=0;i<sessions.Count;i++){
                using var session=sessions[i];
                try{
                    int pid=(int)session.GetProcessID;
                    string label="Dźwięki systemowe";
                    if(pid!=0){
                        using var owner=Process.GetProcessById(pid);
                        if(owner.SessionId!=self.SessionId)continue;
                        label=owner.ProcessName;
                    }
                    var volume=session.SimpleAudioVolume;
                    string key=Id(device.ID+"|"+session.GetSessionInstanceIdentifier);
                    if(change?.Id==key){
                        volume.Volume=change.Volume/100f;
                        volume.Mute=change.Muted;
                    }
                    list.Add(new(key,label,name,(int)Math.Round(volume.Volume*100),volume.Mute,session.AudioMeterInformation.MasterPeakValue,id));
                }catch(Exception){ /* A process may exit while being enumerated. */ }
            }
        }catch(Exception){ /* Endpoint disconnected. */ }
    }

    static readonly HttpClient local=new(new HttpClientHandler{AllowAutoRedirect=false,UseProxy=false}){
        BaseAddress=new Uri("http://127.0.0.1:11434/"),Timeout=TimeSpan.FromSeconds(90),MaxResponseContentBufferSize=2_000_000
    };
    static async Task<string[]> Models(CancellationToken ct){
        try{
            using var timeout=CancellationTokenSource.CreateLinkedTokenSource(ct);
            timeout.CancelAfter(3000);
            using var doc=JsonDocument.Parse(await local.GetStringAsync("api/tags",timeout.Token));
            return doc.RootElement.GetProperty("models").EnumerateArray().Select(m=>m.GetProperty("name").GetString()!)
                .Where(n=>!string.IsNullOrEmpty(n)&&!n.Contains("cloud",StringComparison.OrdinalIgnoreCase)).ToArray();
        }catch(Exception){return Array.Empty<string>();}
    }
    internal record Ask(string Model,string Question,bool IncludeStats,string? History);
    static readonly SemaphoreSlim busy=new(1);
    static async Task<IResult> Answer(Ask input,CancellationToken ct){
        if(string.IsNullOrWhiteSpace(input.Question)||input.Question.Length>2000)return Results.BadRequest();
        if(!await busy.WaitAsync(0,ct))return Results.Conflict();
        try{
            if(!(await Models(ct)).Contains(input.Model))return Results.BadRequest();
            var prompt=input.History is {Length: >0 and <=2100} ? input.History+"\nPytanie: "+input.Question : input.Question;
            if(input.IncludeStats){
                var data=await Snapshot();
                prompt+="\nDane z PC. Metrics to kolejno CPU, GPU, RAM, dysk w %. Null oznacza brak pomiaru. "+JsonSerializer.Serialize(data);
            }
            using var response=await local.PostAsJsonAsync("api/generate",new{
                model=input.Model,system="Odpowiadaj zwięźle po polsku. Nie wymyślaj odczytów. Nie możesz wykonywać poleceń.",prompt,stream=false,options=new{num_predict=512}
            },ct);
            response.EnsureSuccessStatusCode();
            using var doc=JsonDocument.Parse(await response.Content.ReadAsStringAsync(ct));
            var r=doc.RootElement;
            var tokens=r.TryGetProperty("eval_count",out var count)?count.GetInt32():0;
            var duration=r.TryGetProperty("eval_duration",out var durationNs)?durationNs.GetDouble():0;
            return Results.Json(new{answer=r.GetProperty("response").GetString(),tokens,input=r.TryGetProperty("prompt_eval_count",out var promptCount)?promptCount.GetInt32():0,
                speed=duration>0?Math.Round(tokens*1e9/duration,1):0});
        }catch(Exception){return Results.StatusCode(503);}
        finally{busy.Release();}
    }

    public static void Map(WebApplication app){
        var usage=new ModelUsage();
        app.MapGet("/api/usage",async ()=>Results.Json(await usage.Read()));
        app.MapGet("/api/studio",async ()=>Results.Json(await Snapshot()));
        app.MapGet("/api/mixer",()=>Results.Json(Mixer()));
        app.MapPost("/api/mixer",(Change change)=>{
            if(change.Volume is <0 or >100 || change.Id?.Length!=64)return Results.BadRequest();
            return Mixer(change).Any(c=>c.Id==change.Id)?Results.NoContent():Results.NotFound();
        });
        app.MapGet("/api/mixer/quick",()=>{
            try{
                using var devices=new MMDeviceEnumerator();
                var current=PlaybackDevices.Default(devices,Role.Multimedia);
                var channels=new List<Channel>();
                Collect(channels,null,playbackOnly:true);
                return Results.Json(new {selected=current==null?null:Id(current),channels});
            }catch(System.Runtime.InteropServices.COMException){
                return Results.Text("Usługa dźwięku Windows jest niedostępna.",statusCode:503);
            }
        });
        app.MapPost("/api/mixer/output",(string? value)=>{
            if(value?.Length!=64||!value.All(Uri.IsHexDigit))return Results.BadRequest();
            try{
                PlaybackDevices.Select(value,Id);
                return Results.NoContent();
            }catch(InvalidOperationException){
                return Results.Text("Wyjście nie jest już dostępne.",statusCode:409);
            }catch(Exception e) when(e is System.Runtime.InteropServices.COMException or InvalidCastException or UnauthorizedAccessException){
                return Results.Text("Windows nie pozwolił zmienić wyjścia audio.",statusCode:409);
            }
        });
        app.MapGet("/api/models",async (CancellationToken ct)=>Results.Json(await Models(ct)));
        app.MapPost("/api/ask",Answer);
    }
}

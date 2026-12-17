using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Text.Json;
using System.Threading.Tasks;

namespace Pulpit4;

// Reads only local Codex accounting records. No dialogue or paths in the response.
internal sealed class ModelUsage
{
    internal record Entry(DateTimeOffset Stamp,string Model,long Input,long Cached,long Output,long Reasoning);
    internal sealed class Parser
    {
        string model="Nieznany model";
        long lastTotal=-1;
        static long Number(JsonElement obj,string name)=>obj.TryGetProperty(name,out var v)&&v.TryGetInt64(out long n)?Math.Clamp(n,0,1_000_000_000_000):0;
        public Entry? Parse(string line){
            if(!line.Contains("\"turn_context\"")&&!line.Contains("\"token_count\""))return null;
            try{
                using var doc=JsonDocument.Parse(line);
                var root=doc.RootElement;
                if(!root.TryGetProperty("type",out var type)||!root.TryGetProperty("payload",out var p))return null;
                if(type.GetString()=="turn_context"){
                    if(p.TryGetProperty("model",out var m)&&m.GetString() is {Length:>0 and <=100} name)model=name;
                    return null;
                }
                if(type.GetString()!="event_msg"||p.GetProperty("type").GetString()!="token_count"||
                   !root.GetProperty("timestamp").TryGetDateTimeOffset(out var stamp)||
                   !p.TryGetProperty("info",out var info)||info.ValueKind!=JsonValueKind.Object||
                   !info.TryGetProperty("last_token_usage",out var usage)||usage.ValueKind!=JsonValueKind.Object)return null;
                if(info.TryGetProperty("total_token_usage",out var sums)&&sums.ValueKind==JsonValueKind.Object){
                    long total=Number(sums,"total_tokens");
                    if(total>0&&total==lastTotal)return null;
                    lastTotal=total;
                }
                long input=Number(usage,"input_tokens"),output=Number(usage,"output_tokens");
                if(input+output==0)return null;
                return new(stamp,model,input,Math.Min(input,Number(usage,"cached_input_tokens")),output,
                    Math.Min(output,Number(usage,"reasoning_output_tokens")));
            }catch(Exception e)when(e is InvalidOperationException or JsonException or KeyNotFoundException){return null;}
        }
    }

    sealed record Log(DateTime Modified,long Length,List<Entry> Entries);
    readonly Dictionary<string,Log> cache=new();
    readonly object gate=new();
    Task<object>? pending;
    DateTime due;
    public Task<object> Read(){
        lock(gate){
            if(pending==null||pending.IsCompleted&&DateTime.UtcNow>=due){
                due=DateTime.UtcNow.AddSeconds(30);
                pending=Task.Run(Collect);
            }
            return pending;
        }
    }
    object Collect(){
        var home=Environment.GetEnvironmentVariable("CODEX_HOME")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),".codex");
        var today=DateTime.Today;
        var start=today.AddDays(-29);
        var seen=new HashSet<string>();
        var events=new HashSet<Entry>();
        bool partial=false;
        foreach(var folder in new[]{"sessions","archived_sessions"}){
            string path=Path.Combine(home,folder);
            if(!Directory.Exists(path))continue;
            try{
                var files=new DirectoryInfo(path).EnumerateFiles("*.jsonl",new EnumerationOptions{RecurseSubdirectories=true,AttributesToSkip=FileAttributes.ReparsePoint})
                    .Where(f=>f.LastWriteTime>=start).OrderByDescending(f=>f.LastWriteTimeUtc);
                foreach(var f in files){
                    if(seen.Count>=512){partial=true;break;}
                    try{
                        if(!cache.TryGetValue(f.FullName,out var log)||log.Modified!=f.LastWriteTimeUtc||log.Length!=f.Length){
                            using var stream=new FileStream(f.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
                            using var reader=new StreamReader(stream);
                            var entries=new List<Entry>();
                            var parser=new Parser();
                            while(reader.ReadLine() is string line)
                                if(parser.Parse(line) is Entry entry)entries.Add(entry);
                            cache[f.FullName]=log=new(f.LastWriteTimeUtc,f.Length,entries);
                        }
                        seen.Add(f.FullName);
                        foreach(var entry in log.Entries)
                            if(entry.Stamp.LocalDateTime>=start&&entry.Stamp.LocalDateTime<today.AddDays(1))events.Add(entry);
                    }catch(Exception e)when(e is IOException or UnauthorizedAccessException){partial=true;}
                }
            }catch(Exception e)when(e is IOException or UnauthorizedAccessException){partial=true;}
        }
        foreach(var key in cache.Keys.Except(seen).ToArray())cache.Remove(key);
        var rows=events.GroupBy(x=>new{model=x.Model,day=(today-x.Stamp.LocalDateTime.Date).Days})
            .Select(g=>new{g.Key.model,g.Key.day,input=g.Sum(x=>x.Input),cached=g.Sum(x=>x.Cached),
                output=g.Sum(x=>x.Output),reasoning=g.Sum(x=>x.Reasoning),calls=g.Count()}).ToArray();
        return new{rows,partial,at=DateTime.Now.ToString("HH:mm")};
    }
}

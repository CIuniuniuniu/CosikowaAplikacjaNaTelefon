using System;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Collections.Generic;
namespace Pulpit4;
public static class Quotas
{
    public static string? Parse(string line){
        if(!line.Contains("\"rate_limits\"",StringComparison.Ordinal))return null;
        try{
            using var doc=JsonDocument.Parse(line);
            var root=doc.RootElement;
            if(!root.TryGetProperty("payload",out var p)||!p.TryGetProperty("type",out var type)||type.GetString()!="token_count"||!p.TryGetProperty("rate_limits",out var rates)||rates.ValueKind!=JsonValueKind.Object)return null;
            List<string> parts=new();
            foreach(var key in new[]{"primary","secondary"}){
                if(!rates.TryGetProperty(key,out var w)||w.ValueKind!=JsonValueKind.Object||!w.TryGetProperty("used_percent",out var used)||!used.TryGetDouble(out var value))continue;
                var minutes=w.TryGetProperty("window_minutes",out var m)&&m.TryGetInt32(out var n)?n:0;
                var label=minutes switch{300=>"5 h",10080=>"7 dni",>0=>$"{minutes} min",_=>key};
                parts.Add($"{label}: zajęte {value:0.#}%");
            }
            if(parts.Count==0)return null;
            if(root.TryGetProperty("timestamp",out var t)&&t.TryGetDateTimeOffset(out var when))parts.Add(when.ToLocalTime().ToString("dd.MM.yyyy HH:mm"));
            return string.Join("   ·   ",parts);
        }catch(JsonException){return null;}catch(InvalidOperationException){return null;}
    }
    public static string Read(){
        var home=Environment.GetEnvironmentVariable("CODEX_HOME")??Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),".codex");
        try{
            var files=new DirectoryInfo(Path.Combine(home,"sessions")).EnumerateFiles("*.jsonl",SearchOption.AllDirectories).OrderByDescending(f=>f.LastWriteTimeUtc).Take(8);
            foreach(var f in files){
                using var stream=new FileStream(f.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
                stream.Position=Math.Max(0,stream.Length-1024*1024);
                using var reader=new StreamReader(stream);
                if(stream.Position>0)reader.ReadLine();
                string? latest=null;
                while(reader.ReadLine() is string line)latest=Parse(line)??latest;
                if(latest!=null)return latest;
            }
        }catch(IOException){}catch(UnauthorizedAccessException){}
        return "Brak lokalnego odczytu. Limity konta sprawdzisz przez przycisk poniżej.";
    }
}

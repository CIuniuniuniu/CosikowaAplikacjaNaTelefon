#!/usr/bin/env bash
# Synthetic LRCLIB responses. No network, playlist or published lyrics required.
set -euo pipefail
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cp Lyrics.cs "$out/"
cd "$out"
cat > test.csproj <<'XML'
<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup><TargetFramework>net8.0</TargetFramework><Nullable>enable</Nullable><OutputType>Exe</OutputType></PropertyGroup>
</Project>
XML
cat > Program.cs <<'CS'
using System;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Pulpit4;

var song = new Lyrics.Song(Guid.NewGuid(),"Żółty dzień","Świt, Zmierzch","Barwy",120);
object Row(string title="Zolty dzien",string artist="Swit",double? length=120,
           string album="Barwy",string? sync="[00:01]Test",string? plain="Test",bool instrumental=false) =>
    new {trackName=title,artistName=artist,duration=length,albumName=album,syncedLyrics=sync,plainLyrics=plain,instrumental};
string List(params object?[] items) => JsonSerializer.Serialize(items);
void Check(bool ok,string label){if(!ok)throw new Exception(label);}
async Task<Lyrics.Result> Lookup(Lyrics.Song input,params object[] responses){
    using var handler=new Mock(responses);
    using var client=new HttpClient(handler){BaseAddress=new Uri("https://test.invalid/api/")};
    var result=await Lyrics.Fetch(input,client);
    Check(handler.Count==responses.Length,"unexpected request count");
    return result;
}
var best=await Lookup(song,List(null,Row(length:null), Row(album:"Other",sync:"[00:02]Other"),
    Row(sync:null),Row(title:"Żółty dzień (feat. Zmierzch)",artist:"Świt; Zmierzch",length:123)));
Check(best.Synced=="[00:01]Test","credits, diacritics, timing and album preference");
var wrong=await Lookup(song,List(Row(title:"Żółty dzień (live)"),Row(title:"Żółty dzień - Remix"),
    Row(title:"Żółty dzień (feat. A) - Remix"),Row(title:"Żółty dzień feat. A - Live"),
    Row(artist:"Inny"),Row(artist:"Świt, Obcy"),Row(length:116.99),Row(length:123.01),Row(length:null)),
    HttpStatusCode.NotFound,"[]");
Check(wrong.Status=="missing","refuse wrong recordings");
var unknown=song with { Duration=0 };
Check((await Lookup(unknown,List(Row(),Row(title:song.Title,artist:song.Artist,album:"Other")))).Status=="missing","unknown timing");
Check((await Lookup(unknown,List(Row(title:song.Title,artist:song.Artist)))).Status=="ok","exact unknown timing");
foreach(var sep in new[]{" • "," · "," / "," & ","; ",", "}){
    var pair=song with {Artist="Świt"+sep+"Zmierzch"};
    Check((await Lookup(pair,List(Row()))).Synced!=null,"separated artists");
    var early=pair with {Duration=0};
    Check((await Lookup(early,List(Row(title:song.Title)))).Synced!=null,"no timeline, matching album");
    Check((await Lookup(early with {Album=""},List(Row(title:song.Title)))).Status=="missing","ambiguous guest");
    Check((await Lookup(early,List(Row(title:song.Title,artist:"Świt, Obcy")))).Status=="missing","other guest");
}
var guest=song with { Title=song.Title+" (feat. Zmierzch)" };
Check((await Lookup(guest,"[]",JsonSerializer.Serialize(Row(plain:null,sync:null)),List(Row()))).Synced!=null,"empty exact result");
Check((await Lookup(guest,"[]",JsonSerializer.Serialize(Row(sync:null)),List(Row()))).Synced!=null,"plain fallback upgraded to timed");
Check((await Lookup(song,List(Row(sync:"[artist:Test]")),HttpStatusCode.ServiceUnavailable)).Plain=="Test","keep plain result on error");
Check((await Lookup(song,"[]",JsonSerializer.Serialize(Row(instrumental:true)),"[]")).Status=="instrumental","instrumental");
Check((await Lookup(song,HttpStatusCode.BadRequest,JsonSerializer.Serialize(Row()))).Synced!=null,"search parameter rejected");
Check((await Lookup(song,HttpStatusCode.TooManyRequests)).Status=="offline","respect rate limit");
Check((await Lookup(song,"bad json")).Status=="offline","invalid response");
Console.WriteLine("PASS lyrics matching, timing, credit normalization, alternate queries and offline handling");

using var backupHandler=new Backup();
using var backupClient=new HttpClient(backupHandler){BaseAddress=new Uri("https://backup.invalid/")};
async Task<Lyrics.Result> Resolve(params object[] responses){
    using var primary=new HttpClient(new Mock(responses)){BaseAddress=new Uri("https://test.invalid/api/")};
    return await Lyrics.Resolve(song,primary,backupClient);
}
Check((await Resolve(List(Row()))).Synced!=null&&backupHandler.Count==0,"avoid unnecessary fallback");
Check((await Resolve(List(Row(instrumental:true)),"[]","[]")).Status=="instrumental"&&backupHandler.Count==0,"instrumental");
Check((await Resolve("[]","[]","[]")).Plain=="Drugi serwis","automatic fallback");
Check((await Resolve(HttpStatusCode.ServiceUnavailable)).Status=="offline","both sources offline");
Check((await Resolve("[]","[]","[]")).Status=="missing","empty backup");
Check((await Resolve("[]","[]","[]")).Status=="offline","short retry after backup service outage");
Check((await Resolve("[]","[]","[]")).Status=="missing","both sources lack lyrics");
Console.WriteLine("PASS automatic second provider, exact request, no unnecessary calls");

sealed class Backup:HttpMessageHandler{
    public int Count;
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken cancel){
        if(Uri.UnescapeDataString(req.RequestUri!.PathAndQuery)!="/v1/Świt/Żółty dzień")throw new Exception("Incorrect fallback");
        return Task.FromResult(++Count switch{
            1=>new HttpResponseMessage{Content=new StringContent(JsonSerializer.Serialize(new{lyrics="Drugi serwis"}))},
            2=>new HttpResponseMessage(HttpStatusCode.NotFound),
            4=>new HttpResponseMessage(HttpStatusCode.ServiceUnavailable),
            5=>new HttpResponseMessage(HttpStatusCode.NotFound),
            _=>new HttpResponseMessage{Content=new StringContent(JsonSerializer.Serialize(new{lyrics="  "}))}
        });
    }
}
sealed class Mock(object[] responses):HttpMessageHandler{
    public int Count;
    protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage req,CancellationToken cancel){
        string path=Uri.UnescapeDataString(req.RequestUri!.PathAndQuery);
        var artist="Świt";
        if(Count==0 && !path.StartsWith("/api/search?artist_name="+artist+"&track_name="))throw new Exception(path);
        if(Count==1 && !path.StartsWith("/api/get?"))throw new Exception(path);
        if(Count==2 && !path.EndsWith("track_name=Żółty dzień"))throw new Exception(path);
        var value=responses[Count++];
        var result=value is HttpStatusCode status?new HttpResponseMessage(status):
            new HttpResponseMessage{Content=new StringContent((string)value)};
        return Task.FromResult(result);
    }
}
CS
dotnet run -p:NuGetAudit=false

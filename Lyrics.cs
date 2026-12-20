using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;

namespace Pulpit4;

// Only the Windows host contacts the lyrics providers. Keep the current lookup in memory across reconnects.
internal static class Lyrics
{
    internal record Song(Guid Id,string Title,string Artist,string Album,int Duration);
    internal record Result(string Status,string? Synced=null,string? Plain=null);
    static readonly HttpClient Client=new(new HttpClientHandler{AllowAutoRedirect=false}){
        BaseAddress=new Uri("https://lrclib.net/api/"), Timeout=TimeSpan.FromSeconds(4),
        MaxResponseContentBufferSize=1024*1024,
        DefaultRequestHeaders={{"User-Agent","Pulpit4/1.9.2 (https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon)"}}
    };
    static readonly HttpClient Backup=new(new HttpClientHandler{AllowAutoRedirect=false}){
        BaseAddress=new Uri("https://api.lyrics.ovh/"), Timeout=TimeSpan.FromSeconds(10.5),
        MaxResponseContentBufferSize=256*1024,
        DefaultRequestHeaders={{"User-Agent","Pulpit4/1.9.2 (Windows 11)"}}
    };
    static readonly object Gate=new();
    static Song? current;
    static Task<Result>? pending;
    static DateTime expires;
    internal static Task<Result> Read(Song song){
        lock(Gate){
            if(current==song && pending!=null && DateTime.UtcNow<expires)return pending;
            current=song;
            expires=DateTime.UtcNow.AddSeconds(25);
            return pending=Resolve(song,Client,Backup);
        }
    }

    const RegexOptions IgnoreCase=RegexOptions.IgnoreCase|RegexOptions.CultureInvariant;
    static readonly Regex Separator=new(@"[,;•·]|\s+(?:/|&|x|feat\.?|featuring|ft\.?)\s+",IgnoreCase);
    static readonly Regex Credit=new(@"[\[(](?:feat\.?|featuring|ft\.?)\s+[^\])]+[\])]|\s+(?:feat\.?|featuring|ft\.?)\s+.+$",IgnoreCase);
    static readonly Regex Version=new(@"\b(?:remix|mix|live|acoustic|instrumental|remaster(?:ed)?|edit|version|slowed|sped up|cover|karaoke)\b",IgnoreCase);
    static readonly Regex Timestamp=new(@"\[\d+:\d\d(?:[.:]\d{1,3})?\]");
    // Strip guest credits, never an arbitrary parenthesis or a remix name.
    static string WithoutCredits(string title) =>
        Credit.Replace(title,m=>Version.IsMatch(m.Value)?m.Value:"").Trim();
    static string Key(string value) =>
        new string(value.Normalize(NormalizationForm.FormD).ToLowerInvariant().Replace('ł','l')
            .Where(char.IsLetterOrDigit).ToArray());
    static string Lead(string artist)=>Separator.Split(artist,2)[0].Trim();
    static bool Same(string a,string b)=>a.Trim().Equals(b.Trim(),StringComparison.OrdinalIgnoreCase);
    static bool ArtistsMatch(string a,string b){
        var left=Separator.Split(a).Select(Key).Where(n=>n.Length>0).ToArray();
        var right=Separator.Split(b).Select(Key).Where(n=>n.Length>0).ToArray();
        if(left.Length==0||right.Length==0||left[0]!=right[0])return false;
        // A missing guest is common. Two completely different guest lists are ambiguous.
        return left.Length==1||right.Length==1||left.Skip(1).Intersect(right.Skip(1)).Any();
    }
    static string Field(JsonElement item,string name) =>
        item.TryGetProperty(name,out var value)&&value.ValueKind==JsonValueKind.String ? value.GetString()! : "";
    static int Rank(Song song,JsonElement item,out Result result){
        result=new("missing");
        if(item.ValueKind!=JsonValueKind.Object)return 0;
        var title=Field(item,"trackName");
        var artist=Field(item,"artistName");
        if(string.IsNullOrWhiteSpace(title)||string.IsNullOrWhiteSpace(artist))return 0;
        bool sameTitle=Same(title,song.Title),sameArtist=Same(artist,song.Artist);
        string album=Key(song.Album);
        bool sameAlbum=album.Length>0&&album==Key(Field(item,"albumName"));
        double diff=0;
        if(song.Duration<=0){
            // Spotify may report only the credits before its timeline is ready.
            // Keep the full title and require album evidence for an omitted guest.
            if(!sameTitle||(album.Length>0&&!sameAlbum))return 0;
            if(!sameArtist){
                if(!ArtistsMatch(song.Artist,artist))return 0;
                if(!sameAlbum&&!Separator.Split(song.Artist).Select(Key)
                    .SequenceEqual(Separator.Split(artist).Select(Key)))return 0;
            }
        }else{
            if(!item.TryGetProperty("duration",out var duration)||duration.ValueKind!=JsonValueKind.Number||
               !duration.TryGetDouble(out var seconds)||!double.IsFinite(seconds)||seconds<=0)return 0;
            diff=Math.Abs(seconds-song.Duration);
            if(diff>3||(!sameArtist&&!ArtistsMatch(song.Artist,artist)))return 0;
            if(!sameTitle){
                string key=Key(WithoutCredits(song.Title));
                if(key.Length==0||key!=Key(WithoutCredits(title)))return 0;
            }
        }

        string sync=Field(item,"syncedLyrics"),plain=Field(item,"plainLyrics");
        if(item.TryGetProperty("instrumental",out var flag)&&flag.ValueKind==JsonValueKind.True)
            result=new("instrumental");
        else if(Timestamp.IsMatch(sync))
            result=new("ok",sync,string.IsNullOrWhiteSpace(plain)?null:plain);
        else if(!string.IsNullOrWhiteSpace(plain))
            result=new("ok",null,plain);
        else return 0;
        // LRCLIB can list many releases. Prefer usable timing, then the correct pressing.
        return (result.Synced!=null?3000:result.Plain!=null?2000:1000)+
               (sameAlbum?200:0)+(sameArtist?50:0)+(sameTitle?40:0)-(int)Math.Round(diff*10);
    }

    static IEnumerable<string> Queries(Song song){
        static string Query(string artist,string title)=>
            "artist_name="+Uri.EscapeDataString(artist)+"&track_name="+Uri.EscapeDataString(title);
        var lead=Lead(song.Artist);
        if(lead.Length==0)lead=song.Artist;
        yield return "search?"+Query(lead,song.Title);
        if(song.Duration>0&&song.Album.Length>0)
            yield return "get?"+Query(song.Artist,song.Title)+"&album_name="+Uri.EscapeDataString(song.Album)+"&duration="+song.Duration;
        if(song.Duration<=0)yield break;
        var shorter=WithoutCredits(song.Title);
        if(shorter.Length>0&&shorter!=song.Title)yield return "search?"+Query(lead,shorter);
        else if(lead!=song.Artist)yield return "search?"+Query(song.Artist,song.Title);
    }

    internal static async Task<Result> Resolve(Song song,HttpClient primary,HttpClient fallback){
        // Share the panel's time budget. A fallback lookup can take more than five
        // seconds even when LRCLIB answers almost immediately.
        using var deadline=new CancellationTokenSource(TimeSpan.FromSeconds(10.5));
        var result=await Fetch(song,primary);
        if(result.Status is not ("missing" or "offline"))return result;
        // lyrics.ovh only supplies plain text. Request the exact title including version names.
        var artist=Lead(song.Artist);
        if(artist.Length==0||Key(song.Title).Length==0||Key(artist).Length==0)return result;
        try{
            var path="v1/"+Uri.EscapeDataString(artist)+"/"+Uri.EscapeDataString(song.Title);
            using var response=await fallback.GetAsync(path,deadline.Token);
            if(response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest)return result;
            if(!response.IsSuccessStatusCode)return new("offline");
            using var data=JsonDocument.Parse(await response.Content.ReadAsStringAsync(deadline.Token));
            if(data.RootElement.ValueKind!=JsonValueKind.Object)return result;
            string text=Field(data.RootElement,"lyrics").Trim();
            if(text.Length==0||text.StartsWith("<")||text.Equals("Lyrics not found",StringComparison.OrdinalIgnoreCase))return result;
            return new("ok",null,text);
        }catch(Exception e) when(e is HttpRequestException or OperationCanceledException or JsonException or InvalidOperationException){
            return new("offline");
        }
    }

    internal static async Task<Result> Fetch(Song song,HttpClient client){
        // Leave headroom for USB transport under the panel's 12 s deadline.
        using var budget=new CancellationTokenSource(TimeSpan.FromSeconds(7.5));
        Result best=new("missing");
        int score=0;
        bool error=false;
        void Consider(JsonElement item){
            int rank=Rank(song,item,out var hit);
            if(rank>score){best=hit;score=rank;}
        }
        foreach(string query in Queries(song)){
            if(budget.IsCancellationRequested){error=true;break;}
            try{
                using var response=await client.GetAsync(query,budget.Token);
                // Some queries are too short for the search endpoint but have an exact record.
                if(response.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.BadRequest)continue;
                if(!response.IsSuccessStatusCode){error=true;break;}
                using var data=JsonDocument.Parse(await response.Content.ReadAsStringAsync(budget.Token));
                if(data.RootElement.ValueKind==JsonValueKind.Array)
                    foreach(var item in data.RootElement.EnumerateArray())Consider(item);
                else Consider(data.RootElement);
                if(best.Synced!=null)break;
            }catch(Exception e) when(e is HttpRequestException or OperationCanceledException or JsonException or InvalidOperationException){
                error=true;
                break;
            }
        }
        return score==0&&error?new("offline"):best;
    }
}

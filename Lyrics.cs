using System;
using System.Net;
using System.Net.Http;
using System.Text.Json;
using System.Threading.Tasks;

namespace Pulpit4;

// Only the Windows host contacts LRCLIB. Keep the current lookup in memory across reconnects.
internal static class Lyrics
{
    internal record Song(Guid Id,string Title,string Artist,string Album,int Duration);
    internal record Result(string Status,string? Synced=null,string? Plain=null);
    static readonly HttpClient Client=new(new HttpClientHandler{AllowAutoRedirect=false}){
        BaseAddress=new Uri("https://lrclib.net/api/"), Timeout=TimeSpan.FromSeconds(5),
        MaxResponseContentBufferSize=1024*1024,
        DefaultRequestHeaders={{"User-Agent","Pulpit4/1.8 (https://github.com/CIuniuniuniu/CosikowaAplikacjaNaTelefon)"}}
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
            return pending=Fetch(song);
        }
    }
    static string? Field(JsonElement item,string name) =>
        item.TryGetProperty(name,out var value)&&value.ValueKind==JsonValueKind.String ? value.GetString() : null;
    static Result Parse(JsonElement item){
        if(item.TryGetProperty("instrumental",out var flag)&&flag.ValueKind==JsonValueKind.True)return new("instrumental");
        var synced=Field(item,"syncedLyrics");
        var plain=Field(item,"plainLyrics");
        return string.IsNullOrWhiteSpace(synced)&&string.IsNullOrWhiteSpace(plain)?new("missing"):new("ok",synced,plain);
    }
    static async Task<Result> Fetch(Song song){
        try{
            string query="artist_name="+Uri.EscapeDataString(song.Artist)+"&track_name="+Uri.EscapeDataString(song.Title);
            if(song.Duration>0 && song.Album.Length>0){
                using var response=await Client.GetAsync("get?"+query+"&album_name="+Uri.EscapeDataString(song.Album)+"&duration="+song.Duration);
                if(response.IsSuccessStatusCode){
                    using var data=JsonDocument.Parse(await response.Content.ReadAsStringAsync());
                    return Parse(data.RootElement);
                }
                if(response.StatusCode!=HttpStatusCode.NotFound)return new("offline");
            }
            using var list=JsonDocument.Parse(await Client.GetStringAsync("search?"+query));
            Result best=new("missing");
            foreach(var item in list.RootElement.EnumerateArray()){
                if(!song.Title.Equals(Field(item,"trackName"),StringComparison.OrdinalIgnoreCase)||
                   !song.Artist.Equals(Field(item,"artistName"),StringComparison.OrdinalIgnoreCase))continue;
                if(song.Duration>0 && (!item.TryGetProperty("duration",out var dur)||
                   !dur.TryGetDouble(out double seconds)||Math.Abs(seconds-song.Duration)>3))continue;
                var hit=Parse(item);
                if(!string.IsNullOrWhiteSpace(hit.Synced))return hit;
                if(hit.Status!="missing")best=hit;
            }
            return best;
        }catch(Exception e) when(e is HttpRequestException or TaskCanceledException or JsonException or InvalidOperationException){
            return new("offline");
        }
    }
}

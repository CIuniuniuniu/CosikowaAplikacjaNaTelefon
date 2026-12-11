using System;
using System.IO;
using System.IO.Pipes;
using System.Linq;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace Pulpit4;
internal static class DiscordVoice
{
    internal record Snapshot(string Status,object? Voice=null,int? RpcCode=null)
    {
        internal string Message => (Status switch {
            "idle" => "Dołącz do rozmowy w Discordzie na komputerze.",
            "configuration" or "authentication" => "Połącz ponownie Discorda w panelu.",
            "permissions" => "Discord nie udostępnił ustawień rozmowy.",
            "write" => "Discord odrzucił zmianę dźwięku. Sprawdź, czy inna aplikacja steruje głosem przez RPC.",
            "join" => "Discord nie potwierdził dołączenia. Sprawdź kanał i dostęp do niego.",
            "leave" => "Discord nie potwierdził rozłączenia.",
            "already" => "Jesteś już na kanale. Najpierw się rozłącz.",
            "busy" => "Trwa łączenie z Discordem. Poczekaj chwilę.",
            "unknown" => "Brak potwierdzenia zmiany. Sprawdź stan mikrofonu i słuchawek.",
            _ => "Brak połączenia z Discordem na komputerze."
        }) + (RpcCode is int code ? $" (RPC {code})" : "");
    }
    sealed class Rejected(int? code) : Exception { internal int? Code => code; }
    static readonly SemaphoreSlim Gate = new(1,1);
    static NamedPipeClientStream? session;
    static volatile string? pairedToken = DiscordPairing.Load();
    internal static async Task<Snapshot> Read(string? toggle=null, string? secret=null, CancellationToken cancellation=default)
    {
        if(!await Gate.WaitAsync(1500))return new("busy");
        try {
            var result=await Request(toggle,secret,cancellation);
            // Reconnect only before a side effect. Never replay a toggle after a lost reply.
            if(result.Status=="connection" && secret==null && !cancellation.IsCancellationRequested)
                return await Request(toggle,null,cancellation);
            return result;
        } finally { Gate.Release(); }
    }

    static async Task<Snapshot> Request(string? toggle,string? secret,CancellationToken cancellation)
    {
        var clientId=DiscordPairing.AppId;
        var token=pairedToken;
        if(secret==null && string.IsNullOrEmpty(token)){
            clientId=Environment.GetEnvironmentVariable("PULPIT4_DISCORD_CLIENT_ID");
            token=Environment.GetEnvironmentVariable("PULPIT4_DISCORD_RPC_TOKEN");
            if(string.IsNullOrEmpty(clientId)||string.IsNullOrEmpty(token))return new("configuration");
        }
        using var timeout=CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        timeout.CancelAfter(secret==null?4500:120000);
        var ct=timeout.Token;
        string stage="connection";
        if(secret!=null || session?.IsConnected!=true){session?.Dispose();session=null;}
        var pipe=session??new NamedPipeClientStream(".","discord-ipc-0",PipeDirection.InOut,PipeOptions.Asynchronous);
        try{
            async Task Send(int op,object body){
                var data=JsonSerializer.SerializeToUtf8Bytes(body);
                await pipe.WriteAsync(BitConverter.GetBytes(op),ct);
                await pipe.WriteAsync(BitConverter.GetBytes(data.Length),ct);
                await pipe.WriteAsync(data,ct);
            }
            async Task<JsonElement> Receive(){
                while(true){
                    var header=new byte[8];await pipe.ReadExactlyAsync(header,ct);
                    var length=BitConverter.ToInt32(header,4);
                    var op=BitConverter.ToInt32(header);
                    if(length<0||length>1048576)throw new IOException();
                    var data=new byte[length];await pipe.ReadExactlyAsync(data,ct);
                    if(op==3){
                        header[0]=4;
                        await pipe.WriteAsync(header,ct);
                        await pipe.WriteAsync(data,ct);
                        continue;
                    }
                    if(op!=1)throw new IOException();
                    return JsonSerializer.Deserialize<JsonElement>(data);
                }
            }
            async Task<JsonElement> Command(string cmd,object args){
                var nonce=Guid.NewGuid().ToString();
                await Send(1,new{cmd,args,nonce});
                while(true){
                    var reply=await Receive();
                    if(!reply.TryGetProperty("nonce",out var id)||id.GetString()!=nonce)continue;
                    if(reply.TryGetProperty("evt",out var evt)&&evt.GetString()=="ERROR"){
                        int? code=reply.TryGetProperty("data",out var error)&&error.ValueKind==JsonValueKind.Object&&
                            error.TryGetProperty("code",out var number)&&number.ValueKind==JsonValueKind.Number&&
                            number.TryGetInt32(out var value)?value:null;
                        throw new Rejected(code);
                    }
                    return reply.GetProperty("data");
                }
            }
            if(session==null){
                await pipe.ConnectAsync(700,ct);
                await Send(0,new{v=1,client_id=clientId});
                var hello=await Receive();
                if(!hello.TryGetProperty("evt",out var ready)||ready.GetString()!="READY")return new("connection");
                if(secret!=null){
                    stage="consent";
                    var grant=await Command("AUTHORIZE",new{client_id=clientId,scopes=new[]{"rpc","rpc.voice.read","rpc.voice.write"}});
                    var code=grant.GetProperty("code").GetString();
                    if(string.IsNullOrWhiteSpace(code))return new(stage);
                    stage="token_error";
                    token=await DiscordPairing.Exchange(code,secret,ct);
                    if(token is "invalid_client" or "invalid_grant" or "token_error")return new(token);
                }
                stage="authentication";
                await Command("AUTHENTICATE",new{access_token=token});
                if(secret!=null){
                    stage="storage";
                    ct.ThrowIfCancellationRequested();
                    DiscordPairing.Save(token!);
                    pairedToken=token;
                }
                session=pipe;
            }
            stage="permissions";
            var channel=await Command("GET_SELECTED_VOICE_CHANNEL",new{});
            bool connected=channel.ValueKind==JsonValueKind.Object;
            if(toggle?.StartsWith("join:",StringComparison.Ordinal)==true){
                if(connected)return new("already");
                stage="join";
                string target=toggle.Substring(5);
                if(!ulong.TryParse(target,out var number)||number==0||number.ToString()!=target)return new(stage);
                var joined=await Command("SELECT_VOICE_CHANNEL",new{channel_id=target,force=false});
                return new(joined.ValueKind==JsonValueKind.Object?"joined":"join");
            }
            if(!connected)return new("idle");
            if(toggle=="leave"){
                stage="leave";
                var left=await Command("SELECT_VOICE_CHANNEL",new{channel_id=(string?)null});
                return new(left.ValueKind==JsonValueKind.Null?"left":"leave");
            }
            var settings=await Command("GET_VOICE_SETTINGS",new{});
            bool mute=settings.GetProperty("mute").GetBoolean(),deaf=settings.GetProperty("deaf").GetBoolean();
            if(toggle is "mute" or "deaf"){
                stage="write";
                var updated=await Command("SET_VOICE_SETTINGS",toggle=="mute" ? (object)new{mute=!mute}:new{deaf=!deaf});
                if(updated.ValueKind==JsonValueKind.Object){
                    if(updated.TryGetProperty("mute",out var m))mute=m.GetBoolean();
                    if(updated.TryGetProperty("deaf",out var d))deaf=d.GetBoolean();
                }
            }
            static string? Text(JsonElement obj,string key) =>
                obj.ValueKind==JsonValueKind.Object&&obj.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.String?v.GetString():null;
            static bool Flag(JsonElement obj,string key) =>
                obj.ValueKind==JsonValueKind.Object&&obj.TryGetProperty(key,out var v)&&v.ValueKind==JsonValueKind.True;
            var members=new System.Collections.Generic.List<object>();
            if(channel.TryGetProperty("voice_states",out var states)&&states.ValueKind==JsonValueKind.Array)
                foreach(var v in states.EnumerateArray()){
                    if(v.ValueKind!=JsonValueKind.Object)continue;
                    v.TryGetProperty("user",out var user);
                    v.TryGetProperty("voice_state",out var flags);
                    var name=Text(v,"nick")??Text(user,"global_name")??Text(user,"username")??"Gość";
                    members.Add(new{name,id=Text(user,"id"),avatar=Text(user,"avatar"),
                        muted=Flag(flags,"self_mute")||Flag(flags,"mute"),deaf=Flag(flags,"self_deaf")||Flag(flags,"deaf"),
                        live=Flag(flags,"self_stream")});
                }
            return new("connected",new{members,mute,deaf,channel=Text(channel,"name"),id=Text(channel,"id")});
        }catch(Rejected error){
            if(error.Code==4006){session=null;stage="authentication";}
            return new(stage,null,error.Code);
        }
        catch(Exception ex) when(ex is System.Net.Http.HttpRequestException or System.Security.Cryptography.CryptographicException or
            IOException or TimeoutException or OperationCanceledException or JsonException or InvalidOperationException or
            System.Collections.Generic.KeyNotFoundException or UnauthorizedAccessException){
            session=null;
            if(stage=="write")return new("unknown");
            if(stage=="permissions" && ex is IOException)return new("connection");
            return new(stage);
        }finally{
            if(session!=pipe)pipe.Dispose();
        }
    }
}

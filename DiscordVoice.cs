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
    internal record Snapshot(string Status,object? Voice=null);
    internal static async Task<Snapshot> Read(string? toggle=null)
    {
        var clientId=Environment.GetEnvironmentVariable("PULPIT4_DISCORD_CLIENT_ID");
        var token=Environment.GetEnvironmentVariable("PULPIT4_DISCORD_RPC_TOKEN");
        if(string.IsNullOrEmpty(clientId)||string.IsNullOrEmpty(token))return new("configuration");
        using var timeout=new CancellationTokenSource(2500);
        var ct=timeout.Token;
        string stage="connection";
        try{
            using var pipe=new NamedPipeClientStream(".","discord-ipc-0",PipeDirection.InOut,PipeOptions.Asynchronous);
            await pipe.ConnectAsync(300,ct);
            async Task Send(int op,object body){
                var data=JsonSerializer.SerializeToUtf8Bytes(body);
                await pipe.WriteAsync(BitConverter.GetBytes(op),ct);
                await pipe.WriteAsync(BitConverter.GetBytes(data.Length),ct);
                await pipe.WriteAsync(data,ct);
            }
            async Task<JsonElement> Receive(){
                var header=new byte[8];await pipe.ReadExactlyAsync(header,ct);
                var length=BitConverter.ToInt32(header,4);
                if(BitConverter.ToInt32(header)!=1||length<2||length>1048576)throw new IOException();
                var data=new byte[length];await pipe.ReadExactlyAsync(data,ct);
                return JsonSerializer.Deserialize<JsonElement>(data);
            }
            async Task<JsonElement> Command(string cmd,object args){
                var nonce=Guid.NewGuid().ToString();
                await Send(1,new{cmd,args,nonce});
                while(true){
                    var reply=await Receive();
                    if(!reply.TryGetProperty("nonce",out var id)||id.GetString()!=nonce)continue;
                    if(reply.TryGetProperty("evt",out var evt)&&evt.GetString()=="ERROR")throw new IOException();
                    return reply.GetProperty("data");
                }
            }
            await Send(0,new{v=1,client_id=clientId});await Receive();
            stage="authentication";
            await Command("AUTHENTICATE",new{access_token=token});
            stage="permissions";
            var channel=await Command("GET_SELECTED_VOICE_CHANNEL",new{});
            if(channel.ValueKind!=JsonValueKind.Object)return new("idle");
            if(toggle=="open"){
                var id=channel.GetProperty("id").GetString();
                var guild=channel.TryGetProperty("guild_id",out var g)?g.GetString():null;
                if(!ulong.TryParse(id,out _)||(guild!=null&&!ulong.TryParse(guild,out _)))return new("channel");
                System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo($"discord://-/channels/{guild??"@me"}/{id}"){UseShellExecute=true});
            }
            var settings=await Command("GET_VOICE_SETTINGS",new{});
            bool mute=settings.GetProperty("mute").GetBoolean(),deaf=settings.GetProperty("deaf").GetBoolean();
            if(toggle=="mute")await Command("SET_VOICE_SETTINGS",new{mute=!mute});
            if(toggle=="deaf")await Command("SET_VOICE_SETTINGS",new{deaf=!deaf});
            var names=channel.GetProperty("voice_states").EnumerateArray().Select(v=>v.TryGetProperty("nick",out var nick)&&nick.ValueKind==JsonValueKind.String?nick.GetString():v.GetProperty("user").GetProperty("username").GetString()).ToArray();
            return new("connected",new{names,mute,deaf});
        }catch(Exception ex) when(ex is IOException or TimeoutException or OperationCanceledException or JsonException or InvalidOperationException or System.Collections.Generic.KeyNotFoundException or UnauthorizedAccessException){return new(stage);}
    }
}

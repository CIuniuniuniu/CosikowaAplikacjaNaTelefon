#!/usr/bin/env bash
# Run with .NET 8 on Linux in an isolated simulator (no desktop Discord).
set -eu
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp "$(dirname "$0")/../../DiscordVoice.cs" "$work/"
cd "$work"
cat > test.csproj <<'PROJECT'
<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework><OutputType>Exe</OutputType><ImplicitUsings>enable</ImplicitUsings><Nullable>enable</Nullable></PropertyGroup></Project>

PROJECT
cat > DiscordPairing.cs <<'PAIR'
namespace Pulpit4;
static class DiscordPairing{
 public const string AppId="fixture";
 public static string? Load()=>null;
 public static bool saved;
 public static void Save(string token){if(token!="verified")throw new Exception();saved=true;}
 public static Task<string> Exchange(string code,string secret,CancellationToken ct)=>code=="test-code"?Task.FromResult(secret):throw new Exception();
}
PAIR
cat > Program.cs <<'TEST'
using System.IO.Pipes;
using System.Text.Json;
using Pulpit4;
Environment.SetEnvironmentVariable("PULPIT4_DISCORD_CLIENT_ID","fixture");
Environment.SetEnvironmentVariable("PULPIT4_DISCORD_RPC_TOKEN","fixture");
for(int round=0;round<2;round++){
 using var pipe=new NamedPipeServerStream("discord-ipc-0",PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous);
 var task=DiscordVoice.Read();
 await pipe.WaitForConnectionAsync();
 async Task Reply(string expected,object? data,bool error=false,bool drop=false){
 var header=new byte[8];await pipe.ReadExactlyAsync(header);var body=new byte[BitConverter.ToInt32(header,4)];await pipe.ReadExactlyAsync(body);
 var req=JsonSerializer.Deserialize<JsonElement>(body);var cmd=req.TryGetProperty("cmd",out var c)?c.GetString():"hello";
 if(expected!=cmd)throw new Exception(cmd);
 if(cmd=="SELECT_VOICE_CHANNEL"){
    var argsJson=req.GetProperty("args");
    if(data==null?argsJson.GetProperty("channel_id").ValueKind!=JsonValueKind.Null:
        argsJson.GetProperty("channel_id").GetString()!="12345"||argsJson.GetProperty("force").GetBoolean())throw new Exception("target");
 }
 if(drop){pipe.Disconnect();return;}
 var reply=JsonSerializer.SerializeToUtf8Bytes(new{evt=cmd=="hello"?"READY":error?"ERROR":null,nonce=req.TryGetProperty("nonce",out var n)?n.GetString():null,data});
 await pipe.WriteAsync(BitConverter.GetBytes(1));await pipe.WriteAsync(BitConverter.GetBytes(reply.Length));await pipe.WriteAsync(reply);
 }
 await Reply("hello",new{});await Reply("AUTHENTICATE",new{});
 await Reply("GET_SELECTED_VOICE_CHANNEL",null);
 if((await task).Status!="idle")throw new Exception();
 Console.WriteLine("PASS idle, round "+round);
 var channel=new{id="12345",name="Test",voice_states=new[]{new{nick="Tester",user=new{id="1",avatar="abc"},voice_state=new{self_mute=true,self_deaf=false,self_stream=true}}}};
 var join=DiscordVoice.Read("join:12345");
 await Reply("GET_SELECTED_VOICE_CHANNEL",null);
 await Reply("SELECT_VOICE_CHANNEL",channel);
 if((await join).Status!="joined")throw new Exception("join");
 var members=DiscordVoice.Read();
 await Reply("GET_SELECTED_VOICE_CHANNEL",channel);
 await Reply("GET_VOICE_SETTINGS",new{mute=true,deaf=false});
 var person=JsonSerializer.SerializeToElement((await members).Voice).GetProperty("members")[0];
 if(!person.GetProperty("muted").GetBoolean()||!person.GetProperty("live").GetBoolean()||person.GetProperty("avatar").GetString()!="abc")throw new Exception("members");
 var busy=DiscordVoice.Read("join:12345");
 await Reply("GET_SELECTED_VOICE_CHANNEL",channel);
 if((await busy).Status!="already")throw new Exception("force");
 var leave=DiscordVoice.Read("leave");
 await Reply("GET_SELECTED_VOICE_CHANNEL",channel);
 await Reply("SELECT_VOICE_CHANNEL",null);
 if((await leave).Status!="left")throw new Exception("leave");
 Console.WriteLine("PASS join, participants, no forced switch, leave");
 foreach(var mode in new[]{"mute","deaf","error","drop"}){
 var change=DiscordVoice.Read(mode=="deaf"?"deaf":"mute");
 await Reply("GET_SELECTED_VOICE_CHANNEL",new{voice_states=new[]{new{nick="Tester"}}});
 await Reply("GET_VOICE_SETTINGS",new{mute=false,deaf=false});
 await Reply("SET_VOICE_SETTINGS",mode=="error"?new{code=4007}:new{mute=true,deaf=true},mode=="error",mode=="drop");
 var result=await change;
 if(mode=="error"?result.Status!="write"||result.RpcCode!=4007:mode=="drop"?result.Status!="unknown":result.Status!="connected")throw new Exception(result.Status);
 Console.WriteLine("PASS "+mode);
 }
}
TEST
timeout 45 dotnet run -p:NuGetAudit=false

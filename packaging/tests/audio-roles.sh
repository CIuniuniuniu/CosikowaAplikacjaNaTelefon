#!/usr/bin/env bash
# Exercises the switch logic without changing audio devices or activating COM.
set -euo pipefail
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cp PlaybackDevices.cs "$out/"
cd "$out"
cat > test.csproj <<'XML'
<Project Sdk="Microsoft.NET.Sdk">
 <PropertyGroup><TargetFramework>net8.0</TargetFramework><OutputType>Exe</OutputType><Nullable>enable</Nullable></PropertyGroup>
 <ItemGroup><PackageReference Include="NAudio.Wasapi" Version="2.2.1"/></ItemGroup>
</Project>
XML
cat > Program.cs <<'CS'
using System;
using System.Collections.Generic;
using System.Linq;
using NAudio.CoreAudioApi;
using Pulpit4;
[assembly:System.Runtime.Versioning.SupportedOSPlatform("windows")]
var writes=new List<string>();
void Record(string id,Role role)=>writes.Add(id+"."+role);
void Check(params string[] expected){
    if(!writes.SequenceEqual(expected))throw new Exception("Unexpected writes: "+string.Join(", ",writes));
    writes.Clear();
}
PlaybackDevices.SwitchRoles("headset","speakers","speakers",Record);
Check("headset.Console","headset.Multimedia");
PlaybackDevices.SwitchRoles("headset","headset","headset",Record);
Check();
PlaybackDevices.SwitchRoles("headset","headset","speakers",Record);
Check("headset.Multimedia");
try {
    PlaybackDevices.SwitchRoles("headset","speakers","speakers",(id,role)=>{
        if(role==Role.Multimedia)throw new InvalidOperationException();
        Record(id,role);
    });
    throw new Exception("Missing switch failure");
}catch(InvalidOperationException){}
Check("headset.Console","speakers.Console");
Console.WriteLine("PASS default audio roles, no redundant switches, communications preserved, rollback");
CS
dotnet run -p:NuGetAudit=false

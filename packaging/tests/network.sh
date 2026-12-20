#!/usr/bin/env bash
# Run offline on any OS with a .NET 8 SDK. Samples are synthetic.
set -euo pipefail
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
cp NetworkTile.cs "$out/"
cd "$out"
cat > NetworkChecks.csproj <<'XML'
<Project Sdk="Microsoft.NET.Sdk.Web">
  <PropertyGroup><TargetFramework>net8.0</TargetFramework><Nullable>enable</Nullable></PropertyGroup>
</Project>
XML
cat > Program.cs <<'CS'
using System;
using Pulpit4;
var meter=new NetworkTile.Meter();
void Expect(NetworkTile.Counters? sample,double t,bool connected,double? down=null,double? up=null){
    if(meter.Read(sample,t)!=new NetworkTile.Rates(connected,down,up))
        throw new Exception($"Network rate mismatch at {t}s");
}
Expect(null,0,false);
Expect(new("a",0,0),1,true);
Expect(new("a",375000,187500),2.5,true,2,1);
Expect(new("a",375000,187500),3.5,true,0,0);
Expect(new("a",5,0),4,true);
Expect(new("b",750000,500000),5,true);
Expect(new("b",1000000,625000),15,true);
Expect(null,16,false);
Expect(new("b",1000000,625000),17,true);
Console.WriteLine("PASS network rates, idle, reset, change of adapter, sleep and reconnect");
CS
dotnet run -p:NuGetAudit=false

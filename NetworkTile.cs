using System;
using System.Diagnostics;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;

namespace Pulpit4;

// Use one outbound adapter. Adding every Ethernet, Wi-Fi and tunnel counter would
// count forwarded packets several times. Local network traffic is also included.
internal static class NetworkTile
{
    internal record Counters(string Id,long Received,long Sent);
    internal record Rates(bool Connected,double? Down=null,double? Up=null);
    internal sealed class Meter
    {
        Counters? previous;
        double last;
        internal Rates Read(Counters? sample,double now)
        {
            var prior=previous;
            var seconds=now-last;
            previous=sample;
            last=now;
            if(sample==null)return new(false);
            if(prior==null || prior.Id!=sample.Id || seconds<=0 || seconds>5 ||
                sample.Received<prior.Received || sample.Sent<prior.Sent)return new(true);
            // Decimal megabits / second, using actual monotonic sampling intervals.
            return new(true,(sample.Received-prior.Received)*8e-6/seconds,
                            (sample.Sent-prior.Sent)*8e-6/seconds);
        }
    }

    [DllImport("iphlpapi.dll")]
    static extern uint GetBestInterface(uint destination,out uint index);

    static Counters? Sample()
    {
        try{
            // This Windows routing table query does not send any packets.
            uint route=0;
            if(OperatingSystem.IsWindows() && GetBestInterface(0x01010101,out route)!=0)route=0;
            NetworkInterface? fallback=null;
            foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()){
                if(nic.OperationalStatus!=OperationalStatus.Up ||
                   nic.NetworkInterfaceType==NetworkInterfaceType.Loopback)continue;
                try{
                    var ip=nic.GetIPProperties();
                    if(route!=0 && nic.Supports(NetworkInterfaceComponent.IPv4) &&
                       ip.GetIPv4Properties().Index==route)return Counts(nic);
                    if(fallback==null && ip.GatewayAddresses.Any(g=>!g.Address.Equals(IPAddress.Any) &&
                        !g.Address.Equals(IPAddress.IPv6Any)))fallback=nic;
                }catch(NetworkInformationException){ /* Adapter changed while being read. */ }
            }
            return fallback==null?null:Counts(fallback);
        }catch(Exception e) when(e is NetworkInformationException or NotSupportedException or InvalidOperationException){
            return null;
        }
    }
    static Counters Counts(NetworkInterface adapter)
    {
        var stats=adapter.GetIPStatistics();
        return new(adapter.Id,stats.BytesReceived,stats.BytesSent);
    }
    static async Task<long?> Probe()
    {
        try{
            using var ping=new Ping();
            var reply=await ping.SendPingAsync(IPAddress.Parse("1.1.1.1"),800);
            return reply.Status==IPStatus.Success ? reply.RoundtripTime : null;
        }catch(Exception e) when(e is PingException or NotSupportedException or UnauthorizedAccessException){
            return null;
        }
    }

    internal static void Map(WebApplication app)
    {
        var gate=new object();
        var clock=Stopwatch.StartNew();
        var meter=new Meter();
        Rates rates=new(false);
        double nextSample=0,nextProbe=0;
        Task<long?>? probe=null;
        long? lastLatency=null;
        app.MapGet("/api/network",(bool? ping)=>{
            lock(gate){
                double now=clock.Elapsed.TotalSeconds;
                if(now>=nextSample){
                    rates=meter.Read(Sample(),now);
                    nextSample=now+.45;
                    if(rates.Down==null){probe=null;lastLatency=null;}
                }
                long? latency=null;
                if(ping==true && rates.Connected){
                    if(probe?.IsCompletedSuccessfully==true)lastLatency=probe.Result;
                    if(now>=nextProbe && (probe==null || probe.IsCompleted)){
                        probe=Probe();
                        nextProbe=now+5;
                    }
                    latency=lastLatency;
                }
                return Results.Json(new{rates.Connected,rates.Down,rates.Up,ping=latency});
            }
        });
    }
}

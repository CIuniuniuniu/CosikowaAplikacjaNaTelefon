using System;
using System.Collections.Generic;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
namespace Pulpit4;

public record Mode(int Width,int Height,int Hz)
{
    public override string ToString() => $"{Width} × {Height} · {Hz} Hz";
}
public static class Hardware
{
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool EnumDisplaySettings(string device,int index,[In,Out] byte[] buffer);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettingsEx(string device,byte[] mode,IntPtr hwnd,uint flags,IntPtr param);
    [DllImport("user32.dll")] public static extern bool LockWorkStation();
    [DllImport("user32.dll")] static extern void keybd_event(byte key,byte scan,uint flags,UIntPtr extra);
    public static void Volume(byte key){keybd_event(key,0,0,UIntPtr.Zero);keybd_event(key,0,2,UIntPtr.Zero);}
    static byte[]? Read(string device,int index){
        byte[] buffer=new byte[220]; BitConverter.GetBytes((short)220).CopyTo(buffer,68);
        return EnumDisplaySettings(device,index,buffer)?buffer:null;
    }
    static Mode Decode(byte[] b)=>new(BitConverter.ToInt32(b,172),BitConverter.ToInt32(b,176),BitConverter.ToInt32(b,184));
    public static Mode Current(string device)=>Decode(Read(device,-1)??throw new InvalidOperationException("Ekran jest odłączony."));
    public static IEnumerable<Mode> Modes(string device){
        HashSet<Mode> seen=new();
        for(int i=0;Read(device,i) is byte[] b;i++){
            var mode=Decode(b);
            if(BitConverter.ToInt32(b,168)==32 && seen.Add(mode)) yield return mode;
        }
    }
    public static bool Apply(string device,Mode mode){
        var b=Read(device,-1);
        if(b==null || !Modes(device).Contains(mode))return false;
        BitConverter.GetBytes(0x580000).CopyTo(b,72);
        BitConverter.GetBytes(mode.Width).CopyTo(b,172);BitConverter.GetBytes(mode.Height).CopyTo(b,176);BitConverter.GetBytes(mode.Hz).CopyTo(b,184);
        return ChangeDisplaySettingsEx(device,b,IntPtr.Zero,2,IntPtr.Zero)==0 && ChangeDisplaySettingsEx(device,b,IntPtr.Zero,0,IntPtr.Zero)==0;
    }
    static double? Query(string query,Func<IEnumerable<ManagementObject>,double?> read){
        try{
            using var search=new ManagementObjectSearcher(query);
            using var result=search.Get();
            return read(result.Cast<ManagementObject>());
        }catch{return null;}
    }
    public static double?[] Metrics(){
        var cpu=Query("SELECT PercentProcessorTime FROM Win32_PerfFormattedData_PerfOS_Processor WHERE Name='_Total'",rows=>rows.Select(r=>(double?)Convert.ToDouble(r["PercentProcessorTime"])).FirstOrDefault());
        var ram=Query("SELECT FreePhysicalMemory,TotalVisibleMemorySize FROM Win32_OperatingSystem",rows=>rows.Select(r=>(double?)(100*(1-Convert.ToDouble(r["FreePhysicalMemory"])/Convert.ToDouble(r["TotalVisibleMemorySize"])))).FirstOrDefault());
        var gpu=Query("SELECT Name,UtilizationPercentage FROM Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine",rows=>rows.GroupBy(r=>System.Text.RegularExpressions.Regex.Replace(r["Name"]?.ToString()??"","^pid_[0-9]+_","")).Select(g=>(double?)Math.Min(100,g.Sum(r=>Convert.ToDouble(r["UtilizationPercentage"])))).Max());
        var idle=Query("SELECT PercentIdleTime FROM Win32_PerfFormattedData_PerfDisk_PhysicalDisk WHERE Name='_Total'",rows=>rows.Select(r=>(double?)Convert.ToDouble(r["PercentIdleTime"])).FirstOrDefault());
        return new[]{cpu,gpu,ram,idle.HasValue ? Math.Clamp(100-idle.Value,0,100) : (double?)null};
    }
}

using System;
using System.Runtime.InteropServices;
namespace Pulpit4;

internal static class AudioLevel
{
    // Windows Core Audio, default multimedia playback endpoint.
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    private class Enumerator {}
    [ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevices
    {
        void EnumAudioEndpoints(int flow,uint mask,out IntPtr collection);
        void GetDefaultAudioEndpoint(int flow,int role,out IDevice device);
    }
    [ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IDevice
    {
        void Activate(ref Guid iid,uint context,IntPtr args,[MarshalAs(UnmanagedType.Interface)] out IVolume volume);
    }
    [ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IVolume
    {
        void RegisterControlChangeNotify(IntPtr callback);
        void UnregisterControlChangeNotify(IntPtr callback);
        void GetChannelCount(out uint channels);
        void SetMasterVolumeLevel(float level,ref Guid context);
        void SetMasterVolumeLevelScalar(float level,ref Guid context);
        void GetMasterVolumeLevel(out float level);
        void GetMasterVolumeLevelScalar(out float level);
        void SetChannelVolumeLevel(uint channel,float level,ref Guid context);
        void SetChannelVolumeLevelScalar(uint channel,float level,ref Guid context);
        void GetChannelVolumeLevel(uint channel,out float level);
        void GetChannelVolumeLevelScalar(uint channel,out float level);
        void SetMute([MarshalAs(UnmanagedType.Bool)] bool mute,ref Guid context);
        void GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
    }
    internal static (int Percent,bool Muted)? Read(int? setPercent=null)
    {
        IDevices? devices=null; IDevice? device=null; IVolume? volume=null;
        try{
            devices=(IDevices)new Enumerator();
            devices.GetDefaultAudioEndpoint(0,1,out device);
            var id=typeof(IVolume).GUID;
            device.Activate(ref id,23,IntPtr.Zero,out volume);
            if(setPercent.HasValue){var context=Guid.Empty;volume.SetMasterVolumeLevelScalar(Math.Clamp(setPercent.Value,0,100)/100f,ref context);}
            volume.GetMasterVolumeLevelScalar(out float level);
            volume.GetMute(out bool muted);
            return ((int)Math.Round(level*100),muted);
        }catch(COMException){return null;}
        finally{
            if(volume!=null)Marshal.ReleaseComObject(volume);
            if(device!=null)Marshal.ReleaseComObject(device);
            if(devices!=null)Marshal.ReleaseComObject(devices);
        }
    }
}

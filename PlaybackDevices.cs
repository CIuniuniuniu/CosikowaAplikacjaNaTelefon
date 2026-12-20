using System;
using System.Runtime.InteropServices;
using NAudio.CoreAudioApi;

namespace Pulpit4;

// Windows Core Audio exposes the default endpoint for reading. Windows 10/11's
// IPolicyConfig COM interface also supports changing the user's playback route.
internal static class PlaybackDevices
{
    [ComImport, Guid("870AF99C-171D-4F9E-AF0D-E63DF40C2BC9")]
    sealed class PolicyClient { }

    [ComImport, Guid("F8679F50-850A-41CF-9C72-430F290290C8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPolicyConfig
    {
        // Reserved vtable slots. Only SetDefaultEndpoint is called.
        void GetMixFormat();
        void GetDeviceFormat();
        void ResetDeviceFormat();
        void SetDeviceFormat();
        void GetProcessingPeriod();
        void SetProcessingPeriod();
        void GetShareMode();
        void SetShareMode();
        void GetPropertyValue();
        void SetPropertyValue();
        void SetDefaultEndpoint([MarshalAs(UnmanagedType.LPWStr)] string endpoint, Role role);
    }

    internal static string? Default(MMDeviceEnumerator devices,Role role)
    {
        try {
            using var device=devices.GetDefaultAudioEndpoint(DataFlow.Render,role);
            return device.ID;
        } catch(COMException) { return null; }
    }

    // Keep an explicit communications device (e.g. a Discord headset) untouched.
    internal static void SwitchRoles(string target,string? console,string? media,Action<string,Role> set)
    {
        if(console!=target)set(target,Role.Console);
        if(media==target)return;
        try { set(target,Role.Multimedia); }
        catch {
            if(console!=null && console!=target)set(console,Role.Console);
            throw;
        }
    }

    static readonly object gate=new();
    internal static void Select(string hash,Func<string,string> deviceHash)
    {
        lock(gate){
            using var devices=new MMDeviceEnumerator();
            // Revalidate at click time. Never pass an ID supplied by the UI to COM.
            foreach(var device in devices.EnumerateAudioEndPoints(DataFlow.Render,DeviceState.Active))
            using(device){
                var id=device.ID;
                if(deviceHash(id)!=hash)continue;
                var client=new PolicyClient();
                try {
                    var policy=(IPolicyConfig)(object)client;
                    SwitchRoles(id,Default(devices,Role.Console),Default(devices,Role.Multimedia),policy.SetDefaultEndpoint);
                } finally { Marshal.ReleaseComObject(client); }
                return;
            }
            throw new InvalidOperationException("Wyjście nie jest już dostępne.");
        }
    }
}

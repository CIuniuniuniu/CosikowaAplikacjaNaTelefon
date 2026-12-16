using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Threading;
using System.Threading.Tasks;
using NAudio.CoreAudioApi;
using NAudio.CoreAudioApi.Interfaces;

namespace Pulpit4;

// Only session peaks are read. There is deliberately no endpoint meter or loopback.
internal sealed class SpotifyMeter
{
    readonly object gate = new();
    readonly int[] history = new int[48];
    long lastRequest;
    bool running;
    int silence;

    public int[] Read(CancellationToken stopping)
    {
        lock (gate)
        {
            lastRequest = Environment.TickCount64;
            if (!running)
            {
                running = true;
                _ = Task.Run(() => Sample(stopping));
            }
            return (int[])history.Clone();
        }
    }

    internal static bool Matches(string name, int session, int current) =>
        session == current && string.Equals(name, "Spotify", StringComparison.OrdinalIgnoreCase);

    static List<AudioSessionControl> FindSessions()
    {
        var result = new List<AudioSessionControl>();
        using var self = Process.GetCurrentProcess();
        int current = self.SessionId;
        using var devices = new MMDeviceEnumerator();
        foreach (var endpoint in devices.EnumerateAudioEndPoints(DataFlow.Render, DeviceState.Active))
        using (endpoint)
        {
            try
            {
                var sessions = endpoint.AudioSessionManager.Sessions;
                for (int i = 0; i < sessions.Count; i++)
                {
                    var item = sessions[i];
                    bool keep = false;
                    try
                    {
                        if (item.State != AudioSessionState.AudioSessionStateActive || item.GetProcessID == 0) continue;
                        using var owner = Process.GetProcessById((int)item.GetProcessID);
                        if (!Matches(owner.ProcessName, owner.SessionId, current)) continue;
                        result.Add(item);
                        keep = true;
                    }
                    catch (Exception) { /* Session closed or process inaccessible. */ }
                    finally { if (!keep) item.Dispose(); }
                }
            }
            catch (Exception) { /* A device may disappear during enumeration. */ }
        }
        return result;
    }

    internal void Push(float peak)
    {
        lock (gate)
        {
            silence = peak > .0001f ? 0 : silence + 1;
            if (silence >= 5) { Array.Clear(history); return; }
            Array.Copy(history, 1, history, 0, history.Length - 1);
            history[^1] = (int)Math.Round(100 * Math.Sqrt(Math.Clamp(peak, 0, 1)));
        }
    }

    void Sample(CancellationToken stopping)
    {
        try
        {
            while (!stopping.IsCancellationRequested)
            {
                var sessions = FindSessions();
                try
                {
                    // Refresh process membership periodically, including after device switches.
                    for (int i = 0; i < (sessions.Count == 0 ? 20 : 100); i++)
                    {
                        lock (gate) if (Environment.TickCount64 - lastRequest > 900) return;
                        float peak = 0;
                        foreach (var item in sessions)
                        {
                            if (item.State == AudioSessionState.AudioSessionStateActive)
                                peak = Math.Max(peak, item.AudioMeterInformation.MasterPeakValue);
                        }
                        Push(peak);
                        if (stopping.WaitHandle.WaitOne(32)) return;
                    }
                }
                finally { foreach (var item in sessions) item.Dispose(); }
            }
        }
        catch (Exception) { /* Retry on the next poll; never substitute another source. */ }
        finally { lock (gate) { Array.Clear(history); running = false; } }
    }
}

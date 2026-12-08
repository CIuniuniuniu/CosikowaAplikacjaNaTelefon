using System;
namespace Pulpit4;
internal static class Playback
{
    internal static (double Percent,string Label)? Timeline(TimeSpan start, TimeSpan end,
        TimeSpan position, DateTimeOffset updated, DateTimeOffset now, double rate)
    {
        double duration=(end-start).TotalSeconds;
        if(duration<=0 || !double.IsFinite(rate))return null;
        double elapsed=(position-start).TotalSeconds;
        if(updated> DateTimeOffset.UnixEpoch && updated<=now)
            elapsed+=(now-updated).TotalSeconds*rate;
        elapsed=Math.Clamp(elapsed,0,duration);
        return (100*elapsed/duration,$"{Clock(elapsed)} / {Clock(duration)}");
    }
    static string Clock(double seconds){
        var time=TimeSpan.FromSeconds(Math.Floor(seconds));
        return time.TotalHours>=1 ? time.ToString(@"h\:mm\:ss") : time.ToString(@"m\:ss");
    }
}

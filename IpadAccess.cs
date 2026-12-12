using System;
using System.Net;
using System.Security.Cryptography;

namespace Pulpit4;

internal sealed class IpadAccess
{
    internal const int Port = 43872;
    internal IPAddress Address { get; }
    readonly IPAddress mask;
    readonly object gate = new();
    string token = "";
    string pin = "";
    int failures;
    long retryAfter;

    internal IpadAccess(IPAddress address, IPAddress subnetMask)
    {
        Address = address;
        mask = subnetMask;
    }

    internal static bool IsPrivate(IPAddress address)
    {
        var b = address.GetAddressBytes();
        return b.Length == 4 && (b[0] == 10 || b[0] == 192 && b[1] == 168 ||
            b[0] == 172 && b[1] >= 16 && b[1] <= 31);
    }

    internal bool IsLocal(IPAddress? remote)
    {
        if (remote == null || !IsPrivate(remote)) return false;
        var a = Address.GetAddressBytes();
        var b = remote.GetAddressBytes();
        var m = mask.GetAddressBytes();
        for (int i = 0; i < 4; i++)
            if ((a[i] & m[i]) != (b[i] & m[i])) return false;
        return true;
    }

    internal string Reset()
    {
        lock (gate)
        {
            token = "";
            failures = 0;
            retryAfter = 0;
            pin = RandomNumberGenerator.GetInt32(10000000, 100000000).ToString();
            return pin;
        }
    }

    internal string? Pair(string candidate)
    {
        lock (gate)
        {
            if (pin.Length == 0 || Environment.TickCount64 < retryAfter) return null;
            if (candidate != pin)
            {
                if (++failures >= 5)
                {
                    retryAfter = Environment.TickCount64 + 30000;
                    failures = 0;
                }
                return null;
            }
            pin = "";
            token = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            return token;
        }
    }

    internal bool Accepts(string header)
    {
        lock (gate) return token.Length != 0 && header == "Bearer " + token;
    }
}

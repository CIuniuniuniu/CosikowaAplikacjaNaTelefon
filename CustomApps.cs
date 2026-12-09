using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Text.Json;
namespace Pulpit4;
public partial class Main
{
    record CustomApp(string Id,string Name,string File);
    List<CustomApp> ReadCustomApps(){
        string path=Path.Combine(folder,"custom-apps.json");
        return File.Exists(path)?JsonSerializer.Deserialize<List<CustomApp>>(File.ReadAllText(path))??new():new();
    }
    void SaveCustomApps(List<CustomApp> list){
        Directory.CreateDirectory(folder);
        string file=Path.Combine(folder,"custom-apps.json"),temp=file+"."+Guid.NewGuid().ToString("N");
        try{File.WriteAllText(temp,JsonSerializer.Serialize(list));File.Move(temp,file,true);}
        finally{if(File.Exists(temp))File.Delete(temp);}
    }
    [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
    struct ShellIconInfo{
        public IntPtr Icon;
        public int Index;
        public uint Attributes;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=260)] public string Name;
        [MarshalAs(UnmanagedType.ByValTStr,SizeConst=80)] public string Type;
    }
    [DllImport("shell32.dll",CharSet=CharSet.Unicode)]
    static extern IntPtr SHGetFileInfo(string path,uint attributes,out ShellIconInfo info,uint size,uint flags);
    [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr icon);
    readonly Dictionary<string,string> shortcutIcons=new();
    string? ShortcutIcon(CustomApp app){
        if(shortcutIcons.TryGetValue(app.Id,out var cached))return cached;
        if(!File.Exists(app.File) || SHGetFileInfo(app.File,0,out var info,(uint)Marshal.SizeOf<ShellIconInfo>(),0x100)==IntPtr.Zero || info.Icon==IntPtr.Zero)return null;
        try{
            using var icon=System.Drawing.Icon.FromHandle(info.Icon);
            using var bitmap=icon.ToBitmap();
            using var buffer=new MemoryStream();
            bitmap.Save(buffer,ImageFormat.Png);
            return shortcutIcons[app.Id]="data:image/png;base64,"+Convert.ToBase64String(buffer.ToArray());
        }catch(ArgumentException){return null;}finally{DestroyIcon(info.Icon);}
    }
    bool pickingApp;
    void PickCustomApp(){
        if(pickingApp)return;
        pickingApp=true;
        try{
            var picker=new Microsoft.Win32.OpenFileDialog{Title="Wybierz aplikację dla panelu telefonu",DereferenceLinks=false,Filter="Program lub skrót|*.exe;*.lnk"};
            if(picker.ShowDialog()!=true)return;
            var list=ReadCustomApps();
            if(list.Any(a=>string.Equals(a.File,picker.FileName,StringComparison.OrdinalIgnoreCase)))return;
            list.Add(new CustomApp(Guid.NewGuid().ToString("N"),Path.GetFileNameWithoutExtension(picker.FileName),picker.FileName));
            SaveCustomApps(list);
        }finally{pickingApp=false;}
    }
}

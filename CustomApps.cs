using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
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
    bool pickingApp;
    void PickCustomApp(){
        if(pickingApp)return;
        pickingApp=true;
        try{
            var picker=new Microsoft.Win32.OpenFileDialog{Title="Wybierz aplikację dla panelu telefonu",Filter="Program lub skrót|*.exe;*.lnk"};
            if(picker.ShowDialog()!=true)return;
            var list=ReadCustomApps();
            if(list.Any(a=>string.Equals(a.File,picker.FileName,StringComparison.OrdinalIgnoreCase)))return;
            list.Add(new CustomApp(Guid.NewGuid().ToString("N"),Path.GetFileNameWithoutExtension(picker.FileName),picker.FileName));
            SaveCustomApps(list);
        }finally{pickingApp=false;}
    }
}

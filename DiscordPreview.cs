using System;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Interop;
using System.Windows.Threading;
using Windows.Graphics.Capture;
using Windows.Graphics.DirectX;
using Windows.Graphics.DirectX.Direct3D11;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;

namespace Pulpit4;

// Only a user-selected source, on demand, with an expiry if the phone disappears.
internal sealed class DiscordPreview
{
    [DllImport("d3d11.dll")]
    static extern int D3D11CreateDevice(IntPtr adapter,int driver,IntPtr software,uint flags,
        IntPtr levels,uint count,uint sdk,out IntPtr device,out int level,out IntPtr context);
    [DllImport("d3d11.dll")]
    static extern int CreateDirect3D11DeviceFromDXGIDevice(IntPtr dxgi,out IntPtr result);

    static IDirect3DDevice CreateDevice(){
        IntPtr device=0,context=0,dxgi=0,winrt=0;
        try{
            Marshal.ThrowExceptionForHR(D3D11CreateDevice(0,1,0,32,0,0,7,out device,out _,out context));
            var iid=new Guid("54ec77fa-1377-44e6-8c32-88fd5f44c84c");
            Marshal.ThrowExceptionForHR(Marshal.QueryInterface(device,ref iid,out dxgi));
            Marshal.ThrowExceptionForHR(CreateDirect3D11DeviceFromDXGIDevice(dxgi,out winrt));
            return WinRT.MarshalInterface<IDirect3DDevice>.FromAbi(winrt);
        }finally{
            foreach(var p in new[]{winrt,dxgi,context,device})if(p!=0)Marshal.Release(p);
        }
    }

    readonly DispatcherTimer expiry=new(){Interval=TimeSpan.FromSeconds(6)};
    GraphicsCaptureItem? item;
    IDirect3DDevice? device;
    Direct3D11CaptureFramePool? pool;
    GraphicsCaptureSession? capture;
    int generation;
    bool picking,encoding;
    public bool Active=>capture!=null;
    const DirectXPixelFormat Format=DirectXPixelFormat.B8G8R8A8UIntNormalized;
    public DiscordPreview(){expiry.Tick+=(_,_)=>Stop();}
    public void Stop(){
        generation++;
        expiry.Stop();
        capture?.Dispose(); capture=null;
        pool?.Dispose(); pool=null;
        device?.Dispose(); device=null;
        item=null;
    }
    public async Task<bool> Start(Window host){
        if(picking)return false;
        Stop();
        var ticket=generation;
        picking=true;
        try{
            if(!GraphicsCaptureSession.IsSupported())return false;
            var picker=new GraphicsCapturePicker();
            WinRT.Interop.InitializeWithWindow.Initialize(picker,new WindowInteropHelper(host).EnsureHandle());
            var selected=await picker.PickSingleItemAsync();
            if(ticket!=generation||selected==null)return false;
            item=selected;
            selected.Closed+=(_,_)=>host.Dispatcher.InvokeAsync(()=>{if(ticket==generation)Stop();});
            device=CreateDevice();
            pool=Direct3D11CaptureFramePool.CreateFreeThreaded(device,Format,2,item.Size);
            capture=pool.CreateCaptureSession(item);
            capture.StartCapture();
            expiry.Start();
            return true;
        }catch(Exception){Stop();return false;}
        finally{picking=false;}
    }
    public async Task<byte[]?> Frame(){
        if(pool==null||encoding)return null;
        expiry.Stop();expiry.Start();
        int ticket=generation;
        encoding=true;
        try{
            using var frame=pool.TryGetNextFrame();
            if(frame==null)return null;
            var size=frame.ContentSize;
            if(size.Width<1||size.Height<1)return null;
            if(size.Width!=frame.Surface.Description.Width||size.Height!=frame.Surface.Description.Height){
                frame.Dispose();
                pool.Recreate(device,Format,2,size);
                return null;
            }
            using var bitmap=await SoftwareBitmap.CreateCopyFromSurfaceAsync(frame.Surface);
            using var stream=new InMemoryRandomAccessStream();
            var encoder=await BitmapEncoder.CreateAsync(BitmapEncoder.JpegEncoderId,stream);
            encoder.SetSoftwareBitmap(bitmap);
            double scale=Math.Min(1,Math.Min(800d/size.Width,480d/size.Height));
            encoder.BitmapTransform.ScaledWidth=(uint)Math.Max(1,size.Width*scale);
            encoder.BitmapTransform.ScaledHeight=(uint)Math.Max(1,size.Height*scale);
            await encoder.FlushAsync();
            stream.Seek(0);
            using var reader=new DataReader(stream.GetInputStreamAt(0));
            var bytes=new byte[(int)stream.Size];
            await reader.LoadAsync((uint)bytes.Length);
            reader.ReadBytes(bytes);
            return generation==ticket?bytes:null;
        }catch(Exception){if(ticket==generation)Stop();return null;}
        finally{encoding=false;}
    }
}

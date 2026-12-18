package pl.pulpit4.panel;

import android.app.*;
import android.content.*;
import android.graphics.*;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.webkit.*;
import android.net.Uri;
import android.util.Log;
import android.service.notification.StatusBarNotification;
import java.io.*;
import java.util.*;

public final class PetFixture extends Activity {
    private final Handler h=new Handler(Looper.getMainLooper());
    private long started;
    private LinearLayout items;
    private Inbox inbox;
    private WebView web;
    private View card;
    private final Set<Integer> hashes=new HashSet<>();
    private boolean startedOnce;
    private static void check(boolean ok,String label){if(!ok)throw new AssertionError(label);}
    private static void log(String msg){Log.i("PetVerify",msg);}
    private View child(){return items.getChildAt(0);}
    private boolean pet(){return child()!=null&&"Zwierzak".contentEquals(String.valueOf(child().getContentDescription()));}
    private boolean waiting(){return child() instanceof TextView&&((TextView)child()).getText().toString().startsWith("Czekam");}
    @Override public void onCreate(Bundle b){
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getSharedPreferences("inbox",0).edit().putString("mode","pin").apply();
        FrameLayout root=new FrameLayout(this);
        setContentView(root);
        web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);root.addView(web);
        inbox=new Inbox(this,web,root);
        card=root.getChildAt(1);
        items=(LinearLayout)((ScrollView)((LinearLayout)card).getChildAt(1)).getChildAt(0);
        check(android.animation.ValueAnimator.areAnimatorsEnabled(),"system animations disabled");
        web.setWebViewClient(new WebViewClient(){
            public void onPageFinished(WebView v,String url){
                if(startedOnce)return;
                startedOnce=true;
                inbox.picked(613,RESULT_OK,new Intent().setData(Uri.parse("content://pl.pulpit4.testinbox.sprite/file")));
                h.postDelayed(()->{
                    File f=new File(getFilesDir(),"companion.webp");
                    check(f.length()>0,"import failed");
                    log("PASS import through content URI, bytes="+f.length());
                    inbox.resume();started=SystemClock.elapsedRealtime();observe();
                },2500);
            }
        });
        web.loadDataWithBaseURL(null,"<body style='--orbit:#ff3322'><script>window.p4InboxRect=()=>[.04,.05,.92,.4]</script></body>","text/html","UTF-8",null);
    }
    private long first=-1;
    private void observe(){
        long now=SystemClock.elapsedRealtime();
        if(first<0&&waiting()){first=now;log("Waiting label visible");}
        if(first<0)check(now-started<9000,"no waiting label");
        else if(pet()){
            long dt=now-first;
            check(dt>=59800&&dt<62000,"wrong delay "+dt);
            log("PASS transition after "+dt+" ms");sample(0);return;
        }else{
            check(waiting()&&now-first<62000,"wrong idle state");
        }
        h.postDelayed(this::observe,80);
    }
    private void sample(int i){
        View view=child();
        check(pet()&&view.isShown()&&view.getWidth()>0&&view.getHeight()>0,"invisible pet");
        Bitmap b=Bitmap.createBitmap(view.getWidth(),view.getHeight(),Bitmap.Config.ARGB_8888);
        view.draw(new Canvas(b));
        int[] px=new int[b.getWidth()*b.getHeight()];
        b.getPixels(px,0,b.getWidth(),0,0,b.getWidth(),b.getHeight());b.recycle();
        int n=0;long balance=0;
        for(int p:px)if(Color.alpha(p)>100){n++;balance+=Color.red(p)-Color.blue(p);}
        check(n>150,"empty frame "+i);
        if(i<10){check(balance>0,"red tint");hashes.add(Arrays.hashCode(px));}
        if(i==9){
            check(hashes.size()>2,"no motion");
            log("PASS distinct red frames="+hashes.size()+" of 10");
            web.evaluateJavascript("document.body.style.setProperty('--orbit','#2255ff')",null);
        }
        if(i>=16)check(balance<0,"blue tint");
        if(i<110){h.postDelayed(()->sample(i+1),200);return;}
        log("PASS blue tint and 111 nonempty samples over full loop");
        Notification msg=new Notification.Builder(this,"test").setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle("Test").setContentText("Hello").build();
        MessengerListener.receive(this,new StatusBarNotification(MessengerListener.APP,MessengerListener.APP,1,null,10000,0,0,msg,android.os.Process.myUserHandle(),System.currentTimeMillis()));
        h.postDelayed(()->{
            check(!pet()&&child() instanceof LinearLayout&&MessengerListener.total==1,"message did not replace pet");
            MessengerListener.remove(null);
            h.postDelayed(()->{check(waiting(),"timer not reset");log("PASS message replaces pet and timer resets");},1200);
        },1200);
    }
    public static final class Source extends ContentProvider {
        @Override public ParcelFileDescriptor openFile(Uri uri,String mode)throws FileNotFoundException{
            File f=new File(getContext().getCacheDir(),"source.webp");
            try(InputStream in=getContext().getAssets().open("fixture.webp");FileOutputStream out=new FileOutputStream(f)){
                byte[] buf=new byte[16384];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);
            }catch(IOException e){throw new FileNotFoundException();}
            return ParcelFileDescriptor.open(f,ParcelFileDescriptor.MODE_READ_ONLY);
        }
        public boolean onCreate(){return true;}
        public String getType(Uri uri){return "image/webp";}
        public android.database.Cursor query(Uri u,String[] p,String s,String[] a,String o){return null;}
        public Uri insert(Uri u,ContentValues v){return null;}
        public int delete(Uri u,String s,String[] a){return 0;}
        public int update(Uri u,ContentValues v,String s,String[] a){return 0;}
    }
}

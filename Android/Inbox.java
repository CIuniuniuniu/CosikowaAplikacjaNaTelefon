package pl.pulpit4.panel;

import android.app.*;
import android.animation.ValueAnimator;
import android.graphics.drawable.RippleDrawable;
import android.content.res.ColorStateList;
import java.util.ArrayList;
import android.content.*;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.text.TextUtils;
import android.view.*;
import android.webkit.WebView;
import android.widget.*;
import org.json.JSONArray;

// Android renders the card in its own dashboard slot. No messages cross the WebView boundary.
final class Inbox {
    private final Activity activity;
    private final WebView web;
    private final LinearLayout card,items;
    private final ScrollView scroll;
    private final TextView count;
    private final ImageView logo;
    private final GradientDrawable backdrop,badge;
    private static final int DEFAULT=0xffb69afa;
    private int accent=DEFAULT,destination=DEFAULT;
    private ValueAnimator transition;
    private final ArrayList<Runnable> tints=new ArrayList<>();
    private final Handler timer=new Handler(Looper.getMainLooper());
    private int revision=-1,epoch;
    private boolean running;
    private WebView drive;
    private boolean carMode=true;
    private String garage="[]";
    // Pass numeric option indexes only. No account data, URLs or JavaScript from the host.
    static String garageOptions(JSONArray values){
        JSONArray options=new JSONArray();
        if(values!=null)for(int i=0;i<Math.min(values.length(),12);i++){
            int n=values.optInt(i,0);
            options.put(n>=0 && n<=20?n:0);
        }
        return options.toString();
    }
    private final int white=0xfffafaff,muted=0xffb7b6cb;
    // The existing 1.2 WebView also exposes --orbit. Only read an opaque RGB value.
    private static final String GEOMETRY="(function(){var r=window.p4InboxRect&&window.p4InboxRect();"+
        "if(!r)return null;var c=getComputedStyle(document.body).getPropertyValue('--orbit').trim();"+
        "var rgb=c.match(/^rgb[(]([0-9]+), *([0-9]+), *([0-9]+)[)]$/);"+
        "r.push(rgb?((+rgb[1]<<16)|(+rgb[2]<<8)|+rgb[3]):"+
        "(/^#[a-f0-9]{6}$/i.test(c)?parseInt(c.slice(1),16):0xb69afa));r.push(window.p4Drive!==false,window.p4Garage||[]);return r;})()";
    private int mix(int base,float amount){
        return Color.rgb(Math.round(Color.red(base)*(1-amount)+Color.red(accent)*amount),
            Math.round(Color.green(base)*(1-amount)+Color.green(accent)*amount),
            Math.round(Color.blue(base)*(1-amount)+Color.blue(accent)*amount));
    }
    private int alpha(int opacity){return (accent&0xffffff)|(opacity<<24);}
    private void tint(){
        backdrop.setColors(new int[]{mix(0xff08070c,.22f),mix(0xff0a0910,.10f),mix(0xff0c0b13,.03f)});
        backdrop.setStroke(dp(1),mix(0xff101118,.21f));
        logo.setColorFilter(accent);
        count.setTextColor(accent);badge.setColor(alpha(33));
        for(Runnable apply:tints)apply.run();
    }
    void palette(int rgb){
        int next=0xff000000|rgb;
        if(destination==next)return;
        destination=next;
        if(drive!=null)drive.evaluateJavascript("window.accent&&accent("+(next&0xffffff)+")",null);
        if(transition!=null)transition.cancel();
        if(card.getVisibility()!=View.VISIBLE||!ValueAnimator.areAnimatorsEnabled()){
            accent=next;tint();return;
        }
        transition=ValueAnimator.ofArgb(accent,next);
        transition.setDuration(450);
        transition.addUpdateListener(a->{accent=(int)a.getAnimatedValue();tint();});
        transition.start();
    }
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    private GradientDrawable shape(int color,int radius){
        GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(dp(radius));return bg;
    }
    private TextView text(String value,int sp,int color){
        TextView t=new TextView(activity);t.setText(value);t.setTextSize(sp);t.setTextColor(color);t.setGravity(Gravity.CENTER_VERTICAL);return t;
    }
    private ImageView symbol(String path,int size,boolean outline){
        int d=dp(size);
        Bitmap art=Bitmap.createBitmap(d,d,Bitmap.Config.ARGB_8888);
        Canvas canvas=new Canvas(art);canvas.scale(d/24f,d/24f);
        Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setColor(Color.WHITE);
        if(outline){
            paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(1.9f);
            paint.setStrokeCap(Paint.Cap.ROUND);paint.setStrokeJoin(Paint.Join.ROUND);
        }
        Path lines=new Path();
        if(path.equals("chat")){
            lines.setFillType(Path.FillType.EVEN_ODD);
            lines.moveTo(12,1);lines.cubicTo(5.6f,1,1,5.4f,1,11.4f);
            lines.quadTo(1,16.3f,4.6f,19);lines.lineTo(4.8f,22.2f);
            lines.quadTo(4.9f,23.2f,6,22.8f);lines.lineTo(9.2f,21.1f);
            lines.cubicTo(17,23,23,18,23,11.4f);lines.cubicTo(23,5.4f,18.4f,1,12,1);lines.close();
            lines.moveTo(5,15);lines.lineTo(10.3f,8);lines.lineTo(14.1f,11);
            lines.lineTo(19.2f,7.8f);lines.lineTo(13.9f,15);lines.lineTo(10,12);lines.close();
        }else{
            lines.moveTo(3,6);lines.lineTo(21,6);
            lines.moveTo(9,6);lines.lineTo(9,3);lines.lineTo(15,3);lines.lineTo(15,6);
            lines.moveTo(5,6);lines.lineTo(6,21);lines.lineTo(18,21);lines.lineTo(19,6);
            lines.moveTo(10,10);lines.lineTo(10,17);lines.moveTo(14,10);lines.lineTo(14,17);
        }
        canvas.drawPath(lines,paint);
        ImageView view=new ImageView(activity);view.setImageBitmap(art);view.setScaleType(ImageView.ScaleType.CENTER);
        if(outline){
            view.setColorFilter(muted);view.setBackground(new RippleDrawable(
                ColorStateList.valueOf(0x33ffffff),null,shape(white,20)));
        }
        return view;
    }
    Inbox(Activity host,WebView panel,FrameLayout root){
        activity=host;web=panel;MessengerListener.open(host);
        card=new LinearLayout(host);card.setOrientation(LinearLayout.VERTICAL);card.setVisibility(View.GONE);
        card.setClickable(true);card.setPadding(dp(9),dp(1),dp(7),dp(4));
        backdrop=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{white,white,white});
        backdrop.setCornerRadius(dp(17));card.setBackground(backdrop);
        LinearLayout top=new LinearLayout(host);top.setGravity(Gravity.CENTER_VERTICAL);
        logo=symbol("chat",19,false);top.addView(logo,dp(28),dp(38));
        TextView heading=text("Messenger",14,white);heading.setTypeface(Typeface.DEFAULT_BOLD);
        heading.setPadding(dp(5),0,dp(8),0);heading.setSingleLine();heading.setEllipsize(TextUtils.TruncateAt.END);
        LinearLayout title=new LinearLayout(host);title.setGravity(Gravity.CENTER_VERTICAL);
        title.addView(heading,new LinearLayout.LayoutParams(-2,dp(38),1));
        heading.setMaxWidth((int)Math.ceil(heading.getPaint().measureText("Messenger"))+dp(16));
        count=text("",11,white);count.setGravity(Gravity.CENTER);count.setTypeface(Typeface.DEFAULT_BOLD);
        badge=shape(0,12);count.setBackground(badge);title.addView(count,dp(38),dp(19));
        LinearLayout.LayoutParams titleSize=new LinearLayout.LayoutParams(0,dp(38),1);
        top.addView(title,titleSize);
        ImageView remove=symbol("clear",18,true);
        remove.setContentDescription("Usuń wszystkie podglądy");remove.setTooltipText("Usuń wszystkie podglądy");
        remove.setOnClickListener(v->{
            if(MessengerListener.total==0)return;
            MessengerListener.remove(null);
            draw();
        });
        top.addView(remove,dp(40),dp(40));
        card.addView(top);tint();
        scroll=new ScrollView(host);items=new LinearLayout(host);items.setOrientation(LinearLayout.VERTICAL);
        scroll.setFillViewport(true);scroll.addView(items);card.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(card,new FrameLayout.LayoutParams(1,1));
    }
    // Imported ChatGPT Pets sheets stay in private storage and never enter the WebView.
    private static final int PICK=613;
    private static final long WAIT=30000L;
    private Bitmap sheet;
    private long emptySince=-1;
    private boolean showingPet;
    static boolean ready(int count,long since,long now){
        return count==0&&since>=0&&now-since>=WAIT;
    }
    private java.io.File petFile(){return new java.io.File(activity.getFilesDir(),"companion.webp");}
    void pick(){
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("image/*");
        try{activity.startActivityForResult(intent,PICK);}
        catch(ActivityNotFoundException e){Toast.makeText(activity,"Brak systemowego wyboru pliku",Toast.LENGTH_LONG).show();}
    }
    void picked(int request,int result,Intent data){
        if(request!=PICK||result!=Activity.RESULT_OK||data==null||data.getData()==null)return;
        final android.net.Uri uri=data.getData();
        if(!"content".equals(uri.getScheme()))return;
        new Thread(()->{
            android.util.AtomicFile file=new android.util.AtomicFile(petFile());
            java.io.FileOutputStream out=null;
            try(java.io.InputStream input=activity.getContentResolver().openInputStream(uri)){
                java.io.ByteArrayOutputStream bytes=new java.io.ByteArrayOutputStream();
                byte[] buf=new byte[16384];int n;
                while((n=input.read(buf))!=-1){
                    if(bytes.size()+n>12*1024*1024)throw new java.io.IOException();
                    bytes.write(buf,0,n);
                }
                byte[] raw=bytes.toByteArray();
                BitmapFactory.Options opts=new BitmapFactory.Options();opts.inJustDecodeBounds=true;
                BitmapFactory.decodeByteArray(raw,0,raw.length,opts);
                if(opts.outWidth!=1536||(opts.outHeight!=1872&&opts.outHeight!=2288))throw new java.io.IOException();
                Bitmap image=BitmapFactory.decodeByteArray(raw,0,raw.length);
                if(image==null)throw new java.io.IOException();
                out=file.startWrite();out.write(raw);file.finishWrite(out);out=null;
                activity.runOnUiThread(()->{
                    sheet=image;revision=-1;
                    Toast.makeText(activity,"Zapisano zwierzaka na telefonie",Toast.LENGTH_SHORT).show();
                });
            }catch(Exception e){
                if(out!=null)file.failWrite(out);
                activity.runOnUiThread(()->Toast.makeText(activity,"Wybierz arkusz 1536 × 1872 lub 1536 × 2288",Toast.LENGTH_LONG).show());
            }
        },"pet-import").start();
    }
    private final class Companion extends View {
        final Paint paint=new Paint(Paint.FILTER_BITMAP_FLAG);
        final Rect src=new Rect(),dst=new Rect();
        final int[] rows={0,3,4,0,7,1,2,8,6,5};
        final int[] frames={6,8,8,4,5,8,6,6,6};
        final long start=SystemClock.uptimeMillis();
        int last;
        Companion(){super(activity);setContentDescription("Zwierzak");}
        @Override protected void onDraw(Canvas canvas){
            if(sheet==null)return;
            if(last!=accent){
                last=accent;
                float r=Color.red(accent)/255f,g=Color.green(accent)/255f,b=Color.blue(accent)/255f;
                paint.setColorFilter(new ColorMatrixColorFilter(new float[]{
                    .30f+.28f*r,.63f*r,.09f*r,0,0,
                    .28f*g,.30f+.63f*g,.09f*g,0,0,
                    .28f*b,.63f*b,.30f+.09f*b,0,0,
                    0,0,0,1,0}));
            }
            boolean motion=ValueAnimator.areAnimatorsEnabled();
            long elapsed=motion?SystemClock.uptimeMillis()-start:0;
            int row=rows[(int)((elapsed/2160)%rows.length)];
            int col=(int)(elapsed/135%frames[row]);
            int w=Math.min(getWidth(),getHeight()*192/208);
            int x=(getWidth()-w)/2;
            src.set(col*192,row*208,col*192+192,row*208+208);
            dst.set(x,0,x+w,w*208/192);
            canvas.drawBitmap(sheet,src,dst,paint);
            if(motion&&isShown())postInvalidateDelayed(100);
        }
    }
    private boolean allowed(){
        if(Build.VERSION.SDK_INT<27)return MessengerListener.connected;
        return activity.getSystemService(NotificationManager.class)
            .isNotificationListenerAccessGranted(new ComponentName(activity,MessengerListener.class));
    }
    private boolean enabled(){return !"off".equals(MessengerListener.mode(activity));}
    void sync(){
        web.evaluateJavascript("window.p4InboxState&&window.p4InboxState("+enabled()+","+allowed()+")",null);
    }
    void disable(){
        setMode("off");hide();sync();
    }
    void configure(){
        if(allowed()){
            setMode("pin");sync();return;
        }
        new AlertDialog.Builder(activity).setTitle("Messenger na telefonie")
            .setMessage("Android przyznaje dostęp do wszystkich powiadomień. Pulpit 4 filtruje tylko Messenger. Podglądy pozostają na telefonie do ręcznego usunięcia. Ukrycie kafelka zatrzymuje zapisywanie i zachowuje historię. Nie trafiają do PC.")
            .setPositiveButton("Ustaw dostęp",(d,i)->{setMode("pin");sync();permission();})
            .setNegativeButton("Anuluj",(d,i)->sync())
            .setOnCancelListener(d->sync()).show();
    }
    private void setMode(String value){
        activity.getSharedPreferences("inbox",0).edit().putString("mode",value).apply();
    }
    private void permission(){
        try{
            Intent i=new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            if(Build.VERSION.SDK_INT>=30){
                i=new Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS);
                i.putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME,new ComponentName(activity,MessengerListener.class).flattenToString());
            }
            activity.startActivity(i);
        }catch(ActivityNotFoundException e){
            Toast.makeText(activity,"Otwórz Ustawienia → Dostęp do powiadomień → Pulpit 4",Toast.LENGTH_LONG).show();
        }
    }
    void resume(){running=true;epoch++;sync();tick();}
    void pause(){running=false;epoch++;timer.removeCallbacksAndMessages(null);hide();}
    // Isolated local artwork. No JS bridge, message data or network requests.
    void startDrive(){
        card.getChildAt(0).setVisibility(View.GONE);
        scroll.setVisibility(View.GONE);
        card.setPadding(0,0,0,0);
        card.setClipToOutline(true);
        drive=new WebView(activity);
        drive.setBackgroundColor(0xff070812);
        drive.getSettings().setBlockNetworkLoads(true);
        drive.getSettings().setAllowFileAccess(false);
        drive.getSettings().setAllowContentAccess(false);
        drive.getSettings().setJavaScriptEnabled(true);
        drive.setWebViewClient(new android.webkit.WebViewClient(){
            @Override public void onPageFinished(WebView view,String url){
                if(view==drive)view.evaluateJavascript("window.configure&&configure("+garage+");window.accent&&accent("+(destination&0xffffff)+")",null);
            }
        });
        card.addView(drive,new LinearLayout.LayoutParams(-1,-1));
        drive.loadUrl("file:///android_asset/avensis.html?setup="+android.net.Uri.encode(garage)+"#"+(destination&0xffffff));
    }
    private void stopDrive(){
        if(drive==null)return;
        card.removeView(drive);
        drive.destroy();drive=null;
        card.setClipToOutline(false);
        card.setPadding(dp(9),dp(1),dp(7),dp(4));
        card.getChildAt(0).setVisibility(View.VISIBLE);
        scroll.setVisibility(View.VISIBLE);
    }
    private void hide(){
        stopDrive();
        card.setVisibility(View.GONE);items.removeAllViews();tints.clear();revision=-1;
        if(transition!=null){transition.end();transition=null;}
    }
    private void tick(){
        if(!running)return;
        if(!enabled()||!allowed()||
           activity.getSystemService(KeyguardManager.class).isDeviceLocked()){
            if(card.getVisibility()==View.VISIBLE)hide();
            timer.postDelayed(this::tick,550);return;
        }
        int stamp=epoch;
        web.evaluateJavascript(GEOMETRY,result->{
            if(!running||epoch!=stamp)return;
            if(!enabled()||!allowed()){hide();timer.postDelayed(this::tick,550);return;}
            try{
                JSONArray r=new JSONArray(result);
                int w=web.getWidth(),h=web.getHeight();
                int x=(int)Math.round(w*r.getDouble(0)),y=(int)Math.round(h*r.getDouble(1));
                int width=(int)Math.round(w*r.getDouble(2)),height=(int)Math.round(h*r.getDouble(3));
                if(x<0||y<0||width<dp(180)||height<dp(88)||x+width>w+1||y+height>h+1)hide();
                else{
                    FrameLayout.LayoutParams p=(FrameLayout.LayoutParams)card.getLayoutParams();
                    if(p.width!=width||p.height!=height||p.leftMargin!=x||p.topMargin!=y){
                        p.width=width;p.height=height;p.leftMargin=x;p.topMargin=y;card.setLayoutParams(p);
                    }
                    boolean useCar=r.optBoolean(5,true);
                    if(carMode!=useCar){carMode=useCar;revision=-1;}
                    String config=garageOptions(r.optJSONArray(6));
                    if(!config.equals(garage)){
                        garage=config;
                        if(drive!=null)drive.evaluateJavascript("window.configure&&configure("+garage+")",null);
                    }
                    palette(r.optInt(4,DEFAULT));
                    long now=SystemClock.elapsedRealtime();
                    if(MessengerListener.total!=0)emptySince=-1;
                    else if(emptySince<0)emptySince=now;
                    if(revision!=MessengerListener.revision||
                       (!showingPet&&drive==null&&ready(MessengerListener.total,emptySince,now)&&(carMode||petFile().exists())))draw();
                    card.setVisibility(View.VISIBLE);
                }
            }catch(Exception e){if(card.getVisibility()==View.VISIBLE)hide();}
            timer.postDelayed(this::tick,240);
        });
    }
    void draw(){
        stopDrive();
        tints.clear();items.removeAllViews();revision=MessengerListener.revision;
        int n=MessengerListener.total;
        count.setText(n>999?"999+":String.valueOf(n));count.setVisibility(n==0?View.GONE:View.VISIBLE);
        if(n!=0)emptySince=-1;
        if(n==0&&emptySince<0)emptySince=SystemClock.elapsedRealtime();
        showingPet=false;
        if(ready(n,emptySince,SystemClock.elapsedRealtime())){
            if(carMode){startDrive();return;}
            if(sheet==null)sheet=BitmapFactory.decodeFile(petFile().getPath());
            if(sheet!=null){
                Companion pet=new Companion();items.addView(pet,new LinearLayout.LayoutParams(-1,-1));
                tints.add(pet::invalidate);showingPet=true;
            }
        }
        if(n==0&&!showingPet){
            TextView empty=text("Czekam na wiadomości…",13,muted);
            empty.setGravity(Gravity.CENTER);empty.setPadding(0,dp(12),0,dp(12));items.addView(empty);
        }
        for(MessengerListener.Entry e:MessengerListener.entries){
            LinearLayout row=new LinearLayout(activity);
            boolean latest=items.getChildCount()==0&&MessengerListener.offset==0;
            row.setOnClickListener(v->{
                MessengerListener.remove(e.key);
                draw();
            });
            row.setPadding(dp(8),dp(7),dp(10),dp(7));row.setGravity(Gravity.CENTER_VERTICAL);
            if(latest){
                GradientDrawable wash=shape(0,12);row.setBackground(wash);
                tints.add(()->wash.setColor(alpha(24)));
            }
            View avatar;
            if(e.picture==null){
                TextView initial=text(e.sender.isEmpty()?"?":e.sender.substring(0,e.sender.offsetByCodePoints(0,1)),15,white);
                initial.setGravity(Gravity.CENTER);initial.setTypeface(Typeface.DEFAULT_BOLD);avatar=initial;
                tints.add(()->initial.setTextColor(mix(white,.72f)));
            }else{
                ImageView image=new ImageView(activity);image.setImageBitmap(e.picture);avatar=image;
            }
            GradientDrawable disc=shape(0,24);
            avatar.setBackground(disc);avatar.setClipToOutline(true);
            GradientDrawable rim=shape(0,24);
            avatar.setForeground(rim);
            tints.add(()->{
                disc.setColor(mix(0xff0a0910,latest ? .24f : .16f));
                rim.setStroke(dp(1),alpha(latest?180:66));
            });
            row.addView(avatar,dp(36),dp(36));
            LinearLayout copy=new LinearLayout(activity);copy.setOrientation(LinearLayout.VERTICAL);copy.setPadding(dp(10),0,0,0);
            TextView sender=text(e.sender,12,muted);sender.setSingleLine(true);sender.setEllipsize(TextUtils.TruncateAt.END);
            TextView message=text(e.body,15,white);message.setMaxLines(3);message.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout meta=new LinearLayout(activity);
            meta.addView(sender,new LinearLayout.LayoutParams(0,-2,1));
            String clock=android.text.format.DateFormat.getTimeFormat(activity).format(new java.util.Date(e.stamp));
            TextView time=text(clock,11,muted);
            time.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
            meta.addView(time);
            tints.add(()->{
                sender.setTextColor(latest?accent:mix(0xffcfced7,.36f));
                time.setTextColor(latest?accent:mix(0xff9595a1,.17f));
            });
            copy.addView(meta);copy.addView(message);
            row.addView(copy,new LinearLayout.LayoutParams(0,-2,1));items.addView(row);
        }
        if(n>MessengerListener.PAGE){
            LinearLayout pages=new LinearLayout(activity);
            for(int step:new int[]{-1,1}){
                int dest=MessengerListener.offset+step*MessengerListener.PAGE;
                Button button=new Button(activity);
                button.setText(step<0?"Nowsze":"Starsze");
                button.setEnabled(dest>=0&&dest<n);
                button.setOnClickListener(v->{MessengerListener.page(dest);draw();});
                pages.addView(button,new LinearLayout.LayoutParams(0,-2,1));
            }
            items.addView(pages);
        }
        tint();scroll.scrollTo(0,0);
        if(n>0&&ValueAnimator.areAnimatorsEnabled()){
            View first=items.getChildAt(0);first.setAlpha(.55f);first.setTranslationY(dp(4));
            first.animate().alpha(1).translationY(0).setDuration(220).start();
        }
    }
}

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

// Android renders the card over the metrics tile. No messages cross the WebView boundary.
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
    private final int white=0xfffafaff,muted=0xffb7b6cb;
    // The existing 1.2 WebView also exposes --orbit. Only read an opaque RGB value.
    private static final String GEOMETRY="(function(){var r=window.p4InboxRect&&window.p4InboxRect();"+
        "if(!r)return null;var c=getComputedStyle(document.body).getPropertyValue('--orbit').trim();"+
        "var rgb=c.match(/^rgb[(]([0-9]+), *([0-9]+), *([0-9]+)[)]$/);"+
        "r.push(rgb?((+rgb[1]<<16)|(+rgb[2]<<8)|+rgb[3]):"+
        "(/^#[a-f0-9]{6}$/i.test(c)?parseInt(c.slice(1),16):0xb69afa));return r;})()";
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
        }else if(path.equals("clear")){
            lines.moveTo(3,5);lines.lineTo(20,5);lines.moveTo(3,11);lines.lineTo(11,11);
            lines.moveTo(3,17);lines.lineTo(9,17);lines.moveTo(15,13);lines.lineTo(21,19);
            lines.moveTo(21,13);lines.lineTo(15,19);
        }else{
            lines.moveTo(6,6);lines.lineTo(18,18);lines.moveTo(18,6);lines.lineTo(6,18);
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
        activity=host;web=panel;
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
        badge=shape(0,12);count.setBackground(badge);title.addView(count,dp(25),dp(19));
        LinearLayout.LayoutParams titleSize=new LinearLayout.LayoutParams(0,dp(38),1);
        top.addView(title,titleSize);
        ImageView remove=symbol("clear",18,true);
        remove.setContentDescription("Wyczyść podglądy");remove.setTooltipText("Wyczyść podglądy");
        remove.setOnClickListener(v->{MessengerListener.clear();hide();});
        top.addView(remove,dp(40),dp(40));
        ImageView close=symbol("close",20,true);close.setContentDescription("Pokaż komputer");close.setTooltipText("Pokaż komputer");
        close.setOnClickListener(v->{setMode("auto");MessengerListener.until=0;hide();});
        top.addView(close,dp(40),dp(40));card.addView(top);tint();
        scroll=new ScrollView(host);items=new LinearLayout(host);items.setOrientation(LinearLayout.VERTICAL);
        scroll.addView(items);card.addView(scroll,new LinearLayout.LayoutParams(-1,0,1));
        root.addView(card,new FrameLayout.LayoutParams(1,1));
    }
    private boolean allowed(){
        if(Build.VERSION.SDK_INT<27)return MessengerListener.connected;
        return activity.getSystemService(NotificationManager.class)
            .isNotificationListenerAccessGranted(new ComponentName(activity,MessengerListener.class));
    }
    void configure(){
        AlertDialog.Builder b=new AlertDialog.Builder(activity).setTitle("Messenger na telefonie")
            .setMessage("Android przyznaje dostęp do wszystkich powiadomień. Pulpit 4 filtruje tylko Messenger. Do 12 podglądów pozostaje w pamięci telefonu przez 10 minut. Nie trafiają do PC.\n\nKafelek zastąpi „Komputer na żywo” w widoku Na co dzień.");
        b.setPositiveButton("Na 20 sekund",(d,i)->enable("auto"));
        b.setNeutralButton("Przypnij",(d,i)->enable("pin"));
        b.setNegativeButton("Wyłącz",(d,i)->{
            setMode("off");MessengerListener.clear();hide();
            if(allowed())permission();
        });
        b.show();
    }
    private void setMode(String value){
        activity.getSharedPreferences("inbox",0).edit().putString("mode",value).apply();
    }
    private void enable(String value){
        setMode(value);
        if(!allowed())permission();
        else{
            if(!MessengerListener.entries.isEmpty())MessengerListener.until=SystemClock.elapsedRealtime()+20000;
            Toast.makeText(activity,"Messenger · "+("pin".equals(value)?"przypięty":"20 sekund"),Toast.LENGTH_SHORT).show();
        }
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
    void resume(){running=true;epoch++;tick();}
    void pause(){running=false;epoch++;timer.removeCallbacksAndMessages(null);hide();}
    private void hide(){
        card.setVisibility(View.GONE);items.removeAllViews();tints.clear();revision=-1;
        if(transition!=null){transition.end();transition=null;}
    }
    private void tick(){
        if(!running)return;
        MessengerListener.prune();
        boolean pin="pin".equals(MessengerListener.mode(activity));
        if((!pin&&MessengerListener.until<=SystemClock.elapsedRealtime())||!allowed()||
           activity.getSystemService(KeyguardManager.class).isDeviceLocked()){
            if(card.getVisibility()==View.VISIBLE)hide();
            timer.postDelayed(this::tick,550);return;
        }
        int stamp=epoch;
        web.evaluateJavascript(GEOMETRY,result->{
            if(!running||epoch!=stamp)return;
            if(!pin&&MessengerListener.until<=SystemClock.elapsedRealtime()){
                hide();timer.postDelayed(this::tick,550);return;
            }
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
                    palette(r.optInt(4,DEFAULT));
                    if(revision!=MessengerListener.revision)draw();
                    card.setVisibility(View.VISIBLE);
                }
            }catch(Exception e){if(card.getVisibility()==View.VISIBLE)hide();}
            timer.postDelayed(this::tick,240);
        });
    }
    void draw(){
        tints.clear();items.removeAllViews();revision=MessengerListener.revision;
        int n=MessengerListener.entries.size();
        count.setText(String.valueOf(n));count.setVisibility(n==0?View.GONE:View.VISIBLE);
        if(n==0){
            TextView empty=text("Czekam na wiadomości…",13,muted);
            empty.setGravity(Gravity.CENTER);empty.setPadding(0,dp(12),0,dp(12));items.addView(empty);
        }
        for(MessengerListener.Entry e:MessengerListener.entries){
            LinearLayout row=new LinearLayout(activity);
            boolean latest=items.getChildCount()==0;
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
        tint();scroll.scrollTo(0,0);
        if(n>0&&ValueAnimator.areAnimatorsEnabled()){
            View first=items.getChildAt(0);first.setAlpha(.55f);first.setTranslationY(dp(4));
            first.animate().alpha(1).translationY(0).setDuration(220).start();
        }
    }
}

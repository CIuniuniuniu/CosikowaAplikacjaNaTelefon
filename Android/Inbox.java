package pl.pulpit4.panel;

import android.app.*;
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
    private final TextView heading;
    private final Handler timer=new Handler(Looper.getMainLooper());
    private int revision=-1,epoch;
    private boolean running;
    private final int white=0xfffafaff,muted=0xffb7b6cb;
    private int dp(int value){return Math.round(value*activity.getResources().getDisplayMetrics().density);}
    private GradientDrawable shape(int color,int radius){
        GradientDrawable bg=new GradientDrawable();bg.setColor(color);bg.setCornerRadius(dp(radius));return bg;
    }
    private TextView text(String value,int sp,int color){
        TextView t=new TextView(activity);t.setText(value);t.setTextSize(sp);t.setTextColor(color);t.setGravity(Gravity.CENTER_VERTICAL);return t;
    }
    Inbox(Activity host,WebView panel,FrameLayout root){
        activity=host;web=panel;
        card=new LinearLayout(host);card.setOrientation(LinearLayout.VERTICAL);card.setVisibility(View.GONE);
        card.setClickable(true);card.setPadding(dp(10),dp(2),dp(8),dp(4));
        GradientDrawable bg=shape(0xff141320,16);bg.setStroke(dp(1),0xff443958);card.setBackground(bg);
        LinearLayout top=new LinearLayout(host);top.setGravity(Gravity.CENTER_VERTICAL);
        TextView logo=text("↯",21,0xffcbadff);logo.setGravity(Gravity.CENTER);
        top.addView(logo,dp(26),dp(36));
        heading=text("Messenger",14,white);heading.setTypeface(Typeface.DEFAULT_BOLD);
        top.addView(heading,new LinearLayout.LayoutParams(0,dp(38),1));
        TextView remove=text("Wyczyść",12,muted);remove.setGravity(Gravity.CENTER);
        remove.setOnClickListener(v->{MessengerListener.clear();hide();});
        top.addView(remove,dp(68),dp(38));
        TextView close=text("×",24,white);close.setGravity(Gravity.CENTER);close.setContentDescription("Pokaż komputer");
        close.setOnClickListener(v->{setMode("auto");MessengerListener.until=0;hide();});
        top.addView(close,dp(38),dp(38));card.addView(top);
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
        card.setVisibility(View.GONE);items.removeAllViews();revision=-1;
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
        web.evaluateJavascript("window.p4InboxRect ? window.p4InboxRect() : null",result->{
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
                    if(revision!=MessengerListener.revision)draw();
                    card.setVisibility(View.VISIBLE);
                }
            }catch(Exception e){if(card.getVisibility()==View.VISIBLE)hide();}
            timer.postDelayed(this::tick,240);
        });
    }
    void draw(){
        items.removeAllViews();revision=MessengerListener.revision;
        int n=MessengerListener.entries.size();
        heading.setText(n==0?"Messenger":"Messenger  ·  "+n);
        if(n==0)items.addView(text("Czekam na wiadomości…",13,muted));
        for(MessengerListener.Entry e:MessengerListener.entries){
            LinearLayout row=new LinearLayout(activity);
            row.setPadding(dp(3),dp(5),dp(3),dp(6));row.setGravity(Gravity.CENTER_VERTICAL);
            View avatar;
            if(e.picture==null){
                TextView initial=text(e.sender.isEmpty()?"?":e.sender.substring(0,e.sender.offsetByCodePoints(0,1)),15,white);
                initial.setGravity(Gravity.CENTER);avatar=initial;
            }else{
                ImageView image=new ImageView(activity);image.setImageBitmap(e.picture);avatar=image;
            }
            avatar.setBackground(shape(0xff544274,24));avatar.setClipToOutline(true);
            row.addView(avatar,dp(36),dp(36));
            LinearLayout copy=new LinearLayout(activity);copy.setOrientation(LinearLayout.VERTICAL);copy.setPadding(dp(10),0,0,0);
            TextView sender=text(e.sender,12,muted);sender.setSingleLine(true);sender.setEllipsize(TextUtils.TruncateAt.END);
            TextView message=text(e.body,15,white);message.setMaxLines(3);message.setEllipsize(TextUtils.TruncateAt.END);
            LinearLayout meta=new LinearLayout(activity);
            meta.addView(sender,new LinearLayout.LayoutParams(0,-2,1));
            String clock=android.text.format.DateFormat.getTimeFormat(activity).format(new java.util.Date(e.stamp));
            meta.addView(text(clock,11,muted));
            copy.addView(meta);copy.addView(message);
            row.addView(copy,new LinearLayout.LayoutParams(0,-2,1));items.addView(row);
        }
        scroll.scrollTo(0,0);
    }
}

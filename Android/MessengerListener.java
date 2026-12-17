package pl.pulpit4.panel;

import android.app.*;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.service.notification.*;
import java.util.*;

public final class MessengerListener extends NotificationListenerService {
    static final String APP="com.facebook.orca";
    static final long EXPIRY=10*60*1000L;
    static final ArrayList<Entry> entries=new ArrayList<>();
    static int revision;
    static boolean connected;
    @Override public void onListenerConnected(){connected=true;}
    static long until;
    private static long clearedAt;
    private static final Handler expiry=new Handler(Looper.getMainLooper());
    static String mode(Context c){return c.getSharedPreferences("inbox",0).getString("mode","off");}
    static void clear(){entries.clear();until=0;revision++;clearedAt=System.currentTimeMillis();expiry.removeCallbacksAndMessages(null);}
    static void prune(){
        long now=SystemClock.elapsedRealtime();
        for(int i=entries.size()-1;i>=0;i--)if(now-entries.get(i).received>=EXPIRY){
            entries.remove(i);revision++;
        }
    }
    static final class Entry {
        final String sender,body,key;
        final Bitmap picture;
        final long received=SystemClock.elapsedRealtime();
        final long stamp;
        Entry(String k,String from,String text,Bitmap image,long at){stamp=at;
            key=k;sender=from;body=text;picture=image;
        }
    }
    @Override public void onListenerDisconnected(){connected=false;clear();expiry.removeCallbacksAndMessages(null);}
    @Override public void onDestroy(){connected=false;clear();expiry.removeCallbacksAndMessages(null);super.onDestroy();}
    @Override public void onNotificationPosted(StatusBarNotification sbn){
        receive(this,sbn);
    }
    static void receive(Context context,StatusBarNotification sbn){
        if(!APP.equals(sbn.getPackageName())||mode(context).equals("off"))return;
        if(context.getSystemService(KeyguardManager.class).isDeviceLocked())return;
        try{
            Notification n=sbn.getNotification();
            if((n.flags&Notification.FLAG_GROUP_SUMMARY)!=0||sbn.isOngoing()||
               Notification.CATEGORY_CALL.equals(n.category)||Notification.CATEGORY_SERVICE.equals(n.category))return;
            Notification.Style raw=null;
            if(n.extras.containsKey(Notification.EXTRA_MESSAGES)){
                try{raw=Notification.Builder.recoverBuilder(context,n).getStyle();}catch(RuntimeException ignored){}
            }
            Notification.MessagingStyle style=raw instanceof Notification.MessagingStyle?(Notification.MessagingStyle)raw:null;
            if(style!=null&&!style.getMessages().isEmpty()){
                List<Notification.MessagingStyle.Message> batch=style.getMessages();
                for(int i=Math.max(0,batch.size()-12);i<batch.size();i++){
                    Notification.MessagingStyle.Message msg=batch.get(i);
                    CharSequence from=msg.getSender();
                    if(from==null||msg.getTimestamp()<System.currentTimeMillis()-EXPIRY)continue;
                    Icon icon=null;
                    if(Build.VERSION.SDK_INT>=28&&msg.getSenderPerson()!=null)icon=msg.getSenderPerson().getIcon();
                    add(context,sbn.getKey(),msg.getTimestamp(),from,msg.getText(),icon==null?n.getLargeIcon():icon);
                }
            }else{
                Bundle b=n.extras;
                CharSequence text=b.getCharSequence(Notification.EXTRA_BIG_TEXT);
                if(text==null)text=b.getCharSequence(Notification.EXTRA_TEXT);
                add(context,sbn.getKey(),n.when>0?n.when:sbn.getPostTime(),b.getCharSequence(Notification.EXTRA_TITLE),text,n.getLargeIcon());
            }
        }catch(RuntimeException ignored){ /* Unsupported notification format. */ }
    }
    private static void add(Context context,String notification,long at,CharSequence from,CharSequence body,Icon icon){
        if(at<=clearedAt||at<System.currentTimeMillis()-EXPIRY)return;
        String sender=from==null?"Messenger":from.toString().trim();
        String text=body==null?"":body.toString().trim();
        if(text.isEmpty())return;
        sender=sender.substring(0,Math.min(90,sender.length()));
        text=text.substring(0,Math.min(800,text.length()));
        String key=notification+":"+at;
        prune();
        for(Entry item:entries)if(item.key.equals(key)&&item.body.equals(text)&&item.sender.equals(sender))return;
        Entry entry=new Entry(key,sender,text,avatar(context,icon),at);
        int position=0;
        while(position<entries.size()&&entries.get(position).stamp>at)position++;
        entries.add(position,entry);
        while(entries.size()>12)entries.remove(entries.size()-1);
        until=SystemClock.elapsedRealtime()+20000;revision++;
        expiry.postDelayed(MessengerListener::prune,EXPIRY+100);
    }
    private static Bitmap avatar(Context context,Icon icon){
        if(icon==null)return null;
        try{
            // Only use embedded images. Never fetch a profile from a URL.
            if(Build.VERSION.SDK_INT<28||(icon.getType()!=Icon.TYPE_BITMAP&&icon.getType()!=Icon.TYPE_ADAPTIVE_BITMAP))return null;
            Drawable d=icon.loadDrawable(context);
            if(d==null)return null;
            Bitmap image=Bitmap.createBitmap(96,96,Bitmap.Config.ARGB_8888);
            d.setBounds(0,0,96,96);d.draw(new Canvas(image));return image;
        }catch(RuntimeException e){return null;}
    }
}

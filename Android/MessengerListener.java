package pl.pulpit4.panel;

import android.app.*;
import android.content.Context;
import android.graphics.*;
import android.graphics.drawable.*;
import android.os.*;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import java.io.ByteArrayOutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.nio.charset.StandardCharsets;
import android.service.notification.*;
import java.util.*;

public final class MessengerListener extends NotificationListenerService {
    static final String APP="com.facebook.orca";
    // The listener and Activity share the main looper. Keep just one page of decoded icons.
    static final int PAGE=20;
    static final ArrayList<Entry> entries=new ArrayList<>();
    static int revision,total,offset;
    static boolean connected;
    private static SQLiteDatabase db;
    @Override public void onListenerConnected(){connected=true;}
    static String mode(Context c){return c.getSharedPreferences("inbox",0).getString("mode","off");}
    static void open(Context context){
        if(db!=null&&db.isOpen())return;
        db=context.openOrCreateDatabase("inbox.db",Context.MODE_PRIVATE,null);
        db.execSQL("CREATE TABLE IF NOT EXISTS inbox(id TEXT PRIMARY KEY,stamp INTEGER,sender TEXT,body TEXT,picture BLOB)");
        db.execSQL("CREATE INDEX IF NOT EXISTS recent ON inbox(stamp DESC) WHERE body IS NOT NULL");
        page(0);
    }
    static void page(int start){
        entries.clear();
        try(Cursor c=db.rawQuery("SELECT count(*) FROM inbox WHERE body IS NOT NULL",null)){
            c.moveToFirst();total=c.getInt(0);
        }
        offset=Math.max(0,Math.min(start,((total-1)/PAGE)*PAGE));
        try(Cursor c=db.rawQuery("SELECT id,stamp,sender,body,picture FROM inbox WHERE body IS NOT NULL "+
                "ORDER BY stamp DESC,rowid DESC LIMIT "+PAGE+" OFFSET "+offset,null)){
            while(c.moveToNext()){
                byte[] blob=c.getBlob(4);
                Bitmap image=blob==null?null:BitmapFactory.decodeByteArray(blob,0,blob.length);
                entries.add(new Entry(c.getString(0),c.getString(2),c.getString(3),image,c.getLong(1)));
            }
        }
        revision++;
    }
    static void remove(String key){
        // Keep only an opaque digest so an Android group update cannot restore deleted previews.
        ContentValues erased=new ContentValues();
        for(String field:new String[]{"stamp","sender","body","picture"})erased.putNull(field);
        db.update("inbox",erased,key==null?"body IS NOT NULL":"id=?",key==null?null:new String[]{key});
        page(key==null?0:offset);
    }
    static void reopen(){
        if(db!=null)db.close();
        db=null;entries.clear();
    }
    static final class Entry {
        final String sender,body,key;
        final Bitmap picture;
        final long stamp;
        Entry(String k,String from,String text,Bitmap image,long at){stamp=at;
            key=k;sender=from;body=text;picture=image;
        }
    }
    @Override public void onListenerDisconnected(){connected=false;}
    @Override public void onDestroy(){connected=false;super.onDestroy();}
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
                for(int i=0;i<batch.size();i++){
                    Notification.MessagingStyle.Message msg=batch.get(i);
                    CharSequence from=msg.getSender();
                    if(from==null)continue;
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
        open(context);
        String sender=from==null?"Messenger":from.toString().trim();
        String text=body==null?"":body.toString().trim();
        if(text.isEmpty())return;
        sender=sender.substring(0,Math.min(90,sender.length()));
        text=text.substring(0,Math.min(800,text.length()));
        String key;
        try{
            byte[] fingerprint=MessageDigest.getInstance("SHA-256").digest(
                (notification+"\n"+at+"\n"+sender+"\n"+text).getBytes(StandardCharsets.UTF_8));
            key=android.util.Base64.encodeToString(fingerprint,android.util.Base64.NO_WRAP);
        }catch(NoSuchAlgorithmException impossible){throw new AssertionError(impossible);}
        try(Cursor found=db.rawQuery("SELECT 1 FROM inbox WHERE id=?",new String[]{key})){
            if(found.moveToFirst())return;
        }
        ContentValues record=new ContentValues();
        record.put("id",key);record.put("stamp",at);record.put("sender",sender);record.put("body",text);
        Bitmap image=avatar(context,icon);
        if(image!=null){
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            if(image.compress(Bitmap.CompressFormat.PNG,100,bytes))record.put("picture",bytes.toByteArray());
        }
        db.insertOrThrow("inbox",null,record);
        page(0);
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

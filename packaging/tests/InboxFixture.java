package pl.pulpit4.panel;

import android.app.*;
import android.graphics.*;
import android.graphics.drawable.Icon;
import android.os.*;
import android.service.notification.StatusBarNotification;
import android.view.*;
import android.widget.*;

// Isolated, unsigned-by-production fixture. Never requests notification access.
public final class InboxFixture extends Activity {
    void post(String pkg,Notification n){
        MessengerListener.receive(this,new StatusBarNotification(pkg,pkg,1,null,10000,0,0,n,android.os.Process.myUserHandle(),System.currentTimeMillis()));
    }
    void check(boolean ok){if(!ok)throw new AssertionError("Inbox fixture failed");}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        setContentView(root);
        getSharedPreferences("inbox",0).edit().putString("mode","off").apply();
        Notification simple=new Notification.Builder(this,"test").setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle("Ola").setContentText("Będę za chwilę").build();
        post(MessengerListener.APP,simple);check(MessengerListener.entries.isEmpty());
        getSharedPreferences("inbox",0).edit().putString("mode","auto").apply();
        post("other.app",simple);check(MessengerListener.entries.isEmpty());
        Inbox probe=new Inbox(this,null,root);
        for(int i=0;i<3;i++){
            post(MessengerListener.APP,new Notification.Builder(this,"test")
                .setSmallIcon(android.R.drawable.ic_dialog_email).setContentTitle("Test")
                .setContentText("Podgląd "+i).build());
        }
        probe.draw();
        LinearLayout tile=(LinearLayout)root.getChildAt(0);
        LinearLayout header=(LinearLayout)tile.getChildAt(0);
        check(header.getChildCount()==3);
        LinearLayout list=(LinearLayout)((ScrollView)tile.getChildAt(1)).getChildAt(0);
        String deleted=MessengerListener.entries.get(1).key;
        check(list.getChildAt(1).performClick());
        check(list.getChildCount()==2&&MessengerListener.total==2);
        for(MessengerListener.Entry e:MessengerListener.entries)check(!deleted.equals(e.key));
        check(header.getChildAt(2).performClick());
        check(MessengerListener.total==0&&MessengerListener.mode(this).equals("auto"));
        root.removeView(tile);
        post(MessengerListener.APP,simple);post(MessengerListener.APP,simple);
        check(MessengerListener.entries.size()==1);
        Bitmap face=Bitmap.createBitmap(64,64,Bitmap.Config.ARGB_8888);
        face.eraseColor(Color.rgb(38,142,163));
        Person sender=new Person.Builder().setName("Kuba").setIcon(Icon.createWithBitmap(face)).build();
        Notification.MessagingStyle chat=new Notification.MessagingStyle(new Person.Builder().setName("Ja").build())
            .addMessage("Gramy dzisiaj?",System.currentTimeMillis()+1,sender);
        Notification n=new Notification.Builder(this,"test").setSmallIcon(android.R.drawable.ic_dialog_email).setStyle(chat).build();
        post(MessengerListener.APP,n);
        check(MessengerListener.entries.size()==2);
        check(MessengerListener.entries.get(0).picture!=null);
        check(MessengerListener.entries.get(0).sender.equals("Kuba"));
        MessengerListener.reopen();
        MessengerListener.open(this);
        check(MessengerListener.total==2&&MessengerListener.entries.get(0).picture!=null);
        check(!Inbox.ready(0,100,30099)&&Inbox.ready(0,100,30100)&&!Inbox.ready(1,100,30100));
        for(int i=0;i<24;i++){
            Notification old=new Notification.Builder(this,"test").setSmallIcon(android.R.drawable.ic_dialog_email)
                .setWhen(10000+i).setContentTitle("Historia").setContentText("Test "+i).build();
            post(MessengerListener.APP,old);
        }
        check(MessengerListener.total==26&&MessengerListener.entries.size()==20);
        MessengerListener.page(20);
        check(MessengerListener.entries.size()==6);
        for(int i=0;i<24;i++){
            MessengerListener.remove(MessengerListener.entries.get(MessengerListener.entries.size()-1).key);
        }
        MessengerListener.reopen();MessengerListener.open(this);
        check(MessengerListener.total==2);
        Inbox inbox=new Inbox(this,null,root);
        inbox.draw();
        View card=root.getChildAt(0);
        float scale=getResources().getDisplayMetrics().density;
        card.measure(View.MeasureSpec.makeMeasureSpec((int)(scale*352),View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec((int)(scale*108),View.MeasureSpec.EXACTLY));
        card.layout(0,0,card.getMeasuredWidth(),card.getMeasuredHeight());
        ScrollView scroll=(ScrollView)((LinearLayout)card).getChildAt(1);
        scroll.scrollTo(0,12);
        check(scroll.getScrollY()==12);
        TextView name=(TextView)((LinearLayout)((LinearLayout)((LinearLayout)((LinearLayout)scroll.getChildAt(0))
            .getChildAt(0)).getChildAt(1)).getChildAt(0)).getChildAt(0);
        inbox.palette(0x2fbbf5);
        check(name.getCurrentTextColor()==0xff2fbbf5 && scroll.getScrollY()==12);
        inbox.palette(0xaa8df8);
        check(name.getCurrentTextColor()==0xffaa8df8 && scroll.getScrollY()==12);
        scroll.scrollTo(0,0);
        card.setLayoutParams(new FrameLayout.LayoutParams(-1,-1));
        card.setVisibility(View.VISIBLE);
    }
}

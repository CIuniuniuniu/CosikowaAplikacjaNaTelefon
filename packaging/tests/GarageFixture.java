package pl.pulpit4.panel;

import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.WebView;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

// Exercise the actual offline WebView, including file:///android_asset and its CSP.
public final class GarageFixture extends Activity {
    private WebView drive;
    private int attempts;

    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        FrameLayout root=new FrameLayout(this);
        setContentView(root);
        Inbox inbox=new Inbox(this,null,root);
        inbox.startDrive();
        LinearLayout card=(LinearLayout)root.getChildAt(0);
        card.setLayoutParams(new FrameLayout.LayoutParams(-1,-1));
        card.setVisibility(View.VISIBLE);
        drive=(WebView)card.getChildAt(card.getChildCount()-1);
        drive.postDelayed(this::probe,500);
    }

    private void probe(){
        drive.evaluateJavascript(
            "(function(){" +
            " if(!window.sceneReady||!window.configure)return false;" +
            " play(false);var c=document.querySelector('canvas');" +
            " if(c.width<100||c.height<80)return false;" +
            " for(var i=0;i<7;i++){" +
            "  configure([i,i,i%5,i%6]);draw(2);" +
            "  if(+c.dataset.position!==i||+c.dataset.route!==i)return false;" +
            " }return true;})()", result->{
                if("true".equals(result)){
                    TextView text=new TextView(this);
                    text.setText("GARAGE_PASS");
                    setContentView(text);
                    drive.destroy();
                }else if(++attempts<40)drive.postDelayed(this::probe,500);
            });
    }
}

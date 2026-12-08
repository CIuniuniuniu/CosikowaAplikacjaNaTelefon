package pl.pulpit4.panel;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
public final class Panel extends Activity {
    private WebView panel;
    private void immersive(){
        getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)immersive();}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);immersive();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        panel=new WebView(this);panel.setBackgroundColor(0xff000000);
        panel.getSettings().setJavaScriptEnabled(true);
        panel.getSettings().setDomStorageEnabled(true);
        panel.getSettings().setAllowFileAccess(false);
        panel.getSettings().setAllowContentAccess(false);
        panel.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){return true;}
        });
        panel.setWebChromeClient(new WebChromeClient());
        setContentView(panel);connect(getIntent());
    }
    @Override public void onNewIntent(Intent intent){super.onNewIntent(intent);connect(intent);}
    private void connect(Intent intent){
        String key=intent.getStringExtra("session");
        if(key!=null && key.matches("[0-9A-Fa-f]{64}")){
            getPreferences(0).edit().putString("session",key).apply();
        }else key=getPreferences(0).getString("session","");
        if(key.isEmpty()){android.widget.TextView hint=new android.widget.TextView(this);hint.setText("Podłącz telefon przez USB i uruchom START-USB.cmd na PC.");hint.setGravity(17);setContentView(hint);return;}
        setContentView(panel);panel.loadUrl("http://127.0.0.1:43871/#"+key);
    }
}

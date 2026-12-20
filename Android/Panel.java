package pl.pulpit4.panel;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.*;
public final class Panel extends Activity {
    private WebView panel;
    private Inbox inbox;
    @Override protected void onResume(){super.onResume();inbox.resume();}
    @Override protected void onPause(){inbox.pause();super.onPause();}
    private android.widget.TextView status;
    private final android.os.Handler timer=new android.os.Handler();
    private String session;
    private void loadPanel(){
        panel.loadUrl("http://127.0.0.1:43871/?open="+android.os.SystemClock.elapsedRealtime()+"#"+session);
        timer.postDelayed(()->{status.setText("Oczekiwanie na komputer · ponawianie połączenia USB");loadPanel();},7000);
    }
    @Override protected void onDestroy(){timer.removeCallbacksAndMessages(null);panel.stopLoading();super.onDestroy();}
    private void immersive(){
        getWindow().getDecorView().setSystemUiVisibility(5894);
    }
    @Override public void onWindowFocusChanged(boolean focus){super.onWindowFocusChanged(focus);if(focus)immersive();}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);immersive();
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        panel=new WebView(this);panel.setBackgroundColor(0xff000000);
        panel.getSettings().setUserAgentString(panel.getSettings().getUserAgentString()+" Pulpit4Native/3 InboxTile/1 Companion/1 Drive/1 Garage/1");
        panel.getSettings().setJavaScriptEnabled(true);
        panel.getSettings().setDomStorageEnabled(true);
        panel.getSettings().setAllowFileAccess(false);
        panel.getSettings().setAllowContentAccess(false);
        panel.setWebViewClient(new WebViewClient(){
            @Override public void onPageFinished(WebView w,String url){
                inbox.sync();
                w.evaluateJavascript("document.documentElement.dataset.panelReady === 'yes'",value->{
                    if("true".equals(value)){timer.removeCallbacksAndMessages(null);status.setVisibility(View.GONE);}
                });
            }
            @Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){
                if(!r.isForMainFrame()){
                    android.net.Uri url=r.getUrl();
                    return !("http".equals(url.getScheme()) && "127.0.0.1:43871".equals(url.getEncodedAuthority())
                            && "/garage/avensis.html".equals(url.getEncodedPath()));
                }
                if(r.hasGesture()){
                    String action=r.getUrl().toString();
                    if("pulpit4://companion".equals(action))inbox.pick();
                    if("pulpit4://messenger".equals(action))inbox.configure();
                    if("pulpit4://messenger-off".equals(action))inbox.disable();
                }
                return true;
            }
        });
        panel.setWebChromeClient(new WebChromeClient());
        android.widget.FrameLayout root=new android.widget.FrameLayout(this);root.addView(panel);
        status=new android.widget.TextView(this);status.setGravity(17);status.setTextSize(20);
        status.setTextColor(0xffc7ead8);status.setBackgroundColor(0xff121b20);
        root.addView(status,new android.widget.FrameLayout.LayoutParams(-1,-1));
        inbox=new Inbox(this,panel,root);
        setContentView(root);connect(getIntent());
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        inbox.picked(request,result,data);
    }
    @Override public void onNewIntent(Intent intent){super.onNewIntent(intent);connect(intent);}
    private void connect(Intent intent){
        String key=intent.getStringExtra("session");
        if(key!=null && key.matches("[0-9A-Fa-f]{64}")){
            getPreferences(0).edit().putString("session",key).apply();
        }else key=getPreferences(0).getString("session","");
        timer.removeCallbacksAndMessages(null);status.setVisibility(View.VISIBLE);
        if(key.isEmpty()){status.setText("Oczekiwanie na panel USB z komputera");return;}
        session=key;status.setText("Łączenie z komputerem przez USB…");loadPanel();
    }
}

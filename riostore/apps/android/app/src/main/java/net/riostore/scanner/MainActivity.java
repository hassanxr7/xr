package net.riostore.scanner;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Rio Scanner: opens the scanner page of riostore.net full screen with the camera allowed.
 * The scanning itself (reading QR labels and barcodes, sending them to the till) happens in that page,
 * so improvements reach every phone without installing a new app.
 */
public class MainActivity extends Activity {
    private static final String HOST = "riostore.net";
    private static final String START = "https://riostore.net/scan";
    private static final int CAMERA_REQUEST = 7;

    private WebView web;
    private PermissionRequest pending;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.rgb(5, 5, 6));

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(5, 5, 6));
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " RioScanner/1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);

        // The scanner page asks the phone to vibrate on every scan (browsers block vibration until the first tap).
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void vibrate(String pattern) {
                try {
                    String[] parts = pattern.split(",");
                    long[] p = new long[Math.min(parts.length, 8)];
                    for (int i = 0; i < p.length; i++) p[i] = Math.max(0, Math.min(1000, Long.parseLong(parts[i].trim())));
                    Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                    if (v == null) return;
                    if (Build.VERSION.SDK_INT >= 26) v.vibrate(VibrationEffect.createWaveform(p, -1));
                    else v.vibrate(p, -1);
                } catch (Exception ignored) { }
            }
        }, "RioApp");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                if (HOST.equals(u.getHost()) || ("www." + HOST).equals(u.getHost())) return false;
                // Anything outside the store opens in the phone's browser.
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    view.loadDataWithBaseURL(null, OFFLINE, "text/html", "utf-8", null);
                }
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // Only the store's own pages may use the camera.
                Uri origin = request.getOrigin();
                if (origin == null || !HOST.equals(origin.getHost())) {
                    request.deny();
                    return;
                }
                if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    request.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
                } else {
                    pending = request;
                    requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
                }
            }
        });

        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA_REQUEST);
        }
        web.loadUrl(saved == null ? START : START);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        if (code != CAMERA_REQUEST) return;
        boolean ok = results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED;
        if (pending != null) {
            if (ok) pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
            else pending.deny();
            pending = null;
        } else if (ok) {
            web.reload();
        }
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private static final String OFFLINE =
        "<html><body style='margin:0;background:#050506;color:#f4f1ec;font-family:sans-serif;display:flex;"
        + "align-items:center;justify-content:center;height:100vh;text-align:center'><div>"
        + "<p style='font-size:28px;font-weight:800;margin:0'>rio<span style='color:#f0a43a'>.</span></p>"
        + "<p style='opacity:.8'>Internet ma jiro. Hubi xiriirka.<br>No internet connection.</p>"
        + "<p><a href='" + START + "' style='display:inline-block;padding:14px 22px;border-radius:14px;background:#f0a43a;"
        + "color:#1a1206;text-decoration:none;font-weight:700'>Mar kale isku day · Try again</a></p></div></body></html>";
}

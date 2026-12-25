package ai.pal.coolink;

import android.annotation.SuppressLint;
import android.content.ComponentCallbacks;
import android.content.Context;
import android.content.Intent;
import android.content.MutableContextWrapper;
import android.content.pm.ApplicationInfo;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.SystemClock;
import android.provider.Settings;
import android.util.Log;
import android.view.ViewGroup;
import android.webkit.ConsoleMessage;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * The page Coo lives in, and the one WebView that shows it. It belongs to the process and not to the screen: leaving the
 * app keeps Coo connected for as long as StayService holds the process, and coming back finds the same page.
 */
final class Body {
  static final String ORIGIN = "http://coolink.localhost", TAG = "CooLink";
  @SuppressLint("StaticFieldLeak") private static Body one;

  static Body get(Context c) { if (one == null) one = new Body(c.getApplicationContext()); return one; }
  /** The page, when there is one already. */
  static Body here() { return one; }

  final Context app;
  /** Made anew when the system has taken the page's own process away. */
  WebView web;
  final Host host;
  final Floating floating;
  /** The page is in its night colours, so the system's icons over it are light. */
  boolean dark;
  private final MutableContextWrapper around;
  private MainActivity shown;
  private long lostAt;
  /** How many pixels the page is kept from its full width, for `fit`; how often that looks, and what rounding makes of a width. */
  private int shy;
  private static final int TRIES = 5, OFF_PX = 8;

  private Body(Context app) {
    this.app = app;
    around = new MutableContextWrapper(app);
    if ((app.getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    host = new Host(this);
    floating = new Floating(this);
    new Route(app);
    app.registerComponentCallbacks(new ComponentCallbacks() {
      @Override public void onConfigurationChanged(Configuration c) { host.wrote(c.fontScale); floating.tellEdges(); fit(TRIES); }
      @Override public void onLowMemory() { }
    });
    web = page();
    web.loadUrl(ORIGIN + "/");
  }

  @SuppressLint("SetJavaScriptEnabled") private WebView page() {
    WebView web = new WebView(around) {
      @Override protected void onMeasure(int w, int h) { super.onMeasure(shy == 0 ? w : MeasureSpec.makeMeasureSpec(MeasureSpec.getSize(w) - shy, MeasureSpec.getMode(w)), h); }
    };
    Pages pages = new Pages(app, host);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100); // the page is told the phone's text size, and lays itself out for it (Host)
    web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    web.setBackgroundColor(Color.TRANSPARENT); // over another app there is only Coo
    web.setWebChromeClient(new WebChromeClient() {
      // the camera, for the page itself to read a pairing code; speech is recognized by the phone (Ears), and a figure gets neither
      @Override public void onPermissionRequest(PermissionRequest r) {
        String[] want = r.getResources();
        if (shown == null || !r.getOrigin().toString().equals(ORIGIN + "/") || want.length != 1 || !want[0].equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { r.deny(); return; }
        shown.askFor("android.permission.CAMERA", (ok) -> { if (ok) r.grant(want); else r.deny(); });
      }
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> take, FileChooserParams p) { return shown != null && shown.pickFiles(take, p); }
      @Override public boolean onConsoleMessage(ConsoleMessage m) { Log.println(m.messageLevel() == ConsoleMessage.MessageLevel.ERROR ? Log.ERROR : Log.INFO, TAG, m.message() + " (" + m.sourceId() + ":" + m.lineNumber() + ")"); return true; }
    });
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return pages.answer(r); }
      // links Coo sends open in the browser
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { if (r.getUrl().toString().startsWith(ORIGIN + "/")) return false; if (r.isForMainFrame()) openOutside(r.getUrl()); return true; }
      @Override public void onPageFinished(WebView v, String url) { if (shown != null) shown.tellInsets(); else floating.tellEdges(); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail how) { return again(v, how); }
    });
    return web;
  }
  /**
   * The page runs in a process of its own, which the system ends when memory is short, or which crashes; unanswered, the app
   * is ended with it. A new page takes its place, and connects by itself. False when that one is lost at once too.
   */
  private boolean again(WebView old, RenderProcessGoneDetail how) {
    if (old != web) return true;
    long now = SystemClock.elapsedRealtime();
    Log.w(TAG, how.didCrash() ? "the page crashed" : "the system took the page away");
    if (how.didCrash() && lostAt != 0 && now - lostAt < 10_000) return false;
    lostAt = now;
    host.gone();
    ViewGroup place = (ViewGroup) old.getParent();
    if (place != null) place.removeView(old);
    old.destroy();
    web = page();
    if (place != null) place.addView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
    floating.again();
    web.loadUrl(ORIGIN + "/");
    return true;
  }

  /**
   * With another density and as many pixels as before, as when an unfolded phone is closed or the person changes the display size,
   * a WebView may go on laying the page out for the old width. It measures anew only once its own size changes, so it is made a
   * pixel narrower for a moment.
   */
  private void fit(int tries) {
    WebView asked = web;
    if (tries > 0) web.postDelayed(() -> asked.evaluateJavascript("innerWidth * devicePixelRatio", (v) -> {
      float is;
      try { is = Float.parseFloat(v); } catch (NumberFormatException e) { return; } // no page yet
      if (asked != web || web.getWidth() == 0) return;
      if (Math.abs(is - web.getWidth()) > OFF_PX) {
        shy = 1; web.requestLayout();
        web.postDelayed(() -> { shy = 0; web.requestLayout(); }, 100);
      }
      // looked at again even when it fits: the change may still be on its way through the page
      fit(tries - 1);
    }), 300);
  }

  MainActivity shown() { return shown; }
  void showIn(MainActivity a, ViewGroup place) {
    floating.hide();
    if (web.getParent() == place) return;
    takePage();
    shown = a;
    around.setBaseContext(a);
    place.addView(web, new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
  }
  /** Out of the activity it is in, if any. */
  void takePage() {
    if (shown == null) return;
    if (web.getParent() instanceof ViewGroup) ((ViewGroup) web.getParent()).removeView(web);
    around.setBaseContext(app);
    shown = null;
  }
  void leave(MainActivity a) { if (a == shown) takePage(); }
  void openApp() { app.startActivity(new Intent(app, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
  /** The app's own page in the system's settings, where what was refused can still be allowed. */
  void openSettings() { app.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + app.getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
  void openOutside(Uri url) {
    if (!"http".equals(url.getScheme()) && !"https".equals(url.getScheme())) return;
    try { app.startActivity(new Intent(Intent.ACTION_VIEW, url).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (RuntimeException e) { Log.w(TAG, "no browser", e); }
  }
}

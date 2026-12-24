package ai.pal.coolink;

import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.RoundedCorner;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.widget.FrameLayout;

/** The screen: the page from edge to edge, the system's bars and keyboard told to it, and the system's questions asked for it. */
public final class MainActivity extends Activity {
  interface Allowed { void is(boolean ok); }
  private static final int LIGHT_BARS = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;

  private Body body;
  private FrameLayout all;
  private String insets = "";
  private ValueCallback<Uri[]> picking;
  private Allowed asking;

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    getWindow().setDecorFitsSystemWindows(false);
    // round the camera cut-out too, wherever it is; before Android 15 the system would leave a black band there when turned
    WindowManager.LayoutParams at = getWindow().getAttributes();
    at.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
    getWindow().setAttributes(at);
    getWindow().setStatusBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarColor(Color.TRANSPARENT);
    getWindow().setNavigationBarContrastEnforced(false);
    all = new FrameLayout(this);
    setContentView(all);
    body = Body.get(this);
    all.setOnApplyWindowInsetsListener((v, in) -> {
      Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()), keys = in.getInsets(WindowInsets.Type.ime());
      float d = getResources().getDisplayMetrics().density;
      // the page gets shorter by the keyboard, which then covers the gesture bar
      all.setPadding(0, 0, 0, keys.bottom);
      String corners = corners(in, d);
      body.atRest = tell(bars, bars.bottom, corners, d);
      insets = tell(bars, keys.bottom > 0 ? 0 : bars.bottom, corners, d);
      tellInsets();
      return WindowInsets.CONSUMED;
    });
  }
  /** All four sides: lying down, the camera cut-out and the three-button bar are at the left or right. */
  private static String tell(Insets bars, int bottom, String corners, float d) {
    return "(s=>{if(!s)return;s.setProperty('--safe-top','" + bars.top / d + "px');s.setProperty('--safe-right','" + bars.right / d + "px');s.setProperty('--safe-bottom','" + bottom / d + "px');s.setProperty('--safe-left','" + bars.left / d + "px');" + corners + "})(document.documentElement?.style);dispatchEvent(new Event('resize'))";
  }
  /**
   * How round the screen's corners are, where they are the window's too. With none reported at all the page keeps its own guess
   * (style.css): before Android 12 there is no asking, and not reporting a corner is not the same as having a square one.
   */
  private static String corners(WindowInsets in, float d) {
    String[] names = {"top-left", "top-right", "bottom-right", "bottom-left"};
    int[] round = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? Corners.of(in) : null;
    StringBuilder js = new StringBuilder();
    for (int i = 0; i < 4; i++) js.append(round == null ? "s.removeProperty('--corner-" + names[i] + "');" : "s.setProperty('--corner-" + names[i] + "','" + round[i] / d + "px');");
    return js.toString();
  }
  /** Apart from the rest, for Android 11 does not know the class it uses. */
  @TargetApi(Build.VERSION_CODES.S) private static final class Corners {
    /** In pixels, clockwise from the top left; null where none is reported. */
    static int[] of(WindowInsets in) {
      int[] round = new int[4];
      boolean any = false;
      for (int i = 0; i < 4; i++) {
        RoundedCorner c = in.getRoundedCorner(i); // POSITION_TOP_LEFT is 0, and on clockwise
        if (c != null) { round[i] = c.getRadius(); any = true; }
      }
      return any ? round : null;
    }
  }
  void tellInsets() { body.web.evaluateJavascript(insets, null); }
  @Override protected void onStart() { super.onStart(); body.showIn(this, all); colourBars(); body.host.notices.clear(); }
  // a file being chosen is still this app's business
  @Override protected void onStop() { super.onStop(); if (picking == null) body.floating.show(); }
  @Override protected void onDestroy() { super.onDestroy(); body.leave(this); }

  /** Back puts away the page's topmost thing; with nothing to put away it leaves, and Coo stays connected if it may. */
  @SuppressWarnings("deprecation") @Override public void onBackPressed() { body.web.evaluateJavascript("window.coolink?.back?.() ?? false", (did) -> { if (!"true".equals(did)) moveTaskToBack(true); }); }

  void colourBars() { getWindow().getInsetsController().setSystemBarsAppearance(body.dark ? 0 : LIGHT_BARS, LIGHT_BARS); }

  /* ---------- the system's own questions ---------- */
  void askFor(String permission, Allowed then) {
    if (checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED) { then.is(true); return; }
    asking = then;
    requestPermissions(new String[]{permission}, 1);
  }
  @Override public void onRequestPermissionsResult(int code, String[] what, int[] given) { Allowed a = asking; asking = null; if (a != null) a.is(given.length > 0 && given[0] == PackageManager.PERMISSION_GRANTED); }

  /** The system asks for this one on a page of its own settings. */
  void askToFloat(Allowed then) {
    if (body.floating.allowed()) { then.is(true); return; }
    asking = then;
    startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName())), 2);
  }

  boolean pickFiles(ValueCallback<Uri[]> take, WebChromeClient.FileChooserParams p) {
    if (picking != null) picking.onReceiveValue(null);
    picking = take;
    Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE);
    // file managers know a zip by many names; what is no pack is told apart once it is read
    String[] types = p.getAcceptTypes();
    i.setType(types.length > 0 && types[0].startsWith("image") ? "image/*" : "*/*");
    try { startActivityForResult(i, 1); return true; } catch (RuntimeException e) { picking = null; return false; }
  }
  @Override protected void onActivityResult(int code, int result, Intent data) {
    if (code == 2) { Allowed a = asking; asking = null; if (a != null) a.is(body.floating.allowed()); return; }
    ValueCallback<Uri[]> take = picking;
    picking = null;
    if (take == null) return;
    Uri[] got = null;
    if (result == RESULT_OK && data != null) {
      if (data.getClipData() != null) { got = new Uri[data.getClipData().getItemCount()]; for (int i = 0; i < got.length; i++) got[i] = data.getClipData().getItemAt(i).getUri(); }
      else if (data.getData() != null) got = new Uri[]{data.getData()};
    }
    take.onReceiveValue(got);
  }
}

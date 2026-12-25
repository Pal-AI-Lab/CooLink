package ai.pal.coolink;

import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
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
      int keys = in.getInsets(WindowInsets.Type.ime()).bottom;
      // the page gets shorter by the keyboard, which then covers the gesture bar
      all.setPadding(0, 0, 0, keys);
      insets = Edges.tell(in, keys > 0, getResources().getDisplayMetrics().density);
      tellInsets();
      return WindowInsets.CONSUMED;
    });
  }
  void tellInsets() { body.web.evaluateJavascript(insets, null); }
  @Override protected void onStart() { super.onStart(); body.showIn(this, all); colourBars(); body.host.notices.clear(); }
  // from the system's settings, or from under one of its questions
  @Override protected void onResume() { super.onResume(); body.host.allowed(); }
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

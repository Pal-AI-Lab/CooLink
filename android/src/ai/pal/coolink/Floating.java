package ai.pal.coolink;

import android.annotation.SuppressLint;
import android.app.ActivityManager;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.res.Configuration;
import android.graphics.PixelFormat;
import android.graphics.Rect;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import java.lang.reflect.Field;

/**
 * Coo over other apps: the same page, in a window of its own once the person has left the app.
 *
 * Whatever a window covers is lost to the app under it for touches, see-through or not. So the page is laid out for the
 * whole screen as ever, and the window is only as large as what there is to see of it (`frame`, told by the page): it
 * lies over the page like a frame over a picture, and moves with Coo.
 */
final class Floating {
  private final Body body;
  private final WindowManager windows;
  private final Pane pane;
  private final WindowManager.LayoutParams at;
  private boolean wanted, on;

  Floating(Body body) {
    this.body = body;
    windows = body.app.getSystemService(WindowManager.class);
    pane = new Pane(body.app);
    // never the keyboard's window: the app under Coo keeps it
    at = new WindowManager.LayoutParams(1, 1, WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
      WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS | WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED, PixelFormat.TRANSLUCENT);
    at.gravity = Gravity.TOP | Gravity.LEFT;
    at.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
    at.setFitInsetsTypes(0);
    at.setTitle("Coo");
    still(at);
    IntentFilter screen = new IntentFilter(Intent.ACTION_SCREEN_OFF);
    screen.addAction(Intent.ACTION_SCREEN_ON);
    screen.addAction(Intent.ACTION_USER_PRESENT);
    body.app.registerReceiver(new BroadcastReceiver() { @Override public void onReceive(Context c, Intent i) { seen(); } }, screen);
  }

  /** The system glides a window to its new place, while what is in it is drawn for where it will be; Coo would be off by the difference. */
  private static void still(WindowManager.LayoutParams at) {
    if (Build.VERSION.SDK_INT >= 34) { at.setCanPlayMoveAnimation(false); return; }
    try { Field f = WindowManager.LayoutParams.class.getField("privateFlags"); f.setInt(at, f.getInt(at) | 0x40 /* PRIVATE_FLAG_NO_MOVE_ANIMATION */); } catch (ReflectiveOperationException e) { Log.i(Body.TAG, "windows glide here"); }
  }

  boolean allowed() { return Settings.canDrawOverlays(body.app); }
  /** Phones with little memory have no such window, and no page in their settings to allow it on. */
  boolean can() { return allowed() || !body.app.getSystemService(ActivityManager.class).isLowRamDevice(); }
  boolean on() { return on; }
  void want(boolean yes) { wanted = yes; if (!yes) hide(); }

  /** The person left the app. */
  void show() {
    if (on || !wanted || !allowed() || !body.app.getSystemService(PowerManager.class).isInteractive()) return;
    on = true;
    body.takePage();
    pane.addView(body.web);
    // a dot, until the page has put away the app's screen and says where Coo is
    at.x = at.y = 0; at.width = at.height = 1;
    pane.setVisibility(View.VISIBLE);
    windows.addView(pane, at);
    tellEdges();
    body.host.emit("floating", true);
  }
  /** The page is laid out for the whole screen, whose bars and corners change places as it turns or folds. */
  void tellEdges() { if (on) body.web.evaluateJavascript(Edges.tell(windows.getMaximumWindowMetrics().getWindowInsets(), false, body.app.getResources().getDisplayMetrics().density), null); }
  void hide() {
    if (!on) return;
    on = false;
    pane.removeView(body.web);
    windows.removeViewImmediate(pane);
    body.host.emit("floating", false);
  }
  /** The page in the window is a new one: a dot again, until it says where Coo is. */
  void again() { frame(0, 0, 1, 1); }
  /** The part of the screen there is something to see in, in px. */
  void frame(int x, int y, int w, int h) {
    if (!on || (at.x == x && at.y == y && at.width == w && at.height == h)) return;
    at.x = x; at.y = y; at.width = w; at.height = h;
    pane.requestLayout();
    windows.updateViewLayout(pane, at);
  }
  /** With the screen off or locked nobody sees Coo: the page rests, and what Coo says becomes a notification. */
  private void seen() {
    boolean yes = body.app.getSystemService(PowerManager.class).isInteractive() && !body.app.getSystemService(KeyguardManager.class).isKeyguardLocked();
    pane.setVisibility(yes ? View.VISIBLE : View.GONE);
  }

  private final class Pane extends FrameLayout {
    Pane(Context c) { super(c); }
    private Rect screen() { return windows.getMaximumWindowMetrics().getBounds(); }
    @Override protected void onMeasure(int w, int h) {
      setMeasuredDimension(at.width, at.height);
      Rect s = screen();
      if (getChildCount() > 0) getChildAt(0).measure(MeasureSpec.makeMeasureSpec(s.width(), MeasureSpec.EXACTLY), MeasureSpec.makeMeasureSpec(s.height(), MeasureSpec.EXACTLY));
    }
    @Override protected void onLayout(boolean changed, int l, int t, int r, int b) { if (getChildCount() > 0) { View v = getChildAt(0); v.layout(-at.x, -at.y, v.getMeasuredWidth() - at.x, v.getMeasuredHeight() - at.y); } }
    @Override protected void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); requestLayout(); }
    /** By where the finger is on the screen: the window moves under it, and is a step behind where it was told to be. */
    @SuppressLint("ClickableViewAccessibility") @Override public boolean dispatchTouchEvent(MotionEvent e) {
      if (getChildCount() == 0) return false;
      MotionEvent onPage = MotionEvent.obtain(e);
      onPage.offsetLocation(e.getRawX() - e.getX(), e.getRawY() - e.getY());
      boolean took = getChildAt(0).dispatchTouchEvent(onPage);
      onPage.recycle();
      return took;
    }
  }
}

package ai.pal.coolink;

import android.annotation.TargetApi;
import android.graphics.Insets;
import android.os.Build;
import android.view.RoundedCorner;
import android.view.WindowInsets;

/** What of the screen is the system's, as the page is told of it (app/edges.js): `--safe-*`, `--swipe-*` and `--corner-*`, and a resize after them. */
final class Edges {
  /** `keys`: the keyboard is up and covers the bar at the bottom. `d`: pixels to one of the page's. */
  static String tell(WindowInsets in, boolean keys, float d) {
    // all four sides: lying down, the camera cut-out and the three-button bar are at the left or right
    Insets bars = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout()), swipes = in.getInsets(WindowInsets.Type.systemGestures());
    return "(s=>{if(!s)return;" + set("safe-top", bars.top / d) + set("safe-right", bars.right / d) + set("safe-bottom", keys ? 0 : bars.bottom / d) + set("safe-left", bars.left / d)
      + set("swipe-left", swipes.left / d) + set("swipe-right", swipes.right / d) + corners(in, d) + "})(document.documentElement?.style);dispatchEvent(new Event('resize'))";
  }
  private static String set(String name, float px) { return "s.setProperty('--" + name + "','" + px + "px');"; }
  /**
   * How round the screen's corners are, where they are the window's too. With none reported at all the page keeps its own guess
   * (style.css): before Android 12 there is no asking, and not reporting a corner is not the same as having a square one.
   */
  private static String corners(WindowInsets in, float d) {
    String[] names = {"corner-top-left", "corner-top-right", "corner-bottom-right", "corner-bottom-left"};
    int[] round = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? Corners.of(in) : null;
    StringBuilder js = new StringBuilder();
    for (int i = 0; i < 4; i++) js.append(round == null ? "s.removeProperty('--" + names[i] + "');" : set(names[i], round[i] / d));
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
  private Edges() { }
}

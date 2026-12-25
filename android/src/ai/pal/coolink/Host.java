package ai.pal.coolink;

import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.webkit.WebMessage;
import android.webkit.WebMessagePort;
import java.io.IOException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the page can ask of the phone (app/shell.js is its side): `{id, m, p}` in, `{id, v}` or `{id, e}` back, and
 * `{on, d}` for what happens here.
 *
 * It is a message port handed to the main page and nobody else. An injected interface would be in reach of every frame,
 * and the figure packs that run in the sandboxed ones are other people's code.
 */
final class Host {
  interface Answer { void to(Object value); }

  final Packs packs;
  final Notices notices;
  private final Body body;
  private final Secrets secrets;
  private final Ears ears;
  private final Finder finder;
  private final Handler main = new Handler(Looper.getMainLooper());
  private final ExecutorService disk = Executors.newSingleThreadExecutor();
  private WebMessagePort port;
  /** What was answered in the shade before the page asked for it; null once it has, and hears of each as it comes. */
  private JSONArray unheard = new JSONArray();

  Host(Body body) {
    this.body = body;
    packs = new Packs(body.app.getFilesDir());
    notices = new Notices(body.app);
    secrets = new Secrets(body.app);
    ears = new Ears(body, this);
    finder = new Finder(body.app);
  }

  /** The page asks for its port; `n` is its word for it, so that no frame can pass one of its own off as this. */
  void hello(String n) {
    if (n == null) return;
    main.post(() -> {
      WebMessagePort[] pair = body.web.createWebMessageChannel();
      gone();
      port = pair[0];
      port.setWebMessageCallback(new WebMessagePort.WebMessageCallback() { @Override public void onMessage(WebMessagePort p, WebMessage m) { if (port == pair[0]) take(m.getData()); } });
      body.web.postWebMessage(new WebMessage(n, new WebMessagePort[]{pair[1]}), Uri.parse(Body.ORIGIN));
    });
  }

  /** That page is no more: a new one starts from nothing, and what the old one asked for is not told to it. */
  void gone() {
    if (port != null) try { port.close(); } catch (RuntimeException e) { Log.i(Body.TAG, "its port went with the page"); }
    port = null;
    ears.drop();
    if (unheard == null) unheard = new JSONArray();
  }
  void answered(JSONObject d) { if (unheard == null) emit("answered", d); else unheard.put(d); }

  /** What the system lets the app do; the person may change it in its settings at any time, and coming back is when that is seen. */
  private JSONObject yeses() throws JSONException { return new JSONObject().put("notify", notices.allowed()).put("float", body.floating.allowed()); }
  void allowed() { try { emit("allowed", yeses()); } catch (JSONException e) { throw new IllegalStateException(e); } }
  /** How large the phone writes. */
  void wrote(float scale) { emit("textScale", (double) scale); }

  void emit(String type, Object d) { main.post(() -> { try { send(new JSONObject().put("on", type).put("d", d == null ? JSONObject.NULL : d)); } catch (JSONException e) { throw new IllegalStateException(e); } }); }
  private void send(JSONObject m) { if (port != null) port.postMessage(new WebMessage(m.toString())); }

  private void take(String text) {
    try {
      JSONObject q = new JSONObject(text), p = q.optJSONObject("p") == null ? new JSONObject() : q.getJSONObject("p");
      int id = q.getInt("id");
      WebMessagePort asker = port;
      Answer answer = (v) -> main.post(() -> { try { if (port == asker) send(new JSONObject().put("id", id).put("v", v == null ? JSONObject.NULL : v)); } catch (JSONException e) { throw new IllegalStateException(e); } });
      try { serve(q.getString("m"), p, answer); } catch (IOException | RuntimeException e) { fail(id, e); }
    } catch (JSONException e) { Log.e(Body.TAG, "bad message from the page", e); }
  }
  private void fail(int id, Exception e) { Log.w(Body.TAG, "asked and failed", e); main.post(() -> { try { send(new JSONObject().put("id", id).put("e", String.valueOf(e.getMessage()))); } catch (JSONException x) { throw new IllegalStateException(x); } }); }

  private void serve(String what, JSONObject p, Answer answer) throws JSONException, IOException {
    Context app = body.app;
    switch (what) {
      case "about": {
        String name = Settings.Global.getString(app.getContentResolver(), Settings.Global.DEVICE_NAME);
        answer.to(new JSONObject().put("device", name == null || name.isEmpty() ? Build.MODEL : name).put("version", version()).put("textScale", app.getResources().getConfiguration().fontScale).put("hears", ears.can()).put("allowed", yeses()).put("over", body.floating.on())
          // what the page may offer; a shell without one of these leaves it out (app/platform.js)
          .put("can", new JSONObject().put("notify", true).put("float", body.floating.can()).put("stay", true).put("discover", true).put("secret", true).put("packs", true)));
        break;
      }
      case "scan": finder.look((c) -> emit("found", c), answer::to); break;
      case "answers": { JSONArray l = unheard == null ? new JSONArray() : unheard; unheard = null; answer.to(l); break; }
      case "bars": body.dark = p.getBoolean("dark"); if (body.shown() != null) body.shown().colourBars(); answer.to(null); break;
      case "allowNotify": if (notices.allowed()) answer.to(true); else if (body.shown() == null) answer.to(false); else body.shown().askFor("android.permission.POST_NOTIFICATIONS", (ok) -> answer.to(notices.allowed())); break;
      case "allowFloat": if (body.shown() == null) answer.to(false); else body.shown().askToFloat(answer::to); break;
      case "float": body.floating.want(p.getBoolean("on")); answer.to(null); break;
      case "frame": { float d = app.getResources().getDisplayMetrics().density; body.floating.frame(Math.round((float) p.getDouble("x") * d), Math.round((float) p.getDouble("y") * d), Math.round((float) p.getDouble("w") * d), Math.round((float) p.getDouble("h") * d)); answer.to(null); break; }
      case "settings": body.openSettings(); answer.to(null); break;
      case "openApp": body.openApp(); answer.to(null); break;
      case "putAway": body.floating.hide(); answer.to(null); break;
      case "notify": notices.show(p); answer.to(null); break;
      case "unnotify": notices.clear(); answer.to(null); break;
      case "stay": StayService.set(app, p.getBoolean("on"), p.optString("name")); answer.to(null); break;
      case "listen": ears.listen(p.optString("lang", "zh-CN"), answer); break;
      case "heardEnough": ears.enough(); answer.to(null); break;
      case "stopListening": ears.drop(); answer.to(null); break;
      case "secretGet": disk.execute(() -> { try { answer.to(secrets.get(p.getString("name"))); } catch (JSONException e) { throw new IllegalStateException(e); } }); break;
      case "secretSet": disk(q(() -> secrets.set(p.getString("name"), p.isNull("value") ? null : p.getString("value"))), answer); break;
      case "packBegin": disk(q(() -> packs.begin(p.getString("id"))), answer); break;
      case "packFile": disk(q(() -> packs.add(p.getString("id"), p.getString("path"), Base64.decode(p.getString("data"), Base64.DEFAULT))), answer); break;
      case "packDone": disk(q(() -> packs.finish(p.getJSONObject("entry").getString("id"), p.getJSONObject("entry").toString())), answer); break;
      case "packRemove": disk(q(() -> packs.remove(p.getString("id"))), answer); break;
      default: throw new IllegalArgumentException("no such thing: " + what);
    }
  }
  private interface Work { void run() throws IOException, JSONException; }
  private static Work q(Work w) { return w; }
  /** Answers with null when done, or with what went wrong as text. */
  private void disk(Work w, Answer answer) { disk.execute(() -> { try { w.run(); answer.to(null); } catch (IOException | JSONException | RuntimeException e) { Log.w(Body.TAG, "pack", e); answer.to(String.valueOf(e.getMessage())); } }); }

  private String version() { try { return body.app.getPackageManager().getPackageInfo(body.app.getPackageName(), 0).versionName; } catch (Exception e) { return ""; } }
}

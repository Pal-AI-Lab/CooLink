package ai.pal.coolink;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Answers every request the page makes to its own origin, from the app's assets and the imported figure packs; the same
 * addresses as scripts/serve.mjs. Requests to the computer go out as they are.
 */
final class Pages {
  private static final Map<String, String> TYPES = new HashMap<>();
  static {
    String[] t = {"html", "text/html", "js", "text/javascript", "mjs", "text/javascript", "css", "text/css", "json", "application/json", "svg", "image/svg+xml", "png", "image/png", "webp", "image/webp", "jpg", "image/jpeg", "jpeg", "image/jpeg", "gif", "image/gif", "ogg", "audio/ogg", "mp3", "audio/mpeg", "wav", "audio/wav", "wasm", "application/wasm"};
    for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
  }

  private final Context app;
  private final Host host;
  Pages(Context app, Host host) { this.app = app; this.host = host; }

  WebResourceResponse answer(WebResourceRequest r) {
    Uri u = r.getUrl();
    if (!Body.ORIGIN.equals(u.getScheme() + "://" + u.getAuthority())) return null;
    String path = u.getPath() == null ? "/" : u.getPath();
    Map<String, String> h = new HashMap<>();
    h.put("Cache-Control", "no-store");
    // a figure's sandbox is an opaque origin, so even its own modules are cross-origin to it
    h.put("Access-Control-Allow-Origin", "*");
    try {
      if (path.equals("/")) return asset("app/index.html", h);
      if (path.equals("/host/hello")) { host.hello(u.getQueryParameter("n")); return reply(200, "text/plain", new byte[0], h); }
      if (path.equals("/figure-frame")) {
        String id = u.getQueryParameter("pack"), own = id != null && host.packs.has(id) ? Body.ORIGIN + "/packs/" + id + "/" : "'none'";
        h.put("Content-Security-Policy", "sandbox allow-scripts; default-src 'none'; script-src " + Body.ORIGIN + "; img-src " + Body.ORIGIN + " data: blob:; style-src 'unsafe-inline'; connect-src " + own);
        return asset("pet/web/figure-frame.html", h);
      }
      if (path.equals("/api/figures")) return reply(200, "application/json", host.packs.withBuiltIn(read(app.getAssets().open("pet/figures.json"))).getBytes(StandardCharsets.UTF_8), h);
      if (path.startsWith("/packs/")) { File f = host.packs.file(path.substring(7)); return f == null ? missing(h) : reply(200, type(path), new FileInputStream(f), h); }
      if (path.startsWith("/web/")) return asset("pet" + path, h);
      return asset(path.substring(1), h);
    } catch (IOException e) { return missing(h); }
  }

  private WebResourceResponse asset(String path, Map<String, String> h) throws IOException { return reply(200, type(path), app.getAssets().open(path), h); }
  private static WebResourceResponse missing(Map<String, String> h) { return reply(404, "text/plain", new byte[0], h); }
  private static WebResourceResponse reply(int status, String type, byte[] body, Map<String, String> h) { return reply(status, type, new ByteArrayInputStream(body), h); }
  private static WebResourceResponse reply(int status, String type, InputStream body, Map<String, String> h) {
    return new WebResourceResponse(type, type.startsWith("text/") || type.endsWith("json") ? "utf-8" : null, status, status == 200 ? "OK" : "Not Found", h, body);
  }
  private static String type(String path) { return TYPES.getOrDefault(path.substring(path.lastIndexOf('.') + 1).toLowerCase(), "application/octet-stream"); }
  static String read(InputStream in) throws IOException { try (in) { return new String(in.readAllBytes(), StandardCharsets.UTF_8); } }
}

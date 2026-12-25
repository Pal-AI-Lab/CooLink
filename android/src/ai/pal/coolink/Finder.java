package ai.pal.coolink;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import java.net.Inet4Address;
import java.net.Inet6Address;
import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.List;
import java.util.Map;
import org.json.JSONException;
import org.json.JSONObject;

/** Looks for computers with a Coo on the home network: what Core announces as `_cortico-link._tcp`. */
final class Finder {
  interface Found { void at(JSONObject computer); }
  interface Done { void why(String inTheWay); }
  private static final String TYPE = "_cortico-link._tcp";
  private static final long LOOK_MS = 8000;
  private final NsdManager nsd;
  private final ConnectivityManager net;
  private final Handler main = new Handler(Looper.getMainLooper());
  Finder(Context c) { nsd = c.getSystemService(NsdManager.class); net = c.getSystemService(ConnectivityManager.class); }

  /** Tells each computer as it answers. Once it has listened long enough, `done` hears what could be in the way: "failed", "wifi" (there is none), "vpn", or "". */
  void look(Found found, Done done) {
    // the system resolves one at a time
    ArrayDeque<NsdServiceInfo> waiting = new ArrayDeque<>();
    boolean[] busy = {false}, over = {false}, failed = {false};
    Runnable[] next = {null};
    next[0] = () -> {
      NsdServiceInfo s = busy[0] || over[0] ? null : waiting.poll();
      if (s == null) return;
      busy[0] = true;
      nsd.resolveService(s, new NsdManager.ResolveListener() {
        private void on() { main.post(() -> { busy[0] = false; next[0].run(); }); }
        @Override public void onResolveFailed(NsdServiceInfo i, int code) { Log.w(Body.TAG, "resolve " + i.getServiceName() + ": " + code); on(); }
        @Override public void onServiceResolved(NsdServiceInfo i) {
          JSONObject c = computer(i);
          main.post(() -> { if (c != null && !over[0]) found.at(c); });
          on();
        }
      });
    };
    Runnable end = () -> { if (over[0]) return; over[0] = true; done.why(failed[0] ? "failed" : inTheWay()); };
    NsdManager.DiscoveryListener listener = new NsdManager.DiscoveryListener() {
      @Override public void onServiceFound(NsdServiceInfo i) { main.post(() -> { waiting.add(i); next[0].run(); }); }
      @Override public void onServiceLost(NsdServiceInfo i) { }
      @Override public void onDiscoveryStarted(String t) { }
      @Override public void onDiscoveryStopped(String t) { }
      @Override public void onStartDiscoveryFailed(String t, int code) { Log.w(Body.TAG, "looking failed: " + code); main.post(() -> { failed[0] = true; end.run(); }); }
      @Override public void onStopDiscoveryFailed(String t, int code) { }
    };
    nsd.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, listener);
    main.postDelayed(() -> {
      // one that never started is not known to the system any more, and stopping it throws
      if (!failed[0]) try { nsd.stopServiceDiscovery(listener); } catch (IllegalArgumentException e) { Log.w(Body.TAG, "was not looking", e); }
      end.run();
    }, LOOK_MS);
  }

  private static JSONObject computer(NsdServiceInfo i) {
    InetAddress at = address(i);
    if (at == null) return null;
    String host = at.getHostAddress();
    if (at instanceof Inet6Address) host = "[" + host.replaceAll("%.*", "") + "]";
    Map<String, byte[]> txt = i.getAttributes();
    try { return new JSONObject().put("id", text(txt.get("id"), "")).put("name", i.getServiceName()).put("address", host + ":" + i.getPort()); } catch (JSONException e) { return null; }
  }
  /** IPv4 where there is one; an IPv6 address that holds on one link only cannot be written in the page's addresses. */
  @SuppressWarnings("deprecation") private static InetAddress address(NsdServiceInfo i) {
    List<InetAddress> all = Build.VERSION.SDK_INT >= 34 ? i.getHostAddresses() : i.getHost() == null ? List.of() : List.of(i.getHost());
    InetAddress six = null;
    for (InetAddress a : all) if (a instanceof Inet4Address) return a; else if (!a.isLinkLocalAddress()) six = a;
    return six;
  }
  /** Only a guess, for when nothing was found: a computer on the phone's own hotspot is there without any Wi-Fi. */
  @SuppressWarnings("deprecation") private String inTheWay() {
    boolean home = false, vpn = false;
    for (Network n : net.getAllNetworks()) {
      NetworkCapabilities c = net.getNetworkCapabilities(n);
      if (c == null) continue;
      if (c.hasTransport(NetworkCapabilities.TRANSPORT_VPN)) vpn = true;
      else if (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) home = true;
    }
    return !home ? "wifi" : vpn ? "vpn" : "";
  }
  private static String text(byte[] b, String none) { return b == null ? none : new String(b, StandardCharsets.UTF_8); }
}

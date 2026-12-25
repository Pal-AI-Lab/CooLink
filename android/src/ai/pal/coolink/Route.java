package ai.pal.coolink;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;

/**
 * Which network the page reaches the computer over. On a Wi-Fi without internet Android sends everything over mobile data,
 * where the computer is not; then the app is held to the Wi-Fi. In every other case the system's choice stands: a VPN may
 * be the very way to the computer.
 */
final class Route {
  private final ConnectivityManager nets;
  private Network wifi, held;
  /** The system's own choice is mobile data and nothing else. */
  private boolean mobile;

  Route(Context app) {
    nets = app.getSystemService(ConnectivityManager.class);
    Handler main = new Handler(Looper.getMainLooper());
    nets.registerDefaultNetworkCallback(new ConnectivityManager.NetworkCallback() {
      @Override public void onCapabilitiesChanged(Network n, NetworkCapabilities c) { mobile = c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) && !c.hasTransport(NetworkCapabilities.TRANSPORT_VPN) && !c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI); choose(); }
      @Override public void onLost(Network n) { mobile = false; choose(); }
    }, main);
    nets.registerNetworkCallback(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), new ConnectivityManager.NetworkCallback() {
      @Override public void onAvailable(Network n) { wifi = n; choose(); }
      @Override public void onLost(Network n) { if (n.equals(wifi)) wifi = null; choose(); }
    }, main);
  }
  private void choose() {
    Network want = mobile ? wifi : null;
    if (want == null ? held == null : want.equals(held)) return;
    if (nets.bindProcessToNetwork(want)) held = want; else Log.w(Body.TAG, "could not choose the network");
  }
}

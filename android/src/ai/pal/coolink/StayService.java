package ai.pal.coolink;

import android.app.Notification;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Keeps the process, and with it the connection, while the app is away; only for people who want Coo's notifications. */
public final class StayService extends Service {
  static void set(Context c, boolean on, String name) {
    Intent i = new Intent(c, StayService.class).putExtra("name", name);
    if (on) c.startForegroundService(i); else c.stopService(i);
  }
  @Override public int onStartCommand(Intent i, int flags, int id) {
    String name = i == null ? null : i.getStringExtra("name");
    Notification n = new Notification.Builder(this, Notices.STAY).setSmallIcon(R.drawable.notice).setContentTitle(name == null || name.isEmpty() ? getString(R.string.channel_stay) : getString(R.string.staying, name))
      .setContentIntent(Notices.open(this)).setOngoing(true).build();
    if (Build.VERSION.SDK_INT >= 34) startForeground(2, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_REMOTE_MESSAGING); else startForeground(2, n);
    // killed with the process, there is no page left to keep
    return START_NOT_STICKY;
  }
  @Override public IBinder onBind(Intent i) { return null; }
}

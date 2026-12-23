package ai.pal.coolink;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Person;
import android.app.RemoteInput;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.graphics.drawable.Icon;
import android.os.Bundle;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What Coo says while the app is away, as one conversation in the notification shade: it can be answered there, and a
 * question brings its options as buttons. Emptied when the person comes back.
 */
final class Notices {
  static final String STAY = "stay";
  private static final String COO = "coo", REPLY = "reply";
  private static final int ID = 1, KEEP = 6;
  private final Context app;
  private final NotificationManager shade;
  private final List<Notification.MessagingStyle.Message> lines = new ArrayList<>();
  private final Person coo;
  private JSONObject last = new JSONObject();

  Notices(Context app) {
    this.app = app;
    shade = app.getSystemService(NotificationManager.class);
    shade.createNotificationChannel(new NotificationChannel(COO, app.getString(R.string.channel_coo), NotificationManager.IMPORTANCE_HIGH));
    NotificationChannel stay = new NotificationChannel(STAY, app.getString(R.string.channel_stay), NotificationManager.IMPORTANCE_MIN);
    stay.setShowBadge(false);
    shade.createNotificationChannel(stay);
    coo = new Person.Builder().setName("Coo").setIcon(Icon.createWithResource(app, R.mipmap.icon)).build();
  }
  boolean allowed() { return shade.areNotificationsEnabled(); }

  /** `{text, name, askId, options}`; the last two for a question. */
  void show(JSONObject p) { last = p; add(p.optString("text"), coo); post(false); }
  void clear() { lines.clear(); last = new JSONObject(); shade.cancel(ID); }

  private void add(String text, Person from) { lines.add(new Notification.MessagingStyle.Message(text, System.currentTimeMillis(), from)); if (lines.size() > KEEP) lines.remove(0); }
  private void post(boolean quietly) {
    Notification.MessagingStyle talk = new Notification.MessagingStyle(new Person.Builder().setName(app.getString(R.string.me)).build());
    for (Notification.MessagingStyle.Message m : lines) talk.addMessage(m);
    Notification.Builder n = new Notification.Builder(app, COO).setSmallIcon(R.drawable.notice).setColor(0xFF00A870).setStyle(talk).setAutoCancel(true).setOnlyAlertOnce(quietly)
      .setCategory(Notification.CATEGORY_MESSAGE).setContentIntent(open(app));
    JSONArray options = last.optJSONArray("options");
    for (int i = 0; options != null && i < options.length(); i++) n.addAction(new Notification.Action.Builder(null, options.optString(i), answered(10 + i, new Intent().putExtra("index", i), PendingIntent.FLAG_IMMUTABLE)).build());
    // Android shows three buttons at most; with three options the answer in one's own words is given in the app
    if (options == null || options.length() < 3) n.addAction(new Notification.Action.Builder(null, app.getString(R.string.reply), answered(2, new Intent(), PendingIntent.FLAG_MUTABLE))
      .addRemoteInput(new RemoteInput.Builder(REPLY).setLabel(app.getString(R.string.reply)).build()).setAllowGeneratedReplies(true).build());
    shade.notify(ID, n.build());
  }
  static PendingIntent open(Context c) { return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT); }
  private PendingIntent answered(int code, Intent with, int flag) { return PendingIntent.getBroadcast(app, code, with.setClass(app, Answered.class).putExtra("askId", last.optString("askId")), flag | PendingIntent.FLAG_UPDATE_CURRENT); }

  /** The person answered from the shade. */
  public static final class Answered extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
      Body body = Body.here();
      if (body == null) return;
      Bundle words = RemoteInput.getResultsFromIntent(i);
      Notices self = body.host.notices;
      try {
        JSONObject d = new JSONObject().put("askId", i.getStringExtra("askId"));
        String text;
        if (words != null) d.put("text", text = String.valueOf(words.getCharSequence(REPLY)));
        else { int at = i.getIntExtra("index", 0); d.put("index", at); text = self.last.getJSONArray("options").getString(at); }
        self.last = new JSONObject();
        self.add(text, null);
        self.post(true);
        body.host.emit("answered", d);
      } catch (JSONException e) { throw new IllegalStateException(e); }
    }
  }
}

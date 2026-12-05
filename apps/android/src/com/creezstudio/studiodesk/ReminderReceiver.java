package com.creezstudio.studiodesk;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/* Reminders for WhatsApp messages set to go later. The page sends the list; each one becomes an alarm,
   and at that time a notification appears. Tapping it opens Studio Desk with the message ready to send.
   Only reminders the app itself stored are shown, so other apps cannot use this to post notifications. */
public class ReminderReceiver extends BroadcastReceiver {
  static final String PREFS = "reminders", KEY = "items", CHANNEL = "reminders", ACTION = "com.creezstudio.studiodesk.REMIND";

  @Override public void onReceive(Context c, Intent i) {
    String a = i.getAction();
    if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) { schedule(c, load(c), false); return; }
    if (!ACTION.equals(a) || i.getData() == null) return;
    String id = i.getData().getLastPathSegment();
    JSONArray items = load(c);
    for (int k = 0; k < items.length(); k++) {
      JSONObject it = items.optJSONObject(k);
      if (it != null && it.optString("id").equals(id)) { show(c, id, it.optString("title"), it.optString("body")); break; }
    }
  }

  static JSONArray load(Context c) {
    try { return new JSONArray(c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, "[]")); }
    catch (Exception e) { return new JSONArray(); }
  }

  /* replace every pending reminder with this list */
  static void set(Context c, JSONArray items) {
    schedule(c, load(c), true);                                       // cancel the old ones
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, items.toString()).apply();
    schedule(c, items, false);
  }

  static void schedule(Context c, JSONArray items, boolean cancel) {
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    long now = System.currentTimeMillis();
    for (int k = 0; k < items.length(); k++) {
      JSONObject it = items.optJSONObject(k);
      if (it == null) continue;
      String id = it.optString("id");
      long at = it.optLong("at");
      PendingIntent pi = PendingIntent.getBroadcast(c, id.hashCode(),
        new Intent(ACTION, Uri.parse("studiodesk://remind/" + id), c, ReminderReceiver.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
      if (cancel) { am.cancel(pi); continue; }
      if (at <= now) continue;
      if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
      else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
    }
  }

  static void channel(Context c) {
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    NotificationChannel ch = new NotificationChannel(CHANNEL, "Message reminders", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("WhatsApp messages you set to send later");
    nm.createNotificationChannel(ch);
  }

  static void show(Context c, String id, String title, String body) {
    channel(c);
    Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse(MainActivity.HOME + "#/remind/" + id), c, MainActivity.class)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
    Notification n = new Notification.Builder(c, CHANNEL)
      .setSmallIcon(android.R.drawable.stat_notify_chat)
      .setContentTitle(title.isEmpty() ? "Studio Desk reminder" : title)
      .setContentText(body)
      .setStyle(new Notification.BigTextStyle().bigText(body))
      .setCategory(Notification.CATEGORY_REMINDER)
      .setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(c, id.hashCode(), open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
      .build();
    ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).notify(id.hashCode(), n);
  }
}

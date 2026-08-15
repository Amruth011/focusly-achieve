package app.lovable.focusly.widget

// Home-screen widget for Focusly Achieve (Android).
// Copy this file into android/app/src/main/java/app/lovable/focusly/widget/ after `npx cap add android`.
// It reads the private live feed JSON and renders it natively — no third-party widget app.

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import androidx.work.*
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

const val PREFS = "focusly_widget"
const val KEY_TOKEN = "feed_token"
const val KEY_CACHE = "feed_cache"
const val FEED_BASE = "https://dquicusrttuxyyfbmzxj.supabase.co/functions/v1/widget-feed"

class FocuslyWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
        scheduleRefresh(context)
    }

    override fun onEnabled(context: Context) = scheduleRefresh(context)

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_REFRESH) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                android.content.ComponentName(context, FocuslyWidgetProvider::class.java)
            )
            onUpdate(context, manager, ids)
        }
    }

    private fun render(context: Context, manager: AppWidgetManager, id: Int) {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val views = RemoteViews(context.packageName, R.layout.focusly_widget)
        val body = prefs.getString(KEY_CACHE, null)

        views.setTextViewText(R.id.widget_title, "Focusly Achieve")
        views.setTextViewText(
            R.id.widget_body,
            body ?: "Open Focusly Achieve → Widgets and connect your feed."
        )

        // tap widget -> open app
        val open = context.packageManager.getLaunchIntentForPackage(context.packageName)
        views.setOnClickPendingIntent(
            R.id.widget_root,
            PendingIntent.getActivity(
                context, 0, open,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
        )
        // tap refresh icon -> pull feed now
        views.setOnClickPendingIntent(
            R.id.widget_refresh,
            PendingIntent.getBroadcast(
                context, 1,
                Intent(context, FocuslyWidgetProvider::class.java).setAction(ACTION_REFRESH),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
        )
        manager.updateAppWidget(id, views)
    }

    companion object {
        const val ACTION_REFRESH = "app.lovable.focusly.widget.REFRESH"

        fun scheduleRefresh(context: Context) {
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                "focusly-widget-sync",
                ExistingPeriodicWorkPolicy.KEEP,
                PeriodicWorkRequestBuilder<FeedSyncWorker>(15, TimeUnit.MINUTES)
                    .setConstraints(
                        Constraints.Builder()
                            .setRequiredNetworkType(NetworkType.CONNECTED)
                            .build()
                    )
                    .build()
            )
        }
    }
}

/** Fetches the live feed and caches a compact text rendering for the widget. */
class FeedSyncWorker(private val ctx: Context, params: WorkerParameters) :
    Worker(ctx, params) {

    override fun doWork(): Result {
        val prefs = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_TOKEN, null) ?: return Result.success()
        return try {
            val tz = -java.util.TimeZone.getDefault().rawOffset / 60000
            val url = URL("$FEED_BASE?token=$token&format=json&tz=$tz")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 10_000
            }
            val json = JSONObject(conn.inputStream.bufferedReader().use { it.readText() })
            val sb = StringBuilder()
            val sections = json.getJSONArray("sections")
            for (i in 0 until sections.length()) {
                val s = sections.getJSONObject(i)
                sb.append(s.getString("title").uppercase()).append('\n')
                val lines = s.getJSONArray("lines")
                for (j in 0 until minOf(lines.length(), 5)) {
                    val l = lines.getJSONObject(j)
                    sb.append("• ").append(l.getString("text"))
                    l.optString("sub").takeIf { it.isNotEmpty() }?.let { sb.append("  ").append(it) }
                    sb.append('\n')
                }
                sb.append('\n')
            }
            prefs.edit().putString(KEY_CACHE, sb.toString().trim()).apply()
            FocuslyWidgetProvider.scheduleRefresh(ctx)
            val manager = AppWidgetManager.getInstance(ctx)
            manager.getAppWidgetIds(
                android.content.ComponentName(ctx, FocuslyWidgetProvider::class.java)
            ).forEach {
                ctx.sendBroadcast(
                    Intent(ctx, FocuslyWidgetProvider::class.java)
                        .setAction(FocuslyWidgetProvider.ACTION_REFRESH)
                )
            }
            Result.success()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}

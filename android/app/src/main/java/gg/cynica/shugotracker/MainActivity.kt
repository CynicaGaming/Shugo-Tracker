package gg.cynica.shugotracker

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.FileProvider
import androidx.webkit.WebViewAssetLoader
import com.chaquo.python.PyObject
import com.chaquo.python.Python
import org.json.JSONObject
import java.io.File
import java.util.concurrent.Executors

/** The page (the desktop app's screens) talks to the Python core through AndroidCore.send; the core answers
 *  through Poster.post, which hands each message back to the page. */
class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var core: PyObject
    private val pool = Executors.newFixedThreadPool(4)
    private val ui = Handler(Looper.getMainLooper())
    private var statusWeb: WebView? = null
    private var statusBusy = false

    inner class Poster {
        @Suppress("unused")            // called from Python
        fun post(line: String) {
            // Server Status (shugotracker/status.py): the core asks us to load the status page, and sends its alerts
            if (line.contains("\"event\":\"status.fetch\"")) { ui.post { statusFetch(JSONObject(line).getJSONObject("data")) }; return }
            if (line.contains("\"event\":\"status.alert\"")) statusAlert(JSONObject(line).getJSONObject("data"))
            web.post { web.evaluateJavascript("window.__shugoIn && window.__shugoIn(${JSONObject.quote(line)})", null) }
        }

        /** Updates: hand the downloaded APK to Android's installer (it asks you to confirm). */
        @Suppress("unused")            // called from Python
        fun install(path: String) {
            val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.files", File(path))
            startActivity(Intent(Intent.ACTION_VIEW).setDataAndType(uri, "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
        }
    }

    inner class Bridge {
        @JavascriptInterface
        fun send(line: String) { pool.execute { core.callAttr("send", line) } }

        @JavascriptInterface
        fun openUrl(url: String) { openOutside(Uri.parse(url)) }

        /** A bell or a Status alert was turned on: ask for permission to post notifications (Android 13+). */
        @JavascriptInterface
        fun askNotify() {
            if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
                ui.post { requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 7) }
        }
    }

    /* ───── Server Status: the server status page sits behind Cloudflare, which the core's plain requests can't pass.
       A hidden WebView loads it like a browser, the core's script reads the server table out of it, and it goes
       back to the core as status.table. ───── */
    @SuppressLint("SetJavaScriptEnabled")
    private fun statusFetch(data: JSONObject) {
        if (statusBusy) return
        statusBusy = true
        val url = data.getString("url")
        val js = data.getString("js")
        val t0 = System.currentTimeMillis()
        val w = statusWeb ?: WebView(this).also {
            it.settings.javaScriptEnabled = true
            it.settings.domStorageEnabled = true
            it.settings.blockNetworkImage = true
            it.settings.allowFileAccess = false
            it.settings.allowContentAccess = false
            it.alpha = 0f
            (web.parent as ViewGroup).addView(it, 0, FrameLayout.LayoutParams(1, 1))   // behind the page, 1 px
            statusWeb = it
        }
        fun done(params: JSONObject) {
            statusBusy = false
            w.loadUrl("about:blank")
            val msg = JSONObject().put("method", "status.table").put("params", params)
            pool.execute { core.callAttr("send", msg.toString()) }
        }
        fun poll() {
            w.evaluateJavascript(js) { result ->
                val raw = try { JSONObject(result) } catch (e: Exception) { null }
                val ms = System.currentTimeMillis() - t0
                when {
                    raw != null && raw.optBoolean("ok") && (raw.optJSONArray("rows")?.length() ?: 0) > 0 ->
                        done(JSONObject().put("raw", raw).put("ms", ms))
                    ms > 45000 -> done(JSONObject().put("error",
                        if (raw?.optBoolean("challenge") == true) "Blocked by the Cloudflare check" else "No server table on the status page"))
                    else -> ui.postDelayed({ poll() }, 1500)
                }
            }
        }
        w.webViewClient = object : WebViewClient() {
            private var started = false
            override fun onPageFinished(view: WebView, u: String) {
                if (!started && u.startsWith("http")) { started = true; ui.postDelayed({ poll() }, 800) }
            }
        }
        w.loadUrl(url)
    }

    private fun statusAlert(a: JSONObject) {
        val nm = getSystemService(NotificationManager::class.java)
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel("status") == null)
            nm.createNotificationChannel(NotificationChannel("status", "Server Status", NotificationManager.IMPORTANCE_DEFAULT))
        val open = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra("status_open", (a.optJSONObject("open") ?: JSONObject()).toString())
        val tap = PendingIntent.getActivity(this, a.hashCode(), open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val n = NotificationCompat.Builder(this, "status")
            .setSmallIcon(R.mipmap.ic_launcher).setContentTitle(a.optString("title")).setContentText(a.optString("body"))
            .setContentIntent(tap).setAutoCancel(true).build()
        try { NotificationManagerCompat.from(this).notify((System.currentTimeMillis() % 100000).toInt(), n) } catch (e: SecurityException) { /* not allowed */ }
    }

    /** Links leave for the browser: web addresses only, never other apps' schemes (intent:, file:, content:…). */
    private fun openOutside(uri: Uri) {
        if (uri.scheme != "https" && uri.scheme != "http") return
        try { startActivity(Intent(Intent.ACTION_VIEW, uri)) } catch (e: ActivityNotFoundException) { /* no browser */ }
    }

    /** Opened from a Status notification: show Server Status (and the post it was about). */
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        val open = intent.getStringExtra("status_open") ?: return
        val line = JSONObject().put("event", "status.open").put("data", JSONObject(open).takeIf { it.length() > 0 } ?: JSONObject.NULL)
        web.post { web.evaluateJavascript("window.__shugoIn && window.__shugoIn(${JSONObject.quote(line.toString())})", null) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        val root = FrameLayout(this)
        root.addView(web, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
        setContentView(root)
        core = Python.getInstance().getModule("shugotracker.mobile")
        core.callAttr("start", filesDir.absolutePath, Poster())
        // the page is served from https://appassets.androidplatform.net/ (ES modules don't load from file://)
        val assets = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        val icons = IconCache(File(filesDir, "cache/icons"))          // item and skill icons, kept (IconCache.kt)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        // only the app's own pages, from its own assets: no files, no content providers, no other windows
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.setSupportMultipleWindows(false)
        web.setBackgroundColor(0xFF0A0D13.toInt())
        web.addJavascriptInterface(Bridge(), "AndroidCore")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(request.url) ?: icons.intercept(request)

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (request.url.host == "appassets.androidplatform.net") return false
                openOutside(request.url)                                     // links open in the browser
                return true
            }
        }
        // (CI's checks: a search to start with, or a tab)
        val q = listOfNotNull(intent.getStringExtra("q")?.let { "q=" + Uri.encode(it) }, intent.getStringExtra("tab")?.let { "tab=" + Uri.encode(it) })
            .joinToString("&").let { if (it.isEmpty()) "" else "?$it" }
        web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html$q")
    }

    @Deprecated("Back: the page goes back a screen; on the main list, the app closes")
    override fun onBackPressed() {
        web.evaluateJavascript("window.__shugoBack ? window.__shugoBack() : false") { handled ->
            if (handled != "true") finish()
        }
    }
}

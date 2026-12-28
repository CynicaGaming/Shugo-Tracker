package gg.cynica.shugotracker

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Log
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import kotlin.math.roundToInt

/**
 * Item and skill icons from NCSOFT's game-data image server, kept for good in files/cache/icons: an icon seen once
 * loads from storage after that, offline too. The same rules as the desktop app's desktop/iconcache.js: only GET
 * requests for those images, shrunk to 128 px (NCSOFT serves 256-512 px and the app shows about 40), written whole
 * then renamed. Anything else, or any failure, returns null and the WebView loads it as usual.
 */
class IconCache(private val dir: File) {
    private val cacheable = Regex("""^https://assets\.playnccdn\.com/static-aion2-gamedata/[^?#]+\.(png|jpe?g|webp|gif)$""", RegexOption.IGNORE_CASE)

    fun intercept(request: WebResourceRequest): WebResourceResponse? {
        if (request.method != "GET") return null
        val url = request.url.toString()
        val ext = cacheable.matchEntire(url)?.groupValues?.get(1)?.lowercase() ?: return null
        val mime = if (ext == "jpg" || ext == "jpeg") "image/jpeg" else "image/$ext"
        val file = File(dir, "${sha1(url)}.$ext")
        if (file.isFile) return try { response(mime, file.readBytes()) } catch (e: Exception) { null }
        return try {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply { connectTimeout = 10_000; readTimeout = 15_000 }
            try {
                if (conn.responseCode != 200 || conn.contentType?.startsWith("image/") != true) return null
                val original = conn.inputStream.use { it.readBytes() }
                val small = shrink(original)
                val body = small ?: original
                save(file, body)
                response(if (small != null) "image/png" else mime, body)
            } finally {
                conn.disconnect()
            }
        } catch (e: Exception) {
            null                                            // offline, or NCSOFT is down: the WebView tries itself
        }
    }

    private fun response(mime: String, body: ByteArray) = WebResourceResponse(mime, null, ByteArrayInputStream(body))

    private fun shrink(bytes: ByteArray): ByteArray? = try {
        val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
        if (bmp == null || (bmp.width <= 128 && bmp.height <= 128)) null
        else {
            val small = Bitmap.createScaledBitmap(bmp, 128, (128.0 * bmp.height / bmp.width).roundToInt().coerceAtLeast(1), true)
            ByteArrayOutputStream().also { small.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        }
    } catch (e: Exception) {
        null
    }

    private fun save(file: File, body: ByteArray) {
        try {
            dir.mkdirs()
            val tmp = File(dir, "${file.name}.${Thread.currentThread().id}.tmp")
            tmp.writeBytes(body)
            if (tmp.renameTo(file)) Log.i("ShugoIcons", "kept ${file.name} (${body.size} bytes)") else tmp.delete()
        } catch (e: Exception) {
            // storage full: still shown, just not kept
        }
    }

    private fun sha1(s: String) = MessageDigest.getInstance("SHA-1").digest(s.toByteArray()).joinToString("") { "%02x".format(it) }
}

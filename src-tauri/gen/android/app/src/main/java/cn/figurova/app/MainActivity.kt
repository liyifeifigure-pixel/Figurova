package cn.figurova.app

import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import org.json.JSONTokener
import java.util.Locale

class MainActivity : TauriActivity() {
  private var lastTop = 0
  private var lastBottom = 0

  /** Android WebView 不实现 speechSynthesis，朗读走原生 TTS */
  private var tts: TextToSpeech? = null
  private var ttsReady = false
  private var ttsEngineReady = false
  private var pendingSpeech: Triple<String, Float, Float>? = null
  private val mainHandler by lazy { Handler(Looper.getMainLooper()) }

  /**
   * 朗读请求队列。
   *
   * addJavascriptInterface 必须在页面开始加载之前调用才生效；Tauri 的 WebView 是
   * 异步创建并立刻加载的，等我们拿到 WebView 时文档已经在跑，注入对象在页面里不可见
   * （实测 typeof window.FigurovaTTS 拿不到）。所以不依赖注入：
   * 前端把请求写进 window.__figurovaTtsQueue，原生用 evaluateJavascript 定时来取。
   */
  private var polling = false
  private val pollRunnable =
    object : Runnable {
      override fun run() {
        if (!polling) return
        val webView = findWebView(findViewById(android.R.id.content)) ?: run {
          mainHandler.postDelayed(this, POLL_MS)
          return
        }
        webView.evaluateJavascript(
          "(function(){var q=window.__figurovaTtsQueue;if(!q)return '';" +
            "window.__figurovaTtsQueue=null;return q;})()",
        ) { raw -> consumeQueue(raw) }
        mainHandler.postDelayed(this, POLL_MS)
      }
    }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)

    // targetSdk 35+ 强制 edge-to-edge，WebView 会画到状态栏 / 导航栏下面，
    // 页面顶部的品牌条就会和系统状态栏叠在一起。
    // 这里把系统栏高度换算成 CSS 像素，用自定义属性交给前端，
    // 前端在 .app-shell 上留同样宽的内边距。
    val root = findViewById<ViewGroup>(android.R.id.content)

    ViewCompat.setOnApplyWindowInsetsListener(root) { view, insets ->
      val bars = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
      )
      lastTop = bars.top
      lastBottom = bars.bottom
      pushSafeArea(view)
      insets
    }

    // 首次布局时页面还是 about:blank，注入会丢；补几次重试覆盖加载完成后的时机
    for (delay in longArrayOf(400, 1000, 2000, 3500)) {
      root.postDelayed({ pushSafeArea(root) }, delay)
    }

    initTts()
  }

  override fun onResume() {
    super.onResume()
    // 从后台回来时系统栏可能变过（旋转、手势条切换），补一次
    findViewById<ViewGroup>(android.R.id.content)?.let { pushSafeArea(it) }
    startPolling()
  }

  override fun onPause() {
    stopPolling()
    super.onPause()
  }

  override fun onDestroy() {
    stopPolling()
    tts?.stop()
    tts?.shutdown()
    tts = null
    super.onDestroy()
  }

  private fun initTts() {
    if (ttsEngineReady) return
    ttsEngineReady = true

    tts = TextToSpeech(applicationContext) { status ->
      if (status == TextToSpeech.SUCCESS) {
        ttsReady = true
        // 英语音色缺数据时不能硬用：setLanguage 失败会让 speak() 直接返回错误、静默无声。
        // 这里退回系统默认音色，至少出得了声，状态里标明走了兜底。
        val lang = tts?.setLanguage(Locale.US)
        val englishOk =
          lang == TextToSpeech.LANG_AVAILABLE ||
            lang == TextToSpeech.LANG_COUNTRY_AVAILABLE ||
            lang == TextToSpeech.LANG_COUNTRY_VAR_AVAILABLE
        if (!englishOk) tts?.setLanguage(Locale.getDefault())
        reportTts(if (englishOk) "ready" else "ready-lang")
        pendingSpeech?.let { (text, rate, volume) ->
          pendingSpeech = null
          speakNow(text, rate, volume)
        }
        startPolling()
      } else {
        // 系统没装可用的语音引擎：前端据此给出提示，而不是静默无声
        reportTts("engine")
      }
    }
  }

  private fun startPolling() {
    if (polling) return
    polling = true
    mainHandler.postDelayed(pollRunnable, POLL_MS)
  }

  private fun stopPolling() {
    polling = false
    mainHandler.removeCallbacks(pollRunnable)
  }

  /** evaluateJavascript 的结果是「JSON 字符串的 JSON」，先剥一层引号再解析 */
  private fun consumeQueue(raw: String?) {
    if (raw == null || raw == "null" || raw == "\"\"") return
    val inner =
      try {
        JSONTokener(raw).nextValue() as? String
      } catch (_: Exception) {
        null
      } ?: return
    if (inner.isBlank()) return

    val text: String
    val rate: Float
    val volume: Float
    try {
      val obj = JSONObject(inner)
      text = obj.optString("t")
      rate = obj.optDouble("r", 0.7).toFloat()
      volume = obj.optDouble("v", 1.0).toFloat()
    } catch (_: Exception) {
      return
    }
    if (text.isBlank()) return

    if (!ttsReady) {
      pendingSpeech = Triple(text, rate, volume)
      return
    }
    speakNow(text, rate, volume)
  }

  private fun pushSafeArea(view: View) {
    val webView = findWebView(view) ?: return
    // insets 是物理像素，CSS px 与 dp 同尺度，按屏幕密度换算
    val density = resources.displayMetrics.density
    val top = (lastTop / density).toInt()
    val bottom = (lastBottom / density).toInt()
    webView.evaluateJavascript(
      "document.documentElement.style.setProperty('--safe-top','${top}px');" +
        "document.documentElement.style.setProperty('--safe-bottom','${bottom}px');",
      null,
    )
  }

  /** 把 TTS 状态写到页面，供设置页显示（没有日志也能定位问题） */
  private fun reportTts(state: String) {
    val root = findViewById<ViewGroup>(android.R.id.content) ?: return
    findWebView(root)?.evaluateJavascript("window.__figurovaTtsStatus='$state'", null)
  }

  private fun speakNow(text: String, rate: Float, volume: Float) {
    val engine = tts ?: return
    val params = Bundle().apply {
      putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, volume.coerceIn(0f, 1f))
    }
    engine.setSpeechRate(rate.coerceIn(0.5f, 1.5f))
    // QUEUE_FLUSH：连点时后一个词顶掉前一个，和桌面端行为一致
    val code = engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, "figurova")
    // 把引擎的返回码亮出来：0 = 已接受，-1 = 被拒绝（音色/参数问题）
    reportTts("spoke-$code")
  }

  private fun findWebView(view: View?): WebView? {
    if (view == null) return null
    if (view is WebView) return view
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) {
        findWebView(view.getChildAt(i))?.let { return it }
      }
    }
    return null
  }

  private companion object {
    /** 取队列的间隔：250ms 内必被取走，点下去几乎无感 */
    const val POLL_MS = 250L
  }
}

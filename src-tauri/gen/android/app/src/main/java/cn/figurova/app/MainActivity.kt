package cn.figurova.app

import android.provider.OpenableColumns
import androidx.activity.result.contract.ActivityResultContracts
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.speech.tts.TextToSpeech
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.enableEdgeToEdge
import androidx.core.content.ContextCompat
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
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
   * 系统启动画面是否还压着。
   *
   * 系统在 Activity 画出第一帧时就会撤掉启动画面，而那一帧的 WebView 还是空白 ——
   * 观感是「图标闪一下、空一下、开屏才出来」。用 androidx.core:core-splashscreen
   * 的 setKeepOnScreenCondition 把它顶到前端首帧真正画完（__figurovaReady）为止。
   * 由渲染线程读取，故 @Volatile。
   */
  @Volatile private var pagePainted = false
  private var readyDeadline = 0L

  /** 奶油底色遮罩：顶住系统启动画面管不到的空窗（见 installCreamCover） */
  private var creamCover: View? = null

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
          "(function(){var f=window.__figurovaExport;if(f&&!f.claimed){f.claimed=true;return {name:f.name,size:f.text.length};}" +
            "var q=window.__figurovaTtsQueue;if(!q)return '';" +
            "window.__figurovaTtsQueue=null;return q;})()",
        ) { raw ->
          if (raw?.startsWith("{") == true) startExport(JSONObject(raw)) else consumeQueue(raw)
        }
        mainHandler.postDelayed(this, POLL_MS)
      }
    }

  private var exportSize = 0
  private var exportName = ""
  private val createJson = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
    if (uri == null) finishExport()
    else if (exportSize > 0) readExport(uri, StringBuilder())
    else android.widget.Toast.makeText(this, "导出被中断，请重试", android.widget.Toast.LENGTH_LONG).show()
  }

  private fun startExport(request: JSONObject) {
    exportName = request.getString("name")
    exportSize = request.getInt("size")
    try {
      createJson.launch(exportName)
    } catch (_: Exception) {
      finishExport(error = "无法打开系统保存窗口")
    }
  }

  // 分块取回字符串，避免大词库跨 WebView 传递时超过单次消息限制。
  private fun readExport(uri: android.net.Uri, data: StringBuilder) {
    val web = findWebView(findViewById<ViewGroup>(android.R.id.content)) ?: return
    val end = minOf(data.length + 65536, exportSize)
    web.evaluateJavascript("window.__figurovaExport.text.slice(" + data.length + "," + end + ")") { raw ->
      val part = runCatching { JSONTokener(raw).nextValue() as String }.getOrNull()
      if (part == null || part.length != end - data.length) {
        finishExport(error = "读取备份内容失败，请重试")
        return@evaluateJavascript
      }
      data.append(part)
      if (end < exportSize) {
        readExport(uri, data)
        return@evaluateJavascript
      }
      Thread {
        try {
          val stream = contentResolver.openOutputStream(uri, "wt") ?: error("无法写入")
          stream.bufferedWriter(Charsets.UTF_8).use { it.append(data) }
          val actual = runCatching {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
              if (it.moveToFirst()) it.getString(0) else null
            }
          }.getOrNull() ?: exportName
          runOnUiThread { finishExport(actual) }
        } catch (_: Exception) {
          runOnUiThread { finishExport(error = "保存失败，请检查剩余空间或更换文件夹") }
        }
      }.start()
    }
  }

  private fun finishExport(name: String? = null, error: String? = null) {
    exportSize = 0
    val args = org.json.JSONArray().put(name ?: JSONObject.NULL).put(error ?: JSONObject.NULL)
    findWebView(findViewById<ViewGroup>(android.R.id.content))?.evaluateJavascript(
      "window.__figurovaExport && window.__figurovaExport.finish.apply(null," + args + ")", null
    )
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    // 必须在 super.onCreate 之前装：它要把当前主题换成 postSplashScreenTheme，
    // 并接管系统启动画面的退场时机。
    val splash = installSplashScreen()
    splash.setKeepOnScreenCondition { !pagePainted }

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
    installCreamCover(root)
    readyDeadline = SystemClock.uptimeMillis() + SPLASH_TIMEOUT_MS
    waitPageReady()
  }

  /**
   * 奶油底色遮罩：兜住系统启动画面管不到的那段时间。
   *
   * Android 12 以下 core-splashscreen 走兼容实现，它加的视图在 WebView 之下，
   * 实际看不见；这段时间 WebView 还没上色，深色系统下画布是近黑的，
   * 就是「打开是奶油色 → 闪一下黑 → 开屏动画」。这里自己盖一层奶油色顶住，
   * 前端首帧（__figurovaReady）到了再撤。12 以上被系统启动画面盖住，看不见也无害。
   */
  private fun installCreamCover(root: ViewGroup) {
    val cover =
      FrameLayout(this).apply {
        setBackgroundColor(ContextCompat.getColor(this@MainActivity, R.color.splash_bg))
        isClickable = true
        isFocusable = false
      }
    // 挂 decorView：Tauri 的 WebView 稍后 setContentView 进来，会把 content 里的子 View 清掉
    val host = (window?.decorView as? ViewGroup) ?: root
    host.addView(
      cover,
      ViewGroup.LayoutParams(
        ViewGroup.LayoutParams.MATCH_PARENT,
        ViewGroup.LayoutParams.MATCH_PARENT,
      ),
    )
    creamCover = cover
  }

  private fun hideCreamCover() {
    val cover = creamCover ?: return
    creamCover = null
    cover.animate().alpha(0f).setDuration(COVER_FADE_MS).withEndAction {
      (cover.parent as? ViewGroup)?.removeView(cover)
    }
  }

  /** 轮询前端的「首帧画完了」标记；超时也放行，避免脚本出错时永久卡住启动画面 */
  private fun waitPageReady() {
    if (pagePainted) return
    val webView = findWebView(findViewById<ViewGroup>(android.R.id.content))
    if (webView == null) {
      mainHandler.postDelayed({ waitPageReady() }, READY_POLL_MS)
      return
    }
    webView.evaluateJavascript("!!window.__figurovaReady") { value ->
      if (pagePainted) return@evaluateJavascript
      if (value == "true" || SystemClock.uptimeMillis() > readyDeadline) {
        pagePainted = true
        hideCreamCover()
      } else {
        mainHandler.postDelayed({ waitPageReady() }, READY_POLL_MS)
      }
    }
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

    /** 查「首帧画好了没」的间隔与兜底超时：超时也放行，绝不把启动画面永久压住 */
    const val READY_POLL_MS = 100L
    const val SPLASH_TIMEOUT_MS = 8000L

    /** 奶油遮罩淡出时长：只是交接给前端开屏层，要快 */
    const val COVER_FADE_MS = 160L
  }
}

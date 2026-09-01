package com.figurova.app.tts;

import android.speech.tts.TextToSpeech;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Locale;

/**
 * 极简 TTS 桥：对比 @capacitor-community/text-to-speech（其原生注册会导致安卓白屏）。
 * 关键差异：load() 不做任何 TTS 初始化，speak 时才懒创建，避免启动期副作用。
 */
@CapacitorPlugin(name = "FiTts")
public class FiTtsPlugin extends Plugin {

    private TextToSpeech tts;

    @Override
    public void load() {
        // 空实现：不在启动期初始化 TTS（text-to-speech 插件在这里 new TextToSpeech 导致白屏）
    }

    private void ensureTts() {
        if (tts == null) {
            tts = new TextToSpeech(getContext(), status -> {
                // 初始化回调：忽略（speak 时若未就绪会静默失败）
            });
        }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        String text = call.getString("text", "");
        float rate = call.getFloat("rate", 1.0f);
        if (text.isEmpty()) {
            call.reject("empty text");
            return;
        }
        ensureTts();
        try {
            tts.setLanguage(Locale.US);
            tts.setSpeechRate(rate);
            // QUEUE_FLUSH 清空队列再念，实现「切词打断上一段」
            tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "fiwords-tts");
            JSObject ret = new JSObject();
            ret.put("ok", true);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject(e.getLocalizedMessage());
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        if (tts != null) {
            tts.stop();
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) {
            tts.stop();
            tts.shutdown();
        }
    }
}

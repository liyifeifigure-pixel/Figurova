package com.figurova.app;

import com.getcapacitor.BridgeActivity;
import com.figurova.app.tts.FiTtsPlugin;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(android.os.Bundle savedInstanceState) {
        registerPlugin(FiTtsPlugin.class);
        super.onCreate(savedInstanceState);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            injectNavBarHeight();
        }
    }

    /** 获取系统导航栏高度，注入 CSS 变量 --vk-safe-bottom */
    private void injectNavBarHeight() {
        try {
            int resId = getResources().getIdentifier("navigation_bar_height", "dimen", "android");
            int navBarHeight = resId > 0 ? getResources().getDimensionPixelSize(resId) : 0;
            // 转换为 CSS px（dp → px 已由 getDimensionPixelSize 完成，WebView 用的是 CSS px = dp）
            float density = getResources().getDisplayMetrics().density;
            int cssPx = Math.round(navBarHeight / density);
            String js = "document.documentElement.style.setProperty('--vk-safe-bottom','" + cssPx + "px')";
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().evaluateJavascript(js, null);
            }
        } catch (Exception e) {
            // ignore
        }
    }
}

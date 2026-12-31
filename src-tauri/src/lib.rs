use std::borrow::Cow;
use std::path::{Component, Path, PathBuf};

use tauri::http::{header, Request, Response, StatusCode};
use tauri::{UriSchemeContext, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

/// 自定义协议名。Windows / Android 上会被映射成 `http://figurova.localhost/<path>`。
const WEB_SCHEME: &str = "figurova";
/// 运行时前端目录名，位于 exe 同级。
const WEB_DIR: &str = "web";

/// 磁盘上的前端目录：exe 同级 `web/`。存在时优先读它 —— 改完前端关窗重开即生效，不必重编 Rust。
/// 这里用 `std::env::current_exe()`，不用 `PathResolver::executable_dir()`：后者在本项目下返回 Err(UnknownPath)。
///
/// 只认和当前 exe 同版本号的 web/（version.txt 由构建脚本写入）：
/// 升级安装时安装目录里往往还留着旧版本的 web/，不校验就会让新版本继续跑旧前端，
/// 表现成「升级了但界面没变」。版本对不上、或旧目录压根没有 version.txt，就退回内嵌资源。
fn live_web_dir() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let dir = exe.parent()?.join(WEB_DIR);
    if !dir.is_dir() {
        return None;
    }
    let stamp = std::fs::read_to_string(dir.join("version.txt")).ok()?;
    (stamp.trim() == env!("CARGO_PKG_VERSION")).then_some(dir)
}

/// 把 URL 路径映射到 web/ 下的真实文件，越权路径（`..`、绝对路径）一律拒绝。
fn resolve_file(dir: &Path, url_path: &str) -> Option<PathBuf> {
    let rel = url_path.trim_start_matches('/');
    let rel = if rel.is_empty() { "index.html" } else { rel };
    let mut file = dir.to_path_buf();
    for part in Path::new(rel).components() {
        match part {
            Component::Normal(seg) => file.push(seg),
            Component::CurDir => {}
            _ => return None,
        }
    }
    file.is_file().then_some(file)
}

fn mime_of(path: &Path) -> &'static str {
    match path.extension().and_then(|e| e.to_str()).unwrap_or_default() {
        "html" => "text/html; charset=utf-8",
        "js" | "mjs" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "json" => "application/json; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "ico" => "image/x-icon",
        "wav" => "audio/wav",
        "woff" => "font/woff",
        "woff2" => "font/woff2",
        "ttf" => "font/ttf",
        "otf" => "font/otf",
        "wasm" => "application/wasm",
        _ => "application/octet-stream",
    }
}

fn reply(status: StatusCode, body: Cow<'static, [u8]>, mime: &str) -> Response<Cow<'static, [u8]>> {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, mime)
        .header(header::CACHE_CONTROL, "no-store")
        .body(body)
        .expect("static response is always valid")
}

/// 前端资源：先读磁盘 web/，读不到再回退到编译期打进 exe 的那份。
fn serve<R: tauri::Runtime>(
    ctx: &UriSchemeContext<'_, R>,
    req: Request<Vec<u8>>,
) -> Response<Cow<'static, [u8]>> {
    let url_path = req.uri().path();

    if let Some(dir) = live_web_dir() {
        if let Some(file) = resolve_file(&dir, url_path) {
            if let Ok(bytes) = std::fs::read(&file) {
                let mime = mime_of(&file);
                return reply(StatusCode::OK, Cow::Owned(bytes), mime);
            }
        }
    }

    let key = url_path.trim_start_matches('/');
    let key = if key.is_empty() { "index.html" } else { key };
    if let Some(asset) = ctx.app_handle().asset_resolver().get(key.to_string()) {
        return reply(StatusCode::OK, Cow::Owned(asset.bytes), &asset.mime_type);
    }

    reply(
        StatusCode::NOT_FOUND,
        Cow::Borrowed(&b"404 Not Found"[..]),
        "text/plain; charset=utf-8",
    )
}

/// 脚手架自检命令：第 6 步会被真正的原生能力（TTS / 取词浮窗 / 同步）替换。
#[tauri::command]
fn ping() -> String {
    "pong".to_string()
}

/// 首帧画完后由前端调用，把默认隐藏的主窗口显示出来。
/// 窗口之所以先藏，是因为 WebView2 在页面首帧前是一块白底，
/// 深色主题下会闪一下白。藏到前端画完再显示，闪白就彻底没了。
#[tauri::command]
fn show_main_window(window: WebviewWindow) {
    // 移动端窗口由系统创建且始终可见，show/set_focus 无意义。
    #[cfg(desktop)]
    {
        let _ = window.show();
        let _ = window.set_focus();
    }
    #[cfg(mobile)]
    let _ = window;
}

/// 前端入口。
/// dev 交给 Vite（保留热更新）；release 走自定义协议，从 exe 同级 web/ 读磁盘。
fn entry_url() -> WebviewUrl {
    if tauri::is_dev() {
        return WebviewUrl::App("index.html".into());
    }
    let url = if cfg!(windows) {
        format!("http://{WEB_SCHEME}.localhost/index.html")
    } else {
        format!("{WEB_SCHEME}://localhost/index.html")
    };
    WebviewUrl::External(url.parse().expect("protocol url is always valid"))
}

/// 开屏奶油色。WebView 在页面首帧前默认是一块白底，把窗口与 WebView 底色都设成它，
/// 任何一刻露出「底下那层」都是奶油色，不会白闪。与前端 splash.css、Android
/// values/colors.xml 里的 splash_bg 必须一致。
const SPLASH_BG: tauri::window::Color = tauri::window::Color(0xff, 0xf7, 0xee, 0xff);

/// 竖版构建由 build-portrait.cmd 在编译前设置 FIGUROVA_PORTRAIT=1 打开。
/// 用编译期常量而不是运行时判断：窗口尺寸必须在建窗之前就定下来。
/// 尺寸没写进 tauri.conf.json 的 app.windows，是因为声明式窗口无法表达
/// entry_url() 里 dev / release 两套地址的分支。
const PORTRAIT: bool = option_env!("FIGUROVA_PORTRAIT").is_some();

/// (默认宽, 默认高, 最小宽, 最小高, 标题)
fn window_geometry() -> (f64, f64, f64, f64, &'static str) {
    if PORTRAIT {
        // 竖版：接近手机比例，一屏能放下词卡、释义和四档判定按钮
        (460.0, 860.0, 380.0, 640.0, "Figurova Portrait · 单词打卡")
    } else {
        (1100.0, 760.0, 900.0, 600.0, "Figurova · 单词打卡")
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .register_uri_scheme_protocol(WEB_SCHEME, |ctx, req| serve(&ctx, req))
        .setup(|app| {
            // 桌面端才自建窗口（窗口尺寸 / 先藏后显 / 自定义入口 URL）。
            // 移动端由 Android 工程和系统创建 WebView，这里什么都不用做。
            #[cfg(desktop)]
            {
                let (width, height, min_width, min_height, title) = window_geometry();
                let window = WebviewWindowBuilder::new(app, "main", entry_url())
                    .title(title)
                    .inner_size(width, height)
                    .min_inner_size(min_width, min_height)
                    .center()
                    // 先藏后显：见 show_main_window 的说明
                    .visible(false)
                    .background_color(SPLASH_BG)
                    .build()?;

                // 兜底：前端若因故没能调用 show_main_window（脚本报错、命令缺失），
                // 3 秒后也把窗口显示出来，避免留下一个「看不见的窗口」。
                let fallback = window.clone();
                std::thread::spawn(move || {
                    std::thread::sleep(std::time::Duration::from_secs(3));
                    let _ = fallback.show();
                });
            }
            #[cfg(mobile)]
            {
                // 移动端同样必须有窗口实体：Tauri 只会按 tauri.conf.json 的
                // app.windows 建窗，而我们把 windows 留空了（桌面窗口在下面手工建）。
                // 不补这一步，Android 上 WebView 根本不会创建，表现为一直黑屏。
                // 尺寸由系统全屏决定，不传 title / inner_size —— 移动端的 builder
                // 也不提供这些方法。
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .background_color(SPLASH_BG)
                    .build()?;
            }

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![ping, show_main_window])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
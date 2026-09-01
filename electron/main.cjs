// Fiwords Electron 静态壳：仅加载前端构建产物（dist/index.html）。
// 所有逻辑（存储/算法/学习）都在前端 + IndexedDB 中运行，无需 Node 后端，
// 因此安卓端用 WebView 加载同一套前端即可复用。
// 查词窗口为独立无框 BrowserWindow（置顶、可拖到任意屏幕位置），由本进程管理。
const { app, BrowserWindow, Menu, ipcMain } = require("electron");
const path = require("path");
const fs = require("fs");
const { execFile, spawn } = require("child_process");
const http = require("http");
const os = require("os");

// ===================== 系统 TTS（常驻 PowerShell 进程） =====================
// 三条踩过的坑，改动前务必先读：
//  1) 渲染进程直接调用 window.speechSynthesis.speak() 在 Electron/Windows 下会挂起渲染进程，
//     所以发音一律由主进程完成，渲染进程不碰 speechSynthesis。
//  2) PowerShell 里 `New-Object System.Speech.Synthesis.SpeechSynthesizer` 会失败：
//     "Cannot find type ...: verify that the assembly containing this type is loaded"
//     （System.Speech 程序集默认不加载，需 Add-Type）。更糟的是 PowerShell 的 non-terminating error
//     **不会改变 exitCode**，execFile 回调收到 code=0，于是完全静默无声、无任何报错。
//     → 改用 SAPI COM（`SAPI.SPVoice`，系统自带，无需加载程序集）。
//  3) 每次发音新起一个 PowerShell 有约 600ms 冷启动，切词自动发音会明显迟滞。
//     → 改为常驻进程 + stdin 逐行喂词，实测首启 ~640ms、之后每次往返 ~100ms。
// 协议：每行 "<rate>|<text>"，rate 为 SAPI 语速整数(-10..10)。
// Speak flags = 3 (1=异步 | 2=先清空队列)，天然实现「切词打断上一段」。
const TTS_PS = [
  "$ErrorActionPreference='Stop'",
  "try { $v = New-Object -ComObject SAPI.SPVoice } catch { Write-Output 'FATAL'; exit 1 }",
  // 优先选英文语音：系统默认可能是中文语音，用中文引擎念英文会很怪
  "foreach ($t in $v.GetVoices()) { if ($t.GetDescription() -like '*English*') { $v.Voice = $t; break } }",
  "Write-Output 'READY'",
  "while ($true) {",
  "  $line = [Console]::In.ReadLine()",
  "  if ($null -eq $line) { break }",
  "  if ($line.Length -eq 0) { continue }",
  "  $i = $line.IndexOf('|')",
  "  if ($i -lt 0) { continue }",
  "  $r = 0",
  "  [void][int]::TryParse($line.Substring(0, $i), [ref]$r)",
  "  $txt = $line.Substring($i + 1)",
  "  if ($txt.Length -eq 0) { continue }",
  "  try { $v.Rate = $r; [void]$v.Speak($txt, 3) } catch { }",
  "}",
].join("\n");

let ttsProc = null; // 常驻 PowerShell 进程
let ttsReady = false; // 是否已收到 READY
let ttsPending = null; // 启动期间只保留最后一次请求，避免启动瞬间连念一串
let ttsFailures = 0; // 连续启动失败次数，超限后不再重试（防止每次点击都起进程）

function ttsSpawn() {
  if (ttsProc || ttsFailures >= 3) return;
  try {
    ttsProc = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", TTS_PS],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    );
  } catch {
    ttsProc = null;
    ttsFailures += 1;
    return;
  }
  ttsReady = false;

  let buf = "";
  ttsProc.stdout.on("data", (d) => {
    buf += d.toString();
    if (!ttsReady && buf.includes("READY")) {
      ttsReady = true;
      ttsFailures = 0;
      if (ttsPending) {
        const line = ttsPending;
        ttsPending = null;
        ttsWrite(line);
      }
    }
    if (buf.includes("FATAL")) ttsFailures = 3; // COM 不可用，直接放弃
    if (buf.length > 4096) buf = buf.slice(-256);
  });
  // stdin 断开等异常静默处理，避免打挂主进程
  ttsProc.stdin.on("error", () => {});
  ttsProc.on("error", () => {
    ttsProc = null;
    ttsReady = false;
    ttsFailures += 1;
  });
  ttsProc.on("exit", () => {
    // 进程意外退出：置空，下次发音自动重建
    if (!ttsReady) ttsFailures += 1;
    ttsProc = null;
    ttsReady = false;
  });
}

function ttsWrite(line) {
  if (!ttsProc || !ttsProc.stdin.writable) return false;
  try {
    ttsProc.stdin.write(line + "\n");
    return true;
  } catch {
    return false;
  }
}

/** 朗读（Windows 常驻 SAPI 进程）。返回是否已成功投递。 */
function ttsSpeakWin(text, rateInt) {
  ttsSpawn();
  if (!ttsProc) return false;
  const line = rateInt + "|" + text;
  if (!ttsReady) {
    ttsPending = line; // 只保留最后一个，切词过快时不排队积压
    return true;
  }
  if (!ttsWrite(line)) {
    // 管道已坏：重建后作为 pending 投递
    ttsProc = null;
    ttsReady = false;
    ttsSpawn();
    ttsPending = line;
  }
  return true;
}

function ttsKill() {
  if (!ttsProc) return;
  try {
    ttsProc.stdin.end();
  } catch {}
  try {
    ttsProc.kill();
  } catch {}
  ttsProc = null;
  ttsReady = false;
}

// 兼容两种布局：
//  - 开发：`electron .` 时 main.cjs 在 electron/，dist 在项目根（../dist）
//  - 封包：main.cjs 与 dist 同目录（./dist），或 resources/app/dist
function resolveIndexHtml() {
  const candidates = [
    path.join(__dirname, "dist", "index.html"),
    path.join(__dirname, "..", "dist", "index.html"),
    path.join(__dirname, "resources", "app", "dist", "index.html"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return candidates[0];
}

// 预加载脚本路径（主窗口与查词窗口共用）
function preloadPath() {
  return path.join(__dirname, "preload.cjs");
}

let lookupWin = null; // 查词浮窗（独立 BrowserWindow）
let pendingLookupWord = ""; // 下次传给查词窗口的初始词

function resolveIconPath() {
  const candidates = [
    path.join(__dirname, "dist", "favicon.png"),
    path.join(__dirname, "..", "dist", "favicon.png"),
    path.join(__dirname, "resources", "app", "dist", "favicon.png"),
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return null;
}

function createWindow() {
  const iconPath = resolveIconPath();
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#ffffff",
    ...(iconPath ? { icon: iconPath } : {}),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      preload: preloadPath(),
    },
  });

  win.loadFile(resolveIndexHtml());
}

// 打开或聚焦查词浮窗；word 为初始词（可空）
function openOrFocusLookup(word) {
  pendingLookupWord = word || "";
  if (lookupWin && !lookupWin.isDestroyed()) {
    lookupWin.focus();
    lookupWin.webContents.send("lookup:init", pendingLookupWord);
    return;
  }
  lookupWin = new BrowserWindow({
    width: 400,
    height: 560,
    minWidth: 320,
    minHeight: 360,
    frame: false, // 无框，标题栏靠 CSS -webkit-app-region 拖拽
    alwaysOnTop: true, // 像划词浮窗一样常驻最前
    show: false, // 页面渲染完成前不显示，避免先白底再闪出主题色
    backgroundColor: "#ffffff",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      preload: preloadPath(),
    },
  });
  // 窗口先隐藏，等渲染进程「主题背景已应用」后经 lookup:show 通知再显示，
  // 避免 ready-to-show（主题变量尚未异步注入）时先白底再闪出主题色。
  const tryShow = () => {
    if (lookupWin && !lookupWin.isDestroyed() && !lookupWin.isVisible()) lookupWin.show();
  };
  // 兜底：万一渲染进程通知未到，1s 后强制显示
  setTimeout(tryShow, 1000);
  // 加载同一套前端，走 #/lookup 路由（HashRouter）
  lookupWin.loadFile(resolveIndexHtml(), { hash: "lookup" });
  lookupWin.on("closed", () => {
    lookupWin = null;
  });
}

app.whenReady().then(() => {
  // 纯本地单词软件不需要通用的 File/Edit/View 菜单栏，隐藏之（macOS 保留系统菜单）。
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
  }
  createWindow();

  // 查词浮窗的 IPC
  ipcMain.on("lookup:open", (_e, word) => openOrFocusLookup(word));
  ipcMain.on("lookup:ready", () => {
    // 查词窗口页面已就绪，回传初始词
    if (lookupWin) lookupWin.webContents.send("lookup:init", pendingLookupWord);
  });
  ipcMain.on("lookup:close", () => {
    if (lookupWin) {
      lookupWin.close();
      lookupWin = null;
    }
  });
  ipcMain.on("lookup:show", () => {
    // 渲染进程主题背景已应用，显示查词窗口
    if (lookupWin && !lookupWin.isDestroyed() && !lookupWin.isVisible()) {
      lookupWin.show();
    }
  });

  // 发音：渲染进程请求主进程朗读（原理与三个坑详见文件顶部 TTS 段注释）。
  // 返回 { ok, reason }：此前一律 return null、失败无声也无痕，正是「没声音却查不出原因」的根源。
  let sayChild = null; // macOS 的 say 子进程
  ipcMain.handle("fiwords:speak", (_e, text, rate) => {
    try {
      if (typeof text !== "string") return { ok: false, reason: "bad-text" };
      const word = text.trim();
      if (!word) return { ok: false, reason: "empty" };
      if (/[㐀-䶿一-鿿豈-﫿]/.test(word)) return { ok: false, reason: "cjk-skipped" }; // 中文/日文等不念
      // 仅去掉会破坏 stdin 行协议的换行/制表符与控制字符，其余（含连字符、撇号等）原样保留。
      // 旧实现用白名单 [^a-zA-Z0-9 .,'-] 过滤，会把带重音符的词吃掉。
      const safe = word.replace(/[\r\n\t]+/g, " ").replace(/[\u0000-\u001f]/g, "").trim();
      if (!safe) return { ok: false, reason: "empty" };

      // 语速 0.5–2 → SAPI Rate，以 1 为中点线性对称映射到 -5..5
      const rt = Math.max(0.5, Math.min(2, Number(rate) || 1));
      const rateInt = Math.round(rt <= 1 ? (rt - 1) * 10 : (rt - 1) * 5);

      if (process.platform === "win32") {
        const ok = ttsSpeakWin(safe, rateInt);
        return { ok, reason: ok ? "" : "tts-unavailable" };
      }
      if (process.platform === "darwin") {
        if (sayChild && !sayChild.killed) {
          try { sayChild.kill(); } catch {}
        }
        const wpm = Math.round(175 * rt); // macOS say 语速用 words-per-minute，175 为常速
        sayChild = execFile("say", ["-r", String(wpm), safe], { windowsHide: true }, () => {
          sayChild = null;
        });
        return { ok: true, reason: "" };
      }
      return { ok: false, reason: "unsupported-platform" }; // Linux 等无系统 TTS，跳过
    } catch (err) {
      return { ok: false, reason: String((err && err.message) || err) };
    }
  });

  // ===================== 局域网同步服务 =====================
  let syncServer = null;
  let syncData = null;

  function getLocalIP() {
    const nets = os.networkInterfaces();
    for (const name of Object.keys(nets)) {
      for (const net of nets[name]) {
        if (net.family === "IPv4" && !net.internal) return net.address;
      }
    }
    return "127.0.0.1";
  }

  ipcMain.handle("fiwords:startSyncServer", (_e, data) => {
    if (syncServer) return { ok: true, url: syncServer.url };
    syncData = JSON.stringify(data);
    const ip = getLocalIP();
    const port = 8765;
    syncServer = http.createServer((req, res) => {
      res.setHeader("Access-Control-Allow-Origin", "*");
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      if (req.method === "OPTIONS") { res.writeHead(204); res.end(); return; }
      if (req.url === "/sync" || req.url === "/") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(syncData);
        return;
      }
      res.writeHead(404);
      res.end("404");
    });
    syncServer.url = `http://${ip}:${port}`;
    syncServer.listen(port, ip, () => {
      console.log("sync server on", syncServer.url);
    });
    return { ok: true, url: syncServer.url };
  });

  ipcMain.handle("fiwords:stopSyncServer", () => {
    if (syncServer) { syncServer.close(); syncServer = null; syncData = null; }
    return { ok: true };
  });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// 退出前收掉常驻 TTS 进程，避免残留 powershell.exe
app.on("will-quit", ttsKill);

app.on("window-all-closed", () => {
  ttsKill();
  if (process.platform !== "darwin") app.quit();
});

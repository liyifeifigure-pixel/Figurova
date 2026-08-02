// Fiwords Electron 静态壳：仅加载前端构建产物（dist/index.html）。
// 所有逻辑（存储/算法/学习）都在前端 + IndexedDB 中运行，无需 Node 后端，
// 因此安卓端用 WebView 加载同一套前端即可复用。
const { app, BrowserWindow, Menu } = require("electron");
const path = require("path");
const fs = require("fs");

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

function createWindow() {
  const win = new BrowserWindow({
    width: 1100,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    backgroundColor: "#ffffff",
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
    },
  });

  win.loadFile(resolveIndexHtml());
}

app.whenReady().then(() => {
  // 纯本地单词软件不需要通用的 File/Edit/View 菜单栏，隐藏之（macOS 保留系统菜单）。
  if (process.platform !== "darwin") {
    Menu.setApplicationMenu(null);
  }
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

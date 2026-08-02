// Fiwords Electron 静态壳：仅加载前端构建产物（dist/index.html）。
// 所有逻辑（存储/算法/学习）都在前端 + IndexedDB 中运行，无需 Node 后端，
// 因此安卓端用 WebView 加载同一套前端即可复用。
const { app, BrowserWindow } = require("electron");
const path = require("path");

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

  const file = path.join(__dirname, "..", "dist", "index.html");
  win.loadFile(file);
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

// 预加载脚本：在主进程与渲染进程之间暴露最小安全接口。
// 用于「查词浮窗」的开/关/传词，以及「发音」（主进程代渲染进程朗读，避免渲染进程 speechSynthesis 卡死）。
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("fiwords", {
  // 主窗口 → 主进程：请求打开（或聚焦）查词窗口
  openLookup: (word = "") => ipcRenderer.send("lookup:open", word),
  // 查词窗口 → 主进程：请求关闭自己
  closeSelf: () => ipcRenderer.send("lookup:close"),
  // 查词窗口 → 主进程：页面已就绪，可接收初始词
  notifyReady: () => ipcRenderer.send("lookup:ready"),
  // 查词窗口 → 主进程：主题背景已应用，可以显示窗口（避免先白底再闪出主题色）
  showSelf: () => ipcRenderer.send("lookup:show"),
  // 查词窗口 ← 主进程：收到初始词（由 openLookup / focus 时传入）
  // 注意：本文件是 CommonJS 纯 JS，禁止出现 TypeScript 类型注解，
  // 否则 preload 整体解析失败、window.fiwords 不会被注入（表现为查词窗打不开、发音不走主进程）。
  onLookupInit: (cb) => {
    const handler = (_e, word) => cb(word);
    ipcRenderer.on("lookup:init", handler);
    return () => ipcRenderer.removeListener("lookup:init", handler);
  },
  // 渲染进程 → 主进程：请求朗读（主进程经系统 TTS 异步朗读，不阻塞渲染进程）。
  // 返回 Promise<{ok, reason}>；调用方可忽略（内部已兜底，不会产生未处理拒绝）。
  speak: (text, rate) =>
    ipcRenderer.invoke("fiwords:speak", text, rate).catch((e) => ({
      ok: false,
      reason: String((e && e.message) || e),
    })),
  // 局域网同步：启动/停止本地 HTTP 服务器
  startSyncServer: (data) => ipcRenderer.invoke("fiwords:startSyncServer", data),
  stopSyncServer: () => ipcRenderer.invoke("fiwords:stopSyncServer"),
});

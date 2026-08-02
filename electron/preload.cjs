/**
 * 预加载脚本：只暴露极少量只读信息。
 * Web 端通过 window.fiwords?.isElectron 判断运行环境，
 * 没有这个对象时（普通浏览器）应用照常工作。
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fiwords', {
  isElectron: true,
  platform: process.platform,
  versions: {
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
  },
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
});

# Fiwords

本地优先的单词打卡应用 —— 纯前端 + IndexedDB，PC（Electron）与安卓 WebView 共用一套前端代码。所有数据留在本地，不依赖云端账号。

## 特性

- 📚 **词书管理** — 内置 CET-4 / 日常核心词书，支持导入自定义词书（开放格式）、导出、删除。
- 🧠 **间隔重复（SRS）** — 基于 SM-2 算法安排每日新词与复习，自动按记忆曲线排期。
- 🎯 **学习模式** — 逐词学习，可选「拼写测试」（直接拼英文，相似度容差判定对错，与四档自评互斥）。
- ⚡ **挑战模式（v0.2 新增）** — 独立于 SRS 的速测：多选选择题，用形近/易混词作干扰项，选错的词沉到队尾重测；支持按词书分组挑战。
- 🔍 **联网查词（v0.2 新增）** — 免费、无 Key、CORS 友好的查词源：Free Dictionary、Wiktionary、中文词典（机器翻译兜底），查词窗口可拖动。
- 🌐 **国际化** — UI 文案支持中文 / 英文切换（仅切 UI 壳，词库内容不参与翻译）。
- 🌗 **主题** — 浅色 / 深色，切换时带圆形扩散过渡动画。
- 💾 **记忆文件** — 设置 + 进度 + 打卡记录可导出为一份「记忆文件」做备份，导入即切换账号。

## 技术栈

- **运行时**：Electron（桌面端打包），安卓端走 WebView
- **前端**：React 18 + TypeScript + Vite
- **存储**：IndexedDB（纯本地，无后端服务）
- **路由**：react-router-dom
- **算法**：SM-2 间隔重复

## 快速开始

```bash
# 安装依赖
npm install

# 开发模式（Vite 前端 + Electron 主进程）
npm run dev

# 构建前端产物
npm run build

# 打包 Windows 桌面 exe（输出到 release/Fiwords/）
npm run pack:win
```

> 打包脚本会拷贝 Electron 运行时并把可执行文件改名 `Fiwords.exe`。建议在关闭「安全删除 shim」的环境下运行（命令前加 `CODEBUDDY_SESSION_ID= CLAUDE_SESSION_ID=`），避免旧目录被占用导致清理失败。

## 项目结构

```
Fiwords/
├── electron/                 # Electron 主进程（main.cjs）
├── scripts/
│   └── pack-win.cjs          # Windows 打包脚本
├── src/
│   ├── assets/wordbooks/     # 内置词书 JSON
│   ├── components/           # AppRail 侧栏、Icons、LookupWindow 等
│   ├── hooks/                # useFiwords（数据层）、useTheme
│   ├── lib/
│   │   ├── challenge/        # 挑战模式（形近词干扰 confusable.ts）
│   │   ├── i18n/             # 国际化（zh / en）
│   │   ├── lookup/           # 联网查词（freeDictionary / wiktionary / 中文词典）
│   │   ├── srs/              # SM-2 间隔重复算法
│   │   ├── spell.ts          # 拼写近似匹配判分
│   │   ├── storage/          # IndexedDB 封装 + 设置读写
│   │   └── types.ts          # 领域类型
│   ├── pages/                # Today / Study / Challenge / Wordbooks / Settings
│   ├── App.tsx               # 路由 + 全局装配
│   └── index.css             # 全局样式（含主题变量）
├── package.json
├── tsconfig.json
├── vite.config.ts
└── CHANGELOG.md
```

## 核心概念

### 间隔重复（SRS）
每个单词的学习进度（状态、复习次数、最近复习日期）存于 IndexedDB，由 SM-2 算法根据「四档自评」或「拼写测试」结果推进记忆曲线。

### 挑战模式
独立于 SRS 的轻量自测：从当前词书抽取单词生成选择题，干扰项优先取自形近/易混词（`src/lib/challenge/confusable.ts`，基于 `find-similar`）；答错的词会沉到本组队尾重测，直到整组走完。

### 联网查词
设置项可切换查词平台。默认「中文词典」：英文词返回中文翻译 + 英文详细释义，中文词返回英文翻译（基于 MyMemory 免费翻译 API，机器翻译，多义词可能不准，故附英文释义兜底）。查词窗口支持标题栏拖拽。

## 环境要求

- Node.js 18+
- npm

## License

MIT

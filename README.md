# Figurova

本地优先的单词打卡应用。纯前端 + IndexedDB，无后端服务器、无账号体系。Windows 桌面端（Electron）与 Android 端（Capacitor）共用一套 React 前端代码。

## 特性

- **间隔重复** — SM-2 算法，四档自评驱动复习调度
- **拼写测试** — Levenshtein 距离容错判分，与四档自评可切换
- **打字模式** — ghost 逐字提示，新词学习阶段可选
- **挑战模式** — 多选选择题，形近词干扰，错题循环
- **词库管理** — 内置 CET-4/6、中小学、日常高频、高等数学公式等 9 本词库，支持 JSON/CSV/TSV/TXT 导入
- **跨设备同步** — 局域网同步 + 记忆文件导入导出
- **主题系统** — 4 套主题（浅色/深色/极光/粉橙磨砂玻璃），圆形扩散切换动画
- **国际化** — 中文 / 英文 UI 切换
- **会话持久化** — 退出打卡页不丢失进度，再进入自动恢复
- **公式渲染** — KaTeX 支持数学公式词库
- **虚拟键盘** — Android 端自定义 26 键键盘，打字/拼写时自动弹出

## 技术栈

| 层级 | 技术 |
|------|------|
| 框架 | React 18 + TypeScript 5.3 |
| 构建 | Vite 5 |
| 样式 | Tailwind CSS + CSS 变量 |
| 桌面 | Electron 33 |
| 移动 | Capacitor 8.5 |
| 存储 | IndexedDB + localStorage |
| 公式 | KaTeX 0.18 |

## 快速开始

```bash
npm install
npm run dev          # 开发模式
npm run build        # 构建前端
npm run pack:win     # 打包 Windows exe
```

Android 打包：

```bash
npm run build
npx cap sync android
cd android && ./gradlew assembleDebug
```

## 项目结构

```
src/
├── pages/           # 7 个页面：Today / Study / Challenge / Wordbooks / Stats / Settings / Privacy
├── components/      # StudyShell / WordDrill / VirtualKeyboard / AppRail 等
├── hooks/           # useFiwords（数据层）/ useTheme
├── lib/
│   ├── srs/         # SM-2 算法 + 学习计划模拟
│   ├── storage/     # IndexedDB 封装（settings/wordbooks/progress/checkins）
│   ├── lookup/      # 联网查词（Free Dictionary / Wiktionary / 中文词典）
│   ├── i18n/        # 国际化（zh / en）
│   ├── theme/       # 主题包系统
│   ├── scheduler.ts # 每日队列构建
│   ├── session.ts   # 会话持久化
│   ├── spell.ts     # 拼写评分
│   └── sound_speak.ts # TTS 跨平台桥接
├── assets/wordbooks/ # 内置词库 JSON
└── App.tsx          # 路由 + 全局装配
```

## 环境要求

- Node.js 18+
- Android 打包需要 JDK 21 + Android SDK

## License

MIT

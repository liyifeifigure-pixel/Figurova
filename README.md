# Figurova · 单词打卡

本地优先的单词打卡应用：记忆曲线排期、三段式新词学习、到期拼写复习，支持桌面（Windows）与 Android，两端共用一套前端。

[English](README.en.md) · [下载 Beta.14](https://github.com/liyifeifigure-pixel/Figurova/releases/tag/v2.0.0-beta.14)

## 下载与安装

到 [Releases](https://github.com/liyifeifigure-pixel/Figurova/releases/tag/v2.0.0-beta.14) 下载公开测试版：

| 平台 | 文件 | 说明 |
| --- | --- | --- |
| Android | `Figurova_<版本>_arm64-v8a.apk` | Android 7.0（minSdk 24）及以上；直接安装即覆盖升级，无需先卸载 |
| Windows | `Figurova_<版本>_x64-setup.exe` | Windows 安装包，竖版窗口 460×860 |

- 桌面版与手机版界面一致，都是竖版布局
- 数据完全存在本机，卸载或换机前可先「设置 → 数据备份 → 导出」

## 功能

- **记忆曲线排期**：间隔 1/3/7/14/30/60/120/240 天，按到期日与每日上限组队列；当天的计划落库，中途退出再进不会重新洗牌
- **新词三段式**：选释义 → 看词打字 → 拼写测试（拼错回到打字循环，可重试）
- **到期复习**：只考拼写，拼对通过、拼错记一次忘记
- **词库**：内置小学/初中/高中/CET4/CET6/日常核心/俄语 CET4、CET6；支持导入 JSON / CSV / TSV / TXT，支持导出
- **挑战模式**：按释义组题，题库分组落库，进度可续
- **统计**：今日概览、打卡热力图（自适应 4–52 周）、连续打卡
- **主题**：浅色 / 深色 / 跟随系统，另有两套主题包（极光、粉橙）；切换时从点击处圆形扩散过渡
- **朗读**：桌面走系统语音合成，Android 走原生 TTS
- **数据**：全部本地 IndexedDB，无账号、无联网；支持全量备份与恢复

## 本地开发

需要 Node.js 20+、Rust（MSVC 工具链）、以及 Tauri 2 的开发依赖。

```bash
npm install
npm run dev          # 只跑前端，浏览器预览（竖版会套手机框）
npm run tauri:dev    # 跑完整桌面应用
```

## 构建

### Windows 安装包

```bat
build.cmd
```

产物：`src-tauri/target/release/bundle/nsis/Figurova_<版本>_x64-setup.exe`

### Android APK

需要 JDK 21、Android SDK（platform 36）、NDK、Rust 的 `aarch64-linux-android` target。

```bat
build-apk.cmd
```

> 必须以管理员身份运行：tauri-cli 会把编译出的 `.so` 符号链接进 `jniLibs`，普通权限会报
> `Creation symbolic link is not allowed for this system`。

产物：`src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release.apk`

首次构建前需初始化 Android 工程并配置签名：

```bash
npm run tauri android init
# 在 src-tauri/gen/android/keystore.properties 里填 keystore 路径与口令
```

## 技术栈

- **壳**：Tauri 2（桌面 WebView2 / Android WebView）
- **前端**：React 18、TypeScript、Vite 5、Tailwind CSS 3、zustand、React Router（HashRouter）
- **存储**：IndexedDB（`figurova` 库，6 个 store：settings / wordbooks / progress / checkins / plans / challengeGroups）
- **调度**：自研 scheduler（stage + 固定间隔表）
- **动画**：frame-reveal（按钮框扩散成整页）、theme-reveal（主题圆形扩散）

## 目录结构

```
src/                  前端
  app/                外壳、页面模板、布局常量
  pages/              今日 / 词库 / 统计 / 挑战 / 设置
  pages/study/        选释义、打字、拼写、复习四个阶段
  lib/                存储、词库解析、调度、工具
  modules/            frame-reveal、theme-reveal、scheduler
  stores/             zustand（study / wordbooks / ui）
src-tauri/            桌面与 Android 壳
  src/lib.rs          窗口、自定义协议、web/ 热更新
  gen/android/        Android 工程（含 MainActivity）
public/wordbooks/     内置词库
```

## 版本与发布

- 版本号遵循语义化版本，测试期使用 `-beta.N` 后缀
- Android `versionCode` = `2000000 + 距 2026-01-01 的分钟数`，每次出包严格递增，保证可直接覆盖安装
- 桌面版 `web/version.txt` 与 exe 版本不一致时，运行时忽略磁盘上的旧前端，改读内嵌资源

## 隐私

不收集数据、不联网、没有账号体系。词库、学习进度、打卡记录全部保存在本机。

## 许可证

[MIT](LICENSE)

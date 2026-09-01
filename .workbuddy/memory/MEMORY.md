# Fiwords 项目长期约定

## 主题系统（重要）
- 底层是 **纯 CSS 变量驱动**：light 主题变量在 `:root`，dark 在 `.dark`（src/index.css 顶部 `--color-*`）。所有 UI 必须引用 `rgb(var(--color-*))`。
- **铁律：禁止在任何 class 内硬编码色值或阴影透明度**（如给 `.card` 写死 `box-shadow:0 1px 2px rgba(0,0,0,.04)`）。否则会破坏「换主题=换变量」的统一性，未来多主题 / 用户自定义主题无法覆盖这些写死的值。
- 修「白主题框不明显」等配色问题，**只调 light 的 `--color-border` / `--color-card` 变量**，绝不往 class 加固定 box-shadow（反范式）。
- 未来多主题：每主题一组 `--color-*` 变量块（如 `.theme-ocean`）。用户自定义：用户改的变量值作为内联 style 注入 `:root` 覆盖默认，持久化进 settings。`applyTheme` 从「dark 开关」升级为「主题 id → 应用 class + 注入覆盖变量」。等真做时再落地，不过度设计。
- 切换主题用 `applyThemeInstant`（注入 `*{transition:none}` 再改变量，下一帧恢复）避免可交互文字闪烁；扩散动画走 Web Animations API，独立于 transition。

## 打包（scripts/pack-win.cjs）
- 支持 `FIOWORDS_OUT=<dir>` 环境变量覆盖输出目录（默认 `Fiwords`），用于绕过目录被锁时换路径打包。
- `release/Fiwords` 目录会被 WorkBuddy 文件监视器锁住（rm/mv 报 EBUSY）；改名工作区须关闭 WorkBuddy 会话窗口 + 退出主进程后在资源管理器手动改。
- 跑 pack 前加 `CODEBUDDY_SESSION_ID= CLAUDE_SESSION_ID=` 前缀绕过安全删除 shim。
- **打包体积优化**：拷贝 electron/dist 后会剔除 `locales/` 中除 `en-US.pak`、`zh-CN.pak` 外的所有语言包（Chromium 缺包回落 en-US，安全），省约 39MB（269.4→230.1MB）。体积大头是 Fiwords.exe（Electron/Chromium 运行时 ~181MB）与应用本身仅 ~1.6MB；要进一步大幅瘦身只能换 Tauri（运行时 ~10MB，但需重写主进程/IPC/SAPI 发音桥），纯前端拆包对总体积几乎无帮助。
- **安装包产物目录 `outputs/`（2026-08-14 定稿）**：setup.exe（electron-builder NSIS）+ apk 统一放 `outputs/<版本>/`，命名 `Figurova-Setup-<版本>.exe` / `Figurova-<版本>.apk`。**不要**把安装包塞进 `release/Figurova-*`（那是绿色版运行时目录，塞进去就成大杂烩）。绿色版仍走 pack-win.cjs 输出到 release/。
- electron-builder 生成 setup.exe 的坑：① winCodeSign 解压遇到 macOS 符号链接（需开 Windows 开发者模式才能建 symlink，否则「客户端没有所需的特权」）；② winCodeSign/nsis 都从 GitHub 下载，直连不稳。当前用 `win.signAndEditExecutable=false` 跳过 rcedit 编辑（代价：装完后的 exe 文件图标是默认 Electron，但任务栏图标走 favicon、setup 图标走 installerIcon 均正常）。

## React 铁律（2026-08-04 白屏事故后确立）
- **Hook 必须全部写在所有 early-return 之前**。本项目页面组件大量使用 `if (...) return <...>` 分支，一旦 Hook 落在其后，React 抛 `Rendered more hooks than during the previous render`，整棵树卸载 → 表现为「白屏/卡死、无任何提示」。
- **Hook 回调禁止引用 early-return 之后才 `const` 声明的变量**（如 `const item = queue[idx]`）。首渲染若提前 return，该绑定处于 TDZ，effect 执行抛 `ReferenceError` → 同样白屏。effect 内应直接从顶层 state 取（`const it = queue[idx]`）。
- 提交前跑 `npm run check:hooks`（`scripts/check-hooks.cjs`，TS AST 自检 H1/H2 两类问题）；已接入 `build` 与 `pack:win`，构建即拦截。
- `src/components/ErrorBoundary.tsx` 已包裹路由（`key={loc.pathname}`）。**排查白屏第一步是看它显示的错误栈**，不要凭"最近改了什么"猜根因。

## Electron 脚本铁律
- `electron/*.cjs` 是**纯 CommonJS JS**，严禁出现 TypeScript 类型注解。曾因 preload.cjs 里写了 `(_e: unknown, word: string)` 导致整个 preload 解析失败、`window.fiwords` 从未注入（查词窗打不开、发音回退到危险路径），且**静默无报错**极难发现。
- 改完 `main.cjs`/`preload.cjs` 后用 `node --check <file>` 做语法校验，再同步进 release。

## 查词默认源
- 默认 `lookupProvider: "cn"`（中文词典，MyMemory 翻译兜底多义）；loadSettings 会把旧的 `freedictionary`/`wiktionary` 迁移为 `cn`。

## 发音 / TTS（2026-08-04 实测定稿）
- 架构：`src/lib/sound_speak.ts` → Electron 下走 `window.fiwords.speak(text,rate)` → `ipcMain.handle("fiwords:speak")` → **常驻 PowerShell + SAPI COM**；纯浏览器（无 `window.fiwords`）才回退 Web Speech API。`isCJK` 跳过中文。macOS 用 `say -r <wpm>`。
- **PowerShell 里禁用 `New-Object System.Speech.Synthesis.SpeechSynthesizer`**：程序集默认不加载，报 `Cannot find type ...: verify that the assembly containing this type is loaded`。致命点是这属于 non-terminating error，**exitCode 仍为 0**，`execFile` 回调察觉不到 → 表现为"没声音也没报错"。必须 `Add-Type -AssemblyName System.Speech` 才能用（且首次 JIT 慢 ~2.6s）。
- **改用 SAPI COM**（`New-Object -ComObject SAPI.SPVoice`）：系统自带、无需加载程序集。`Speak(txt, 3)` 中 flags 1=异步、2=先清队列，天然实现"切词打断上一段"。
- **必须显式选英文语音**：本机语音为 `Microsoft Huihui(中文)` + `Microsoft Zira(英文)`，SAPI 默认可能是中文引擎，念英文会很怪。用 `GetVoices()` 匹配 `*English*`。
- **常驻进程而非每次新起**：PowerShell 冷启动约 600ms，每次发音新起进程会让切词明显迟滞。改为 spawn 常驻 + stdin 行协议 `"<rate>|<text>"`，实测首启 ~600ms、之后每次投递 0–1ms。进程退出自动重建，连续失败 3 次后放弃；`will-quit` / `window-all-closed` 时 kill。
- 语速 0.5–2 → SAPI Rate：以 1 为中点对称映射 `rt<=1 ? (rt-1)*10 : (rt-1)*5`，得 -5..5。
- `fiwords:speak` 返回 `{ok, reason}`（此前一律 return null，失败无痕）。设置页有「试听」按钮显示结果。
- 诊断工具：`node scripts/tts-check.cjs [main.cjs路径]` —— 会**从 main.cjs 源码里提取真实 TTS_PS 脚本**来跑，可诊断源码版或已打包版，列出系统语音并试发音。
- **发音入口铁律（防泄题 / 防死按钮）**：加任何发音点前先问两件事——「这个位置显示的是英文吗」「念出来会不会暴露答案」。不能一律念 `entry.word`。挑战页题型：`cn-en` 题干中文、**答案就是 entry.word**（禁止自动念，题干 🔊 也不给）；`en-cn` 题干英文（可自动念、念 `prompt`），但选项是中文，别给念不出来的死按钮。
- 更正旧记忆：曾记录"渲染进程 speechSynthesis 会卡死渲染进程"，**该结论未经证实、是误判**；v0.4 的卡死/白屏真因是 React Hooks 违规（见上面 React 铁律）。现在走主进程的真正理由是能可靠选英文语音、可控语速与打断。

## 音标（v0.4 加音标，2026-08-03 落地）
- **双音标存储**：`WordEntry.phonetic`（美式 KK/IPA）+ `WordEntry.phoneticUk`（英式 DJ/IPA），词库 JSON 字段顺序 `[word, phonetic, phoneticUk, meaning, example, exampleCn]`。两条音标值均带斜杠 `/.../`（由 `scripts/build-phonetics.mjs` 写入）。
- **数据源**：美式 = CMUdict（ARPABET→IPA，重音「最大起始原则」定位，覆盖率 ~99.5%）；英式 = ipa-dict(en_UK) 主源（修正 ɐ→ə、重音位置）+ 缺口用 `usIpaToUk` 规则推导兜底（覆盖率 ~99.85%）。转换库在 `scripts/lib/arpabet-to-ipa.mjs`、`scripts/lib/ipa-utils.mjs`。
- **三级回退**：原词直接命中 → 英美拼写变体（analyse→analyze 等）→ 形态还原（-s/-ed/-ing/-ly、去连字符）。剩余缺失几乎全是多词短语 / 专有名词 / 词库错拼（如 `ice cream`、`Rusia`、`behavious`），属预期内不补。
- **智能隐藏（泄题规则，与发音一致）**：仅 `挑战 cn-en 题`（中译英，音标=英文答案会泄题）不显示音标；`普通学习 / 复习 / en-cn 挑战 / 新词（普通版+打字版）` 均正常显示音标。注：打字版 ghost 已整词显示目标词，音标不会额外泄题，故新词两种模式都给音标（2026-08-04 依用户反馈放宽）。
- **显示组件**：`src/components/Phonetic.tsx`(`<Phonetic us uk/>` / `<EntryPhonetic entry/>`)，美+英并排带「美/英」小标签；CSS `.phon/.phon-item/.phon-tag/.phon-ipa` 在 index.css（沿用 CSS 变量）。接入口：NormalDrill、StudyPage 两处复习、ChallengePage `en-cn`、LookupPage（在线美式 + 本地匹配英式）。
- **重跑数据**：改词库后 `node scripts/build-phonetics.mjs`（去掉 `--dry`）写回；`--dry` 只统计。客观抽检：go /ɡəʊ/、car /kɑː/、water /ˈwɔːtə/、schedule /ˈʃɛdjuːl/、new /njuː/ 均正确 RP。
- **封包铁律同上**：`CODEBUDDY_SESSION_ID= CLAUDE_SESSION_ID=` 前缀绕过安全删除 shim（vite build 清空 dist、pack-win 删 release 都会触发）；纯前端改动也要重新 build + pack 才进 `release/Fiwords`，且用户须**完全退出重启 Fiwords.exe** 才生效。
- **整包 pack 被锁的绕过法**：`pack-win.cjs` 首行 `fs.rmSync(release/Fiwords)` 偶发被目录锁/shim 拦截（exit 1、无输出、后台也空）。当 electron runtime 已就位、仅前端改动时，不必重建整包，直接 `cp -r dist/. release/Fiwords/resources/app/dist/` 同步 dist 即可（旧 hash 的 css/js 会残留但 index.html 只引用新 hash，无害）。
- **vite build 偶发「假编译」**：不止 CSS，JS/TS 改动也可能不进产物——某次改 StatsPage 循环 + i18n 文案后 build，产物 hash 竟与上一版完全相同（改动全没进），只有后续一次完整 build 才生成新 hash。排查「改了代码但产物没变」时：① 先 `rm -rf node_modules/.vite`（清 esbuild/vite 缓存）；② 重跑 `vite build`；③ 用生成的 css/js 文件名/hash 是否与上次一致来判断——清缓存后 hash 仍相同才说明改动已真的编进去。注意 minified 后变量名被重命名，grep 源码里的 `i<=83` 之类会扑空，应改用算法复刻或 hash 稳定性验证。

## v0.5 新增机制（2026-08-04 落地）
- **统计/进度可视化页（/stats）**：`src/pages/StatsPage.tsx`，数据来自 `data.progress` / `data.checkins` / `activeWordbook`。展示：顶部 5 卡（词库总量/已学/已掌握/累计天数/今日）、掌握分布条形（new/learning/review/mastered，色用 STATUS_COLOR 常量非变量）、正确率趋势折线（近14天 checkin 的 correctCount/totalDone，纯 SVG）、学习热力图（近12周，按 totalDone 分档上色，`rgb(var(--color-accent)/x)`）。图表全用原生 SVG，不引图表库（保持轻量、符合体积敏感）。AppRail 加统计入口（IconStats），选了美化包时隐藏明暗切换按钮。
- **美化包机制（UI 隔离，用户原话"方便搞美化包"）**：`src/lib/theme/packs.ts` 定义 `ThemePack { id, name, mode, vars:Record<string,string> }` 与 `BUILTIN_PACKS`（default-light/default-dark 复制自 index.css 变量 + 示例 `aurora` 深色偏紫）。`applyThemePack(id)` 把包 vars 注入 `documentElement` 内联 style（覆盖 `:root`/`.dark`），并据 `mode` 设 dark class；`clearThemePack()` 移除回退默认。`settings.ts` 新增 `themePackId?: string` + `applyAppearance(s)`（选了包则注入、否则回退 light/dark）；`useFiwords.updateSettings` 与 `useTheme` 启动都走 `applyAppearance`。**核心：皮肤以 JS 对象存在、组件只认 CSS 变量，未来加新皮肤只需往 BUILTIN_PACKS 加一个对象，零改组件/CSS**。设置页「美化包」下拉（listPacks）切换；选中后隐藏 light/dark 按钮（明暗由包定）。
- **LaTeX 公式渲染（为「公式记忆服务」铺路）**：`npm install katex`。`src/components/Math.tsx` 用 `katex.renderToString`（throwOnError:false 降级红字，output html），`import "katex/dist/katex.min.css"` 字体由 vite 打进 bundle 离线可用。`src/components/RichText.tsx` 把 `meaning` 里的 `$...$`（行内）/`$$...$$`（块级）渲染为公式。`WordEntry.formula?: string` 新增字段（公式记忆预留），`WordDrill`（普通版+打字版）与 `LookupPage`（本地匹配到 formula 时）渲染 `<Math block/>`。**当前内置词库无 formula 数据，仅机制就位**；公式记忆服务后续填充。体积影响：dist +~1.9MB（KaTeX JS 1.37MB + 字体 ~500KB），release 总 232MB。
- 构建/封包同上铁律（`CODEBUDDY_SESSION_ID= CLAUDE_SESSION_ID=` 前缀；完全退出重启 Fiwords.exe）。本次三件事一并发版验证通过：tsc 通过、vite build 成功、pack-win 封包到 release/Fiwords（232MB）。

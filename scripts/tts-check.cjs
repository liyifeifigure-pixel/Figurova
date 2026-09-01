// Fiwords 发音（系统 TTS）诊断工具
//
// 关键点：本脚本**直接从 electron/main.cjs 中提取真实的 TTS_PS 脚本字符串**来运行，
// 因此验证的是即将打包进应用的那段代码本身，而不是另写一份"看起来一样"的副本。
//
// 用法： node scripts/tts-check.cjs
//
// 背景（曾踩过的坑）：
//   PowerShell 中 `New-Object System.Speech.Synthesis.SpeechSynthesizer` 会因程序集未加载而失败，
//   且该错误是 non-terminating error —— exitCode 仍为 0，调用方完全察觉不到，表现为"没声音也没报错"。
//   故改用 SAPI COM，并通过本脚本做可见的验证。
const fs = require("fs");
const path = require("path");
const { spawn, execFile } = require("child_process");

// 默认诊断源码版 electron/main.cjs；可传入路径改为诊断已打包的版本，例如：
//   node scripts/tts-check.cjs release/Fiwords/resources/app/main.cjs
const MAIN = process.argv[2]
  ? path.resolve(process.cwd(), process.argv[2])
  : path.resolve(__dirname, "..", "electron", "main.cjs");

function extractTtsPs() {
  const src = fs.readFileSync(MAIN, "utf8");
  const m = src.match(/const TTS_PS = (\[[\s\S]*?\]\.join\("\\n"\));/);
  if (!m) throw new Error("未能在 electron/main.cjs 中找到 TTS_PS 定义");
  // eslint-disable-next-line no-eval
  const val = eval(m[1]);
  if (typeof val !== "string" || !val.includes("SAPI.SPVoice")) {
    throw new Error("提取到的 TTS_PS 不合预期（未使用 SAPI.SPVoice）");
  }
  return val;
}

function listVoices() {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        "$v=New-Object -ComObject SAPI.SPVoice; foreach($t in $v.GetVoices()){ Write-Output $t.GetDescription() }",
      ],
      { windowsHide: true, timeout: 15000 },
      (err, stdout) => {
        resolve(
          String(stdout || "")
            .split("\n")
            .map((s) => s.trim())
            .filter(Boolean),
        );
      },
    );
  });
}

(async () => {
  console.log("Fiwords 发音诊断\n" + "=".repeat(56));

  if (process.platform !== "win32") {
    console.log(`当前平台 ${process.platform}，本工具仅诊断 Windows SAPI。`);
    return;
  }

  // 1) 系统语音
  const voices = await listVoices();
  console.log("\n[1] 系统可用语音：");
  if (voices.length === 0) {
    console.log("  (无) → 系统未安装任何 TTS 语音，应用将无声。");
  } else {
    voices.forEach((v) => console.log("  - " + v));
  }
  const en = voices.filter((v) => /English/i.test(v));
  console.log(
    en.length > 0
      ? `  → 英文语音 OK：${en[0]}`
      : "  → ⚠ 未发现英文语音，英文单词会用非英文引擎朗读（发音会很怪）。",
  );

  // 2) 用 main.cjs 里的真实脚本启动常驻进程
  const TTS_PS = extractTtsPs();
  console.log(`\n[2] 已从 electron/main.cjs 提取 TTS_PS（${TTS_PS.length} 字符），启动常驻进程…`);

  const child = spawn(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", TTS_PS],
    { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] },
  );

  let out = "";
  let stderrSeen = "";
  child.stdout.on("data", (d) => (out += d.toString()));
  child.stderr.on("data", (d) => (stderrSeen += d.toString()));

  const t0 = Date.now();
  const ready = await new Promise((resolve) => {
    const timer = setInterval(() => {
      if (out.includes("READY")) {
        clearInterval(timer);
        resolve(true);
      } else if (out.includes("FATAL") || Date.now() - t0 > 15000) {
        clearInterval(timer);
        resolve(false);
      }
    }, 50);
  });

  if (!ready) {
    console.log(`  ✗ 启动失败（${Date.now() - t0}ms）`);
    if (stderrSeen) console.log("  stderr: " + stderrSeen.split("\n").slice(0, 5).join("\n          "));
    child.kill();
    process.exitCode = 1;
    return;
  }
  console.log(`  ✓ 常驻进程就绪，耗时 ${Date.now() - t0}ms`);

  // 3) 逐个语速发音（人耳可听）
  console.log("\n[3] 发音测试（请注意听）：");
  const cases = [
    { rate: 0, text: "hello, this is Fiwords" },
    { rate: -5, text: "slow speech" },
    { rate: 5, text: "fast speech" },
  ];
  for (const c of cases) {
    const s = Date.now();
    child.stdin.write(`${c.rate}|${c.text}\n`);
    console.log(`  -> rate=${c.rate} "${c.text}"  (投递 ${Date.now() - s}ms)`);
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 2200)); // 留出发声时间
  }

  if (stderrSeen.trim()) {
    console.log("\n[!] 常驻进程 stderr（可能影响发音）：");
    console.log("  " + stderrSeen.trim().split("\n").slice(0, 6).join("\n  "));
  }

  child.stdin.end();
  setTimeout(() => child.kill(), 300);

  console.log("\n" + "=".repeat(56));
  console.log("若上面三句都听到了声音，则应用内发音链路（主进程侧）正常。");
  console.log("若听不到：检查系统音量/输出设备，或系统缺少英文语音。");
})();

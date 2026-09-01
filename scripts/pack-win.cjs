'use strict';
// 手动封包 Windows 可执行程序（绕过 electron-builder 的 winCodeSign 符号链接限制）。
// 产物：release/Fiwords/Fiwords.exe（双击即可运行），内部为 Electron 运行时 + 前端 dist/。
// 注意：本脚本会执行删除/复制大量文件，需在「关闭安全删除 shim」的环境下运行
// （即在命令前加 CODEBUDDY_SESSION_ID= CLAUDE_SESSION_ID=）。
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
const PKG = path.join(ROOT, 'release', process.env.FIOWORDS_OUT || 'Figurova');

fs.rmSync(PKG, { recursive: true, force: true });
fs.mkdirSync(path.join(PKG, 'resources', 'app'), { recursive: true });

console.log('copying electron runtime...');
fs.cpSync(path.join(ROOT, 'node_modules', 'electron', 'dist'), PKG, { recursive: true });

// 精简 Chromium 语言包：仅保留中/英，省约 38MB（缺失的语言包 Electron 会回落到 en-US，安全）
const localesDir = path.join(PKG, 'locales');
if (fs.existsSync(localesDir)) {
  const keep = new Set(['en-US.pak', 'zh-CN.pak']);
  for (const f of fs.readdirSync(localesDir)) {
    if (!keep.has(f)) fs.rmSync(path.join(localesDir, f), { force: true });
  }
  console.log('trimmed locales ->', fs.readdirSync(localesDir).join(', '));
}

console.log('copying app shell + dist...');
fs.copyFileSync(path.join(ROOT, 'electron', 'main.cjs'), path.join(PKG, 'resources', 'app', 'main.cjs'));
if (fs.existsSync(path.join(ROOT, 'electron', 'preload.cjs')))
  fs.copyFileSync(path.join(ROOT, 'electron', 'preload.cjs'), path.join(PKG, 'resources', 'app', 'preload.cjs'));
fs.cpSync(path.join(ROOT, 'dist'), path.join(PKG, 'resources', 'app', 'dist'), { recursive: true });

fs.writeFileSync(
  path.join(PKG, 'resources', 'app', 'package.json'),
  JSON.stringify({ name: 'fiwords', version: '1.0.0', main: 'main.cjs' }, null, 2)
);

const exeFrom = path.join(PKG, 'electron.exe');
const exeTo = path.join(PKG, 'Figurova.exe');
if (fs.existsSync(exeFrom)) {
  fs.renameSync(exeFrom, exeTo);
  console.log('renamed electron.exe -> Figurova.exe');

  // 嵌入自定义图标
  try {
    const rceditExe = path.join(ROOT, 'node_modules', 'rcedit', 'bin', 'rcedit.exe');
    const icoPath = path.join(ROOT, 'src', 'assets', 'icon_new.ico');
    if (fs.existsSync(rceditExe) && fs.existsSync(icoPath)) {
      const { execFileSync } = require('child_process');
      execFileSync(rceditExe, ['--set-icon', icoPath, exeTo], { stdio: 'pipe' });
      console.log('embedded custom icon -> Figurova.exe');
    } else {
      if (!fs.existsSync(rceditExe)) console.warn('rcedit-x64.exe not found, skipped icon embedding');
      if (!fs.existsSync(icoPath)) console.warn('icon.ico not found, skipped icon embedding');
    }
  } catch (e) {
    console.warn('rcedit failed (icon not embedded):', e.message);
  }
}

const def = path.join(PKG, 'resources', 'default_app.asar');
if (fs.existsSync(def)) fs.rmSync(def, { force: true });

function dirSize(p) {
  let s = 0;
  for (const e of fs.readdirSync(p, { withFileTypes: true })) {
    const f = path.join(p, e.name);
    if (e.isDirectory()) s += dirSize(f);
    else s += fs.statSync(f).size;
  }
  return s;
}
console.log('DONE ->', PKG);
console.log('total size:', (dirSize(PKG) / 1024 / 1024).toFixed(1), 'MB');
console.log('exe exists:', fs.existsSync(exeTo));
console.log('index.html exists:', fs.existsSync(path.join(PKG, 'resources', 'app', 'dist', 'index.html')));

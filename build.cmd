@echo off
REM Release build: standalone exe + NSIS installer, then sync frontend into web/.
REM Portrait is the only release layout: the desktop build uses a 460x860 window too.
call "D:\Material\Environment\.toolchain\rust\env.cmd"
set "FIGUROVA_PORTRAIT=1"
set "VITE_LAYOUT=portrait"
set "TAURI_BUNDLER_TOOLS_GITHUB_MIRROR=https://gh-proxy.com/"
call npm run tauri:build || exit /b 1
robocopy "dist" "src-tauri\target\release\web" /MIR /NJH /NJS /NDL /NP >nul
REM Version stamp: lib.rs only trusts a web/ folder matching the exe version,
REM so a stale folder left in an install dir can never win after an upgrade.
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set "APPVER=%%v"
> "src-tauri\target\release\web\version.txt" echo %APPVER%
echo.
echo Done: src-tauri\target\release\figurova.exe  (portrait 460x860)

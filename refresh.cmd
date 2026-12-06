@echo off
REM Frontend-only refresh: rebuild, then mirror dist into web/ next to the exe.
REM Portrait is the only release layout, so the refresh must set it too.
call "D:\Material\Environment\.toolchain\rust\env.cmd"
set "VITE_LAYOUT=portrait"
call npm run build || exit /b 1
robocopy "dist" "src-tauri\target\release\web" /MIR /NJH /NJS /NDL /NP >nul
REM Keep the version stamp in sync, otherwise the exe ignores this web/ folder.
for /f "delims=" %%v in ('node -p "require('./package.json').version"') do set "APPVER=%%v"
> "src-tauri\target\release\web\version.txt" echo %APPVER%
echo.
echo Frontend synced to src-tauri\target\release\web (portrait). Reopen Figurova to see changes.

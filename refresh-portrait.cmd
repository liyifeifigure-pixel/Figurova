@echo off
cd /d "%~dp0"
REM Portrait frontend-only refresh: rebuild with the portrait switch, then mirror dist into both web\ copies.
REM No Rust recompile needed - the exe reads its own web\ next to it at runtime.
call "D:\Material\Environment\.toolchain\rust\env.cmd"
set "VITE_LAYOUT=portrait"
call npm run build || exit /b 1
robocopy "dist" "src-tauri\target-portrait\release\web" /MIR /NJH /NJS /NDL /NP >nul
robocopy "dist" "src-tauri\target\release\portrait\web" /MIR /NJH /NJS /NDL /NP >nul
echo.
echo Portrait frontend synced. Close and reopen Figurova Portrait to see changes.
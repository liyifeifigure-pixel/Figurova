@echo off
cd /d "%~dp0"
REM Portrait release: same source as landscape, only VITE_LAYOUT / FIGUROVA_PORTRAIT differ.
REM An isolated cargo target dir (target-portrait) keeps the landscape release (target\release) untouched.
call "D:\Material\Environment\.toolchain\rust\env.cmd"
set "FIGUROVA_PORTRAIT=1"
set "VITE_LAYOUT=portrait"
set "CARGO_TARGET_DIR=%~dp0src-tauri\target-portrait"
set "TAURI_BUNDLER_TOOLS_GITHUB_MIRROR=https://gh-proxy.com/"
call npm run tauri:build -- --config src-tauri/tauri.portrait.conf.json --no-bundle || exit /b 1
REM Two web\ copies so the exe works from either location: the raw cargo output and the named release folder.
robocopy "dist" "src-tauri\target-portrait\release\web" /MIR /NJH /NJS /NDL /NP >nul
robocopy "dist" "src-tauri\target\release\portrait\web" /MIR /NJH /NJS /NDL /NP >nul
copy /y "src-tauri\target-portrait\release\figurova.exe" "src-tauri\target\release\portrait\Figurova Portrait.exe" >nul
echo.
echo Done. Portrait release:
echo   src-tauri\target\release\portrait\Figurova Portrait.exe   (recommended)
echo   src-tauri\target-portrait\release\figurova.exe             (raw cargo output)
echo Each exe reads its own web\ next to it - keep the folder together.
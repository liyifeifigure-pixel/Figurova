@echo off
setlocal
set "RUSTUP_HOME=D:\Material\Environment\.toolchain\rust\rustup"
set "CARGO_HOME=D:\Material\Environment\.toolchain\rust\cargo"
set "RUSTUP_DIST_SERVER=https://rsproxy.cn"
set "PATH=%CARGO_HOME%\bin;%PATH%"
set "ANDROID_HOME=D:\Material\Environment\.toolchain\android-sdk"
set "ANDROID_SDK_ROOT=%ANDROID_HOME%"
set "NDK_HOME=%ANDROID_HOME%\ndk\28.2.13676358"
set "ANDROID_NDK_HOME=%NDK_HOME%"
set "JAVA_HOME=D:\Material\Environment\.toolchain\jdk21"
set "PATH=%JAVA_HOME%\bin;%ANDROID_HOME%\platform-tools;%PATH%"
REM Portrait layout is a build-time flag (src/app/layout.ts). Without it the
REM bundle falls back to the landscape layout.
set "VITE_LAYOUT=portrait"
cd /d D:\Project\Figurova
REM Run as administrator: tauri-cli symlinks the .so into jniLibs.
call npx tauri android build --apk --target aarch64 > "D:\Project\Figurova\build-apk.log" 2>&1
echo EXIT=%errorlevel%>> "D:\Project\Figurova\build-apk.log"

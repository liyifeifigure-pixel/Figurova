import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // 使用相对路径，便于 Electron(loadFile) 与静态托管直接打开
  base: "./",
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 5173,
    allowedHosts: true,
  },
  css: {
    preprocessorOptions: {
      less: {
        javascriptEnabled: true,
      },
    },
  },
});

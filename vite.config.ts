import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import UnoCSS from "unocss/vite";

/** 从配套油猴脚本头部的 @version 单一真相源自动读取最新版本号 */
function readBridgeScriptVersion(): string {
  try {
    const scriptPath = fileURLToPath(
      new URL("./public/meow-bili-bridge.user.js", import.meta.url),
    );
    const content = fs.readFileSync(scriptPath, "utf8");
    const match = content.match(/^\/\/\s*@version\s+(\S+)/m);
    return match ? match[1].trim() : "";
  } catch {
    return "";
  }
}

/**
 * 油猴桥接脚本仅通过 GreasyFork / GitHub 分发：
 * 生产构建产物中不再附带 meow-bili-bridge.user.js，站点不提供本地直装入口。
 * （源文件仍保留在 public/ 中，作为 GitHub 与 GreasyFork 的同步源。）
 */
function stripBridgeScriptFromDist(): Plugin {
  return {
    name: "strip-bridge-userscript-from-dist",
    apply: "build",
    closeBundle() {
      try {
        const target = fileURLToPath(
          new URL("./dist/meow-bili-bridge.user.js", import.meta.url),
        );
        if (fs.existsSync(target)) fs.rmSync(target);
      } catch {
        // 忽略清理异常
      }
    },
  };
}

export default defineConfig({
  plugins: [vue(), UnoCSS(), stripBridgeScriptFromDist()],
  define: {
    __BRIDGE_LATEST_VERSION__: JSON.stringify(readBridgeScriptVersion()),
  },
  server: {
    port: 5174,
    host: "localhost",
  },
  build: {
    target: "esnext",
    outDir: "dist",
    sourcemap: false,
  },
});

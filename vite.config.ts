import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import UnoCSS from "unocss/vite";

export default defineConfig({
  plugins: [vue(), UnoCSS()],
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

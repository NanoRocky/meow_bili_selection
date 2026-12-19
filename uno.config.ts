import { defineConfig, presetWind3 } from "unocss";

export default defineConfig({
  presets: [
    presetWind3({
      dark: "class",
    }),
  ],
  shortcuts: {
    "bento-card":
      "bg-white/95 dark:bg-[#151d2e]/95 border border-[#dce6f5] dark:border-[#24314a] rounded-[24px] shadow-[0_12px_32px_-16px_rgba(36,68,125,0.12),0_2px_8px_-2px_rgba(36,68,125,0.05)] dark:shadow-[0_16px_38px_-18px_rgba(0,0,0,0.55)] transition-all duration-300",
    "bento-tile":
      "rounded-2xl bg-[#f5f8fe] dark:bg-[#1b253a]/85 border border-[#e3ecf9] dark:border-[#293855]/90 transition-colors",
    "bento-input":
      "w-full px-4 py-2.5 bg-[#f6f9fe] dark:bg-[#101726]/90 border border-[#dce6f5] dark:border-[#293855] rounded-2xl text-slate-800 dark:text-slate-100 placeholder-slate-400 focus:bg-white dark:focus:bg-[#162033] focus:outline-none focus:ring-3 focus:ring-[#fb7299]/25 focus:border-[#fb7299] transition-all",
    "btn-bili":
      "px-5 py-2.5 bg-gradient-to-r from-[#fb7299] via-[#f46b9a] to-[#7c7cf6] hover:brightness-105 text-white font-semibold rounded-2xl shadow-[0_10px_24px_-10px_rgba(251,114,153,0.6)] active:scale-98 transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
    "btn-sky":
      "px-5 py-2.5 bg-gradient-to-r from-[#38bdf8] via-[#4f8ff7] to-[#7c7cf6] hover:brightness-105 text-white font-semibold rounded-2xl shadow-[0_10px_24px_-10px_rgba(79,143,247,0.55)] active:scale-98 transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
    "btn-ghost":
      "px-3.5 py-2 hover:bg-[#eaf1fc] dark:hover:bg-white/8 rounded-2xl text-slate-600 dark:text-slate-300 transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
  },
});

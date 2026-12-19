<script setup lang="ts">
/**
 * 本地无 Referer 加载 B 站用户头像组件
 * - 统一附带 referrerpolicy="no-referrer" 绕过 i0.hdslb.com 防盗链，完全由用户本机浏览器拉取，不经过服务器；
 * - 头像为空或加载失败时优雅降级为柔和莫兰迪色首字徽章。
 */
import { ref, computed, watch } from "vue";

const props = withDefaults(
  defineProps<{
    src?: string;
    name: string;
    uid?: string;
    sizeClass?: string;
  }>(),
  {
    src: "",
    uid: "",
    sizeClass: "w-10 h-10 text-xs",
  },
);

const failed = ref(false);

watch(
  () => props.src,
  () => {
    failed.value = false;
  },
);

const showImage = computed(() => Boolean(props.src && !failed.value));

const fallbackInitial = computed(() => {
  const cleaned = props.name.trim();
  return cleaned ? cleaned.slice(0, 1).toUpperCase() : "喵";
});

const PASTEL_GRADS = [
  "from-[#fb7299] to-[#ff9ebc]",
  "from-[#4f8ff7] to-[#7c7cf6]",
  "from-[#38bdf8] to-[#6366f1]",
  "from-[#f59e0b] to-[#fb7185]",
  "from-[#34d399] to-[#38bdf8]",
  "from-[#a78bfa] to-[#f472b6]",
];

const gradientClass = computed(() => {
  const seedStr = props.uid || props.name || "0";
  let hash = 0;
  for (let i = 0; i < seedStr.length; i++) {
    hash = (hash * 31 + seedStr.charCodeAt(i)) >>> 0;
  }
  return PASTEL_GRADS[hash % PASTEL_GRADS.length];
});
</script>

<template>
  <div
    class="rounded-full overflow-hidden shrink-0 select-none flex items-center justify-center font-bold text-white shadow-sm ring-2 ring-white/80 dark:ring-[#1f2c44]"
    :class="[
      sizeClass,
      showImage
        ? 'bg-slate-200 dark:bg-slate-700'
        : `bg-gradient-to-br ${gradientClass}`,
    ]"
  >
    <img
      v-if="showImage"
      :src="src"
      :alt="name"
      loading="lazy"
      decoding="async"
      referrerpolicy="no-referrer"
      class="w-full h-full object-cover"
      @error="failed = true"
    />
    <span v-else>{{ fallbackInitial }}</span>
  </div>
</template>

<script setup lang="ts">
/**
 * ============================================================================
 * 过滤结果审核弹窗 (FilteredReviewModal)
 * ============================================================================
 * - 完整列出本机过滤条件筛除的全部用户（头像 + 昵称 + UID + 淘汰原因标签）；
 * - 同步展示命中「过滤免去条件（舰长 / 粉丝团）」而被直接保留的名单，透明可查；
 * - 若本次结果命中了本地 24 小时缓存，提供一键「重新载入」忽略全部缓存重新拉取；
 * - 支持「确认进入正式抽选」或「取消返回修改参数」。
 */
import { ref, computed, watch } from "vue";
import {
  Filter,
  CheckCircle2,
  X,
  Search,
  AlertTriangle,
  Sparkles,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
  Database,
} from "@lucide/vue";
import type {
  ExemptedEntry,
  FilteredOutEntry,
  WinnerCountRule,
} from "../types/lottery";
import UserAvatar from "./UserAvatar.vue";

const props = defineProps<{
  open: boolean;
  totalBeforeFilter: number;
  passedCount: number;
  winnerCount: number;
  winnerRule: WinnerCountRule;
  filteredOut: FilteredOutEntry[];
  exempted: ExemptedEntry[];
  warnings: string[];
  usedCache: boolean;
  isDemoMode?: boolean;
}>();

const emit = defineEmits<{
  confirm: [];
  cancel: [];
  reload: [];
}>();

const keyword = ref("");
const activeTab = ref<"filtered" | "exempted">("filtered");

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      keyword.value = "";
      activeTab.value = "filtered";
    }
  },
);

const visibleFiltered = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return props.filteredOut;
  return props.filteredOut.filter(
    (entry) =>
      entry.user.uname.toLowerCase().includes(q) ||
      entry.user.uid.includes(q) ||
      entry.reasons.some((r) => r.toLowerCase().includes(q)),
  );
});

const visibleExempted = computed(() => {
  const q = keyword.value.trim().toLowerCase();
  if (!q) return props.exempted;
  return props.exempted.filter(
    (entry) =>
      entry.user.uname.toLowerCase().includes(q) ||
      entry.user.uid.includes(q) ||
      entry.reason.toLowerCase().includes(q),
  );
});

const ratioFormulaHint = computed(() => {
  if (props.winnerRule.mode === "fixed") {
    return `固定抽选 ${props.winnerRule.fixedCount} 人`;
  }
  return `每满 ${props.winnerRule.ratioStep} 人 +${props.winnerRule.ratioAdd} 人（保底 ${props.winnerRule.ratioMin} 人）`;
});
</script>

<template>
  <teleport to="body">
    <transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
        @click.self="emit('cancel')"
      >
        <div
          class="bento-card w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden"
        >
          <!-- 顶部标题 -->
          <div
            class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
          >
            <div class="flex items-center gap-3 min-w-0">
              <div
                class="w-10 h-10 rounded-2xl bg-[#fdebf1] dark:bg-[#fb7299]/18 text-[#fb7299] flex items-center justify-center shrink-0"
              >
                <Filter class="w-5 h-5" />
              </div>
              <div class="min-w-0">
                <h2
                  class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                >
                  过滤审核确认
                </h2>
                <p
                  class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
                >
                  请核对被过滤条件筛除的用户清单；点击「取消」可随时返回调整规则
                </p>
              </div>
            </div>
            <button
              type="button"
              @click="emit('cancel')"
              class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
              aria-label="关闭"
            >
              <X class="w-4 h-4" />
            </button>
          </div>

          <!-- 核心统计看板 -->
          <div class="px-6 pt-4 pb-3 space-y-3">
            <!-- 使用本地缓存提示条 + 一键重新载入按钮 -->
            <div
              v-if="usedCache && !isDemoMode"
              class="rounded-2xl px-3.5 py-2.5 bg-sky-50/90 dark:bg-sky-500/12 border border-sky-200/80 dark:border-sky-500/30 flex items-center justify-between gap-3 flex-wrap"
            >
              <div
                class="flex items-center gap-2 text-xs text-sky-700 dark:text-sky-300"
              >
                <Database class="w-3.5 h-3.5 shrink-0" />
                <span>
                  本次部分或全部数据读取自本地 24
                  小时缓存，如需最新实时数据可一键重新载入
                </span>
              </div>
              <button
                type="button"
                @click="emit('reload')"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-[#172338] text-[#2e5ec4] dark:text-sky-300 border border-sky-200 dark:border-sky-500/40 hover:border-[#4f8ff7] transition-all cursor-pointer shrink-0"
              >
                <RefreshCw class="w-3.5 h-3.5" />
                <span>重新载入（忽略全部缓存）</span>
              </button>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div class="bento-tile p-3 text-center">
                <div class="text-[11px] text-slate-500 dark:text-slate-400">
                  满足参与要求
                </div>
                <div
                  class="text-xl font-extrabold text-slate-800 dark:text-slate-100 mt-0.5 tabular-nums"
                >
                  {{ totalBeforeFilter }}
                </div>
              </div>
              <div
                class="rounded-2xl p-3 text-center bg-rose-50/90 dark:bg-rose-500/12 border border-rose-200/80 dark:border-rose-500/25"
              >
                <div class="text-[11px] text-rose-600 dark:text-rose-300">
                  本次筛除人数
                </div>
                <div
                  class="text-xl font-extrabold text-rose-600 dark:text-rose-300 mt-0.5 tabular-nums"
                >
                  {{ filteredOut.length }}
                </div>
              </div>
              <div
                class="rounded-2xl p-3 text-center bg-emerald-50/90 dark:bg-emerald-500/12 border border-emerald-200/80 dark:border-emerald-500/25"
              >
                <div class="text-[11px] text-emerald-700 dark:text-emerald-300">
                  有效入池人数
                </div>
                <div
                  class="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 mt-0.5 tabular-nums"
                >
                  {{ passedCount }}
                </div>
                <div
                  v-if="exempted.length > 0"
                  class="text-[10px] text-emerald-600/90 dark:text-emerald-300/80 truncate mt-0.5"
                >
                  含免去保留 {{ exempted.length }} 人
                </div>
              </div>
              <div
                class="rounded-2xl p-3 text-center bg-[#fdebf1]/90 dark:bg-[#fb7299]/14 border border-[#fac6d7] dark:border-[#fb7299]/30"
              >
                <div class="text-[11px] text-[#e0527b] dark:text-[#ff98b6]">
                  最终抽选名额
                </div>
                <div
                  class="text-xl font-extrabold text-[#e0527b] dark:text-[#ff98b6] mt-0.5 tabular-nums"
                >
                  {{ winnerCount }}
                </div>
                <div
                  class="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                >
                  {{ ratioFormulaHint }}
                </div>
              </div>
            </div>

            <!-- 透明提示条 -->
            <div
              v-if="warnings.length > 0"
              class="rounded-2xl bg-amber-50/90 dark:bg-amber-500/12 border border-amber-200/90 dark:border-amber-500/30 p-3 text-xs text-amber-800 dark:text-amber-200 space-y-1"
            >
              <div class="font-semibold flex items-center gap-1.5">
                <AlertTriangle class="w-3.5 h-3.5 shrink-0" />
                <span>本次拉取与过滤备注</span>
              </div>
              <ul
                class="list-disc list-inside space-y-0.5 text-[11px] opacity-90"
              >
                <li v-for="(w, i) in warnings" :key="i">{{ w }}</li>
              </ul>
            </div>

            <!-- 视图切换（被筛除清单 / 免去保留清单）与搜索框 -->
            <div
              v-if="filteredOut.length > 0 || exempted.length > 0"
              class="flex items-center justify-between gap-3 pt-1 flex-wrap"
            >
              <div
                class="inline-flex items-center gap-1 p-1 rounded-2xl bg-[#f1f5fb] dark:bg-[#101726]"
              >
                <button
                  type="button"
                  @click="activeTab = 'filtered'"
                  class="px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer"
                  :class="
                    activeTab === 'filtered'
                      ? 'bg-white dark:bg-[#1e2a42] text-rose-600 dark:text-rose-300 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  "
                >
                  被筛除用户（{{ filteredOut.length }}）
                </button>
                <button
                  v-if="exempted.length > 0"
                  type="button"
                  @click="activeTab = 'exempted'"
                  class="px-3 py-1 rounded-xl text-xs font-bold transition-all cursor-pointer inline-flex items-center gap-1"
                  :class="
                    activeTab === 'exempted'
                      ? 'bg-white dark:bg-[#1e2a42] text-emerald-600 dark:text-emerald-300 shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  "
                >
                  <ShieldCheck class="w-3.5 h-3.5" />
                  <span>免去保留（{{ exempted.length }}）</span>
                </button>
              </div>

              <div class="relative w-56">
                <Search
                  class="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  v-model="keyword"
                  type="text"
                  placeholder="搜索昵称 / UID / 原因"
                  class="bento-input pl-8 py-1.5 text-xs"
                />
              </div>
            </div>
          </div>

          <!-- 列表区域 -->
          <div class="flex-1 overflow-y-auto px-6 pb-4">
            <!-- Tab 1：被筛除清单 -->
            <template v-if="activeTab === 'filtered'">
              <div
                v-if="filteredOut.length === 0"
                class="py-10 text-center bento-tile flex flex-col items-center gap-2"
              >
                <CheckCircle2 class="w-9 h-9 text-emerald-500" />
                <p
                  class="text-sm font-semibold text-slate-700 dark:text-slate-200"
                >
                  没有用户被过滤条件筛除喵~
                </p>
                <p class="text-xs text-slate-500 dark:text-slate-400">
                  全部 {{ passedCount }} 位参与者均符合过滤标准{{
                    exempted.length > 0
                      ? `（其中 ${exempted.length} 位触发免去条件直接保留）`
                      : ""
                  }}，可以直接进入抽选舞台！
                </p>
              </div>

              <div
                v-else-if="visibleFiltered.length === 0"
                class="py-8 text-center text-xs text-slate-400"
              >
                未找到匹配「{{ keyword }}」的被筛除用户
              </div>

              <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  v-for="entry in visibleFiltered"
                  :key="entry.user.uid"
                  class="bento-tile p-3 flex items-center gap-3 hover:border-rose-300 dark:hover:border-rose-500/40"
                >
                  <UserAvatar
                    :src="entry.user.avatar"
                    :name="entry.user.uname"
                    :uid="entry.user.uid"
                    size-class="w-11 h-11 text-sm"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"
                      >
                        {{ entry.user.uname }}
                      </span>
                      <a
                        v-if="!isDemoMode && /^\d+$/.test(entry.user.uid)"
                        :href="`https://space.bilibili.com/${entry.user.uid}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-slate-400 hover:text-[#4f8ff7] shrink-0"
                        title="打开 B 站主页"
                      >
                        <ExternalLink class="w-3 h-3" />
                      </a>
                    </div>
                    <div
                      class="text-[10px] font-mono text-slate-400 dark:text-slate-500"
                    >
                      UID {{ entry.user.uid }}
                    </div>
                    <div class="flex flex-wrap gap-1 mt-1.5">
                      <span
                        v-for="(reason, idx) in entry.reasons"
                        :key="idx"
                        class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-rose-100/90 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300"
                      >
                        {{ reason }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- Tab 2：免去条件保留清单 -->
            <template v-else>
              <div
                v-if="visibleExempted.length === 0"
                class="py-8 text-center text-xs text-slate-400"
              >
                未找到匹配「{{ keyword }}」的免去保留用户
              </div>
              <div v-else class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div
                  v-for="entry in visibleExempted"
                  :key="entry.user.uid"
                  class="bento-tile p-3 flex items-center gap-3 border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/35 dark:bg-emerald-500/8"
                >
                  <UserAvatar
                    :src="entry.user.avatar"
                    :name="entry.user.uname"
                    :uid="entry.user.uid"
                    size-class="w-11 h-11 text-sm"
                  />
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span
                        class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"
                      >
                        {{ entry.user.uname }}
                      </span>
                      <a
                        v-if="!isDemoMode && /^\d+$/.test(entry.user.uid)"
                        :href="`https://space.bilibili.com/${entry.user.uid}`"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="text-slate-400 hover:text-[#4f8ff7] shrink-0"
                        title="打开 B 站主页"
                      >
                        <ExternalLink class="w-3 h-3" />
                      </a>
                    </div>
                    <div
                      class="text-[10px] font-mono text-slate-400 dark:text-slate-500"
                    >
                      UID {{ entry.user.uid }}
                    </div>
                    <div class="flex flex-wrap gap-1 mt-1.5">
                      <span
                        class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-100/90 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300"
                      >
                        {{ entry.reason }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </template>
          </div>

          <!-- 底部操作栏 -->
          <div
            class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-between gap-3 flex-wrap"
          >
            <p
              v-if="passedCount === 0"
              class="text-xs font-medium text-rose-500"
            >
              当前有效入池人数为 0，请点击「取消」放宽参与要求或过滤条件。
            </p>
            <p v-else class="text-xs text-slate-500 dark:text-slate-400">
              确认后将带入
              <strong class="text-slate-700 dark:text-slate-200">{{
                passedCount
              }}</strong>
              位候选人，共抽选
              <strong class="text-[#fb7299]">{{ winnerCount }}</strong> 位幸运儿
            </p>
            <div class="flex items-center gap-2.5 ml-auto">
              <button
                type="button"
                @click="emit('cancel')"
                class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
              >
                取消 · 返回修改参数
              </button>
              <button
                type="button"
                :disabled="passedCount === 0 || winnerCount === 0"
                @click="emit('confirm')"
                class="btn-bili text-xs px-5 py-2.5"
              >
                <Sparkles class="w-4 h-4" />
                <span>确认 · 进入抽选舞台</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </transition>
  </teleport>
</template>

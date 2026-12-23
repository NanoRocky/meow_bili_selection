<script setup lang="ts">
/**
 * ============================================================================
 * 猫猫 B 站抽奖助手 · 主应用
 * ============================================================================
 * 【安全与功能架构】
 * - 生产域严格绑定 https://biliselection.nanorocky.top，前端与油猴插件采用
 *   ECDSA P-256 非对称验签 + 1 秒混淆时间戳 + 一次性 Nonce 防重放保护；
 * - 支持三种抽选模式：动态抽选 / 视频抽选（评论/弹幕/转发/点赞/关注/舰长/粉丝团）/ 全局抽选（舰长/粉丝团/粉丝）；
 * - 支持无感调用浏览器已登录 B 站 Cookie 开关或手动临时填写 Cookie，全部在本机直连执行；
 * - 完整保留：动态/固定人数、抽选粉丝团等级门槛、本地过滤 + 舰长/粉丝团免去条件、24 小时缓存与一键「重新载入」。
 */
import {
  ref,
  computed,
  watch,
  nextTick,
  onMounted,
  onBeforeUnmount,
} from "vue";
import {
  Sparkles,
  Sun,
  Moon,
  Link2,
  Users,
  MessageSquare,
  MessageCircle,
  Repeat2,
  ThumbsUp,
  Anchor,
  Heart,
  SlidersHorizontal,
  Trash2,
  Download,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  X,
  Loader2,
  RefreshCw,
  Play,
  Plug,
  Database,
  ShieldCheck,
  KeyRound,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Lock,
  Film,
  Globe,
  FileText,
  UserCheck,
  Settings2,
  Zap,
  Terminal,
  Copy,
  Check,
} from "@lucide/vue";
import type {
  BiliAuthStatus,
  BridgeFailureDecision,
  BridgeFailureHandler,
  BridgeFailureInfo,
  BridgeLogEvent,
  BridgeLogLevel,
  CandidateProfile,
  CollectProgressEvent,
  CollectResponsePayload,
  DynamicMeta,
  ExemptedEntry,
  FetchDimension,
  FilterConfig,
  FilteredOutEntry,
  LocalAuthConfig,
  LotterySourceMode,
  RequirementSelection,
  WinnerCountRule,
} from "./types/lottery";
import {
  applyLocalFilters,
  buildDemoDataset,
  buildIntersectionPool,
  computeWinnerCount,
  extractOpusId,
  extractVideoTarget,
  getAllNeededDimensions,
  getRequiredDimensions,
  hasActiveLocalFilters,
  normalizePositiveInt,
} from "./utils/opus";
import {
  clearAllLocalCache,
  findMissingDimensions,
  formatCacheRemaining,
  getCachedDynamic,
  getCachedUserMedalsMap,
  getCachedUserRelationsMap,
  mergeCachedDynamic,
  type CachedDynamicRecord,
} from "./utils/cache";
import {
  checkCandidateFollowsViaBridge,
  checkLocalBiliAuth,
  collectDynamicViaBridge,
  collectGlobalViaBridge,
  collectVideoViaBridge,
  enrichCandidatesLocally,
  getBiliBridge,
  getLatestBridgeLabel,
  isBridgeUpdateAvailable,
  isBridgeV3Ready,
  previewLocalEnrichPlan,
  syncMedalCacheIntoPayload,
  syncOwnerFollowersFastIntoPayload,
} from "./utils/api";
import {
  BRIDGE_AUTH_SCHEME,
  PRODUCTION_BRIDGE_ORIGIN,
  isAllowedBridgeOrigin,
} from "./utils/bridge-signer";
import FilteredReviewModal from "./components/FilteredReviewModal.vue";
import DrawStage from "./components/DrawStage.vue";
import UserAvatar from "./components/UserAvatar.vue";

// ===== 主题、域授权与安全桥接状态 =====
const currentYear = new Date().getFullYear();
const PROJECT_REPO_URL = "https://github.com/NanoRocky/meow_bili_selection";
const BRIDGE_GREASYFORK_URL = "https://greasyfork.org/zh-CN/scripts/611761";
const BRIDGE_GITHUB_RAW_URL =
  "https://github.com/NanoRocky/meow_bili_selection/raw/main/public/meow-bili-bridge.user.js";
const BRIDGE_GITHUB_BLOB_URL =
  "https://github.com/NanoRocky/meow_bili_selection/blob/main/public/meow-bili-bridge.user.js";
const isDark = ref(false);
const bridgeVersion = ref<string | null>(null);
const bridgeV3Ready = ref(false);
const bridgeUpdateAvailable = ref(false);
const latestBridgeLabel = getLatestBridgeLabel();
const currentOriginAllowed = ref(true);

const applyTheme = () => {
  document.documentElement.classList.toggle("dark", isDark.value);
};

const toggleTheme = () => {
  isDark.value = !isDark.value;
  try {
    localStorage.setItem("meow_bili_theme", isDark.value ? "dark" : "light");
  } catch {
    // 忽略
  }
  applyTheme();
};

const detectBridge = () => {
  const b = getBiliBridge();
  bridgeVersion.value = b ? b.version : null;
  bridgeV3Ready.value = isBridgeV3Ready(b);
  bridgeUpdateAvailable.value =
    bridgeV3Ready.value && isBridgeUpdateAvailable(b);
  if (typeof window !== "undefined") {
    currentOriginAllowed.value = isAllowedBridgeOrigin(window.location.origin);
  }
};

// ===== 本机 Cookie 凭证状态（绝不上传，手动输入仅留当前内存） =====
const useBrowserCookie = ref(false);
const manualCookie = ref("");
const showManualCookieText = ref(false);
const showCookieGuide = ref(false);
const isCheckingAuth = ref(false);
const authStatus = ref<BiliAuthStatus | null>(null);
const authCheckError = ref("");

const activeAuth = computed<LocalAuthConfig>(() => {
  if (useBrowserCookie.value) {
    return { mode: "browser" };
  }
  const manual = manualCookie.value.trim();
  if (manual) {
    return { mode: "manual", manualCookie: manual };
  }
  return { mode: "guest" };
});

const hasActiveCookie = computed(() => activeAuth.value.mode !== "guest");

const verifyLocalAuth = async () => {
  authCheckError.value = "";
  authStatus.value = null;
  if (!hasActiveCookie.value) return;
  if (!bridgeV3Ready.value) {
    authCheckError.value = bridgeVersion.value
      ? `当前油猴脚本为旧版（v${bridgeVersion.value}），请先点击顶部升级至 ${latestBridgeLabel}`
      : "尚未检测到配套安全油猴桥接脚本，请先安装并刷新页面";
    return;
  }
  isCheckingAuth.value = true;
  try {
    const status = await checkLocalBiliAuth(activeAuth.value);
    authStatus.value = status;
    if (!status.isLogin) {
      authCheckError.value =
        activeAuth.value.mode === "browser"
          ? "当前浏览器未检测到 bilibili.com 登录态，请先在新标签页登录 B 站后再点「重新检测」，或关闭开关改为手动粘贴 Cookie"
          : "手动填写的 Cookie 无效或已过期，请确认完整复制了包含 SESSDATA 的 Cookie 请求头";
    }
  } catch (err) {
    authCheckError.value =
      err instanceof Error ? err.message : "检测登录态失败";
  } finally {
    isCheckingAuth.value = false;
  }
};

watch(useBrowserCookie, (enabled) => {
  authStatus.value = null;
  authCheckError.value = "";
  if (enabled) {
    void verifyLocalAuth();
  }
});

watch(manualCookie, () => {
  if (!useBrowserCookie.value) {
    authStatus.value = null;
    authCheckError.value = "";
  }
});

onMounted(() => {
  try {
    const saved = localStorage.getItem("meow_bili_theme");
    if (saved === "dark" || saved === "light") {
      isDark.value = saved === "dark";
    } else {
      isDark.value = window.matchMedia("(prefers-color-scheme: dark)").matches;
    }
  } catch {
    isDark.value = false;
  }
  applyTheme();
  detectBridge();
  window.addEventListener("meow-bili-bridge-ready", detectBridge);
  window.setTimeout(detectBridge, 600);
});

onBeforeUnmount(() => {
  window.removeEventListener("meow-bili-bridge-ready", detectBridge);
});

// ===== 抽选模式与第 1 步目标输入 =====
const sourceMode = ref<LotterySourceMode>("dynamic");
const opusInput = ref("");
const videoInput = ref("");
const videoLinkedOpusInput = ref("");
const showVideoLinkedOpus = ref(false);

const parsedOpusId = computed(() => extractOpusId(opusInput.value));
const parsedVideo = computed(() => extractVideoTarget(videoInput.value));
const parsedVideoLinkedOpus = computed(() =>
  extractOpusId(videoLinkedOpusInput.value),
);

/** 当前模式对应的唯一缓存主键（全局模式自动绑定当前本机已登录账号） */
const currentTargetCacheKey = computed<string | null>(() => {
  if (sourceMode.value === "dynamic") {
    return parsedOpusId.value ? `dynamic:${parsedOpusId.value}` : null;
  }
  if (sourceMode.value === "video") {
    return parsedVideo.value ? parsedVideo.value.cacheKey : null;
  }
  return authStatus.value?.isLogin && authStatus.value.uid
    ? `global:${authStatus.value.uid}`
    : null;
});

/** 当前模式是否满足触发拉取的目标前置条件 */
const hasValidTargetForSubmit = computed(() => {
  if (sourceMode.value === "global") {
    return hasActiveCookie.value;
  }
  return Boolean(currentTargetCacheKey.value);
});

const cachedPreview = ref<CachedDynamicRecord | null>(null);

watch(currentTargetCacheKey, async (key) => {
  cachedPreview.value = key ? await getCachedDynamic(key) : null;
});

// ===== 第 2 步：抽选人数规则 =====
const winnerRule = ref<WinnerCountRule>({
  mode: "fixed",
  fixedCount: 3,
  ratioStep: 200,
  ratioAdd: 1,
  ratioMin: 1,
  ratioMax: 0,
});

// ===== 第 3 步：抽选参与要求 =====
const requirements = ref<RequirementSelection>({
  followers: true,
  followersMinDays: null,
  comments: false,
  danmaku: false,
  reposts: true,
  likes: false,
  guards: false,
  fansClub: false,
  fansClubMinLevel: null,
  fansClubRequireLighted: false,
  includeUpOwner: false,
});

// 切换模式时保证至少有一项适合当前模式的默认勾选，避免切到视频/全局后处于空选态
watch(sourceMode, (mode) => {
  errorBanner.value = "";
  const current = getRequiredDimensions(requirements.value, mode);
  if (current.length === 0) {
    if (mode === "global") {
      requirements.value.guards = true;
    } else if (mode === "video") {
      requirements.value.comments = true;
    } else {
      requirements.value.reposts = true;
    }
  }
});

// 硬联动：勾选「舰长」时自动取消勾选「粉丝团」并使其置灰不可选
watch(
  () => requirements.value.guards,
  (isGuardChecked) => {
    if (isGuardChecked) {
      requirements.value.fansClub = false;
      requirements.value.fansClubMinLevel = null;
      requirements.value.fansClubRequireLighted = false;
    }
  },
);

// ===== 第 4 步：本机过滤条件 + 免去条件 =====
const filters = ref<FilterConfig>({
  excludePureLotteryReposts: true,
  enableMinLevel: false,
  minLevel: 3,
  enableFollowingLimit: false,
  minFollowing: null,
  maxFollowing: 1500,
  enableFollowerLimit: false,
  minFollower: 5,
  maxFollower: null,
  exemptGuards: false,
  exemptFansClub: false,
  exemptFansClubMinLevel: null,
  exemptFansClubRequireLighted: false,
});

// 硬联动：过滤免去条件勾选「大航海舰长」时，自动取消并置灰「粉丝团」（舰长已包含）
watch(
  () => filters.value.exemptGuards,
  (isGuardExempt) => {
    if (isGuardExempt) {
      filters.value.exemptFansClub = false;
      filters.value.exemptFansClubMinLevel = null;
      filters.value.exemptFansClubRequireLighted = false;
    }
  },
);

const requiredDims = computed(() =>
  getRequiredDimensions(requirements.value, sourceMode.value),
);
const allNeededDims = computed(() =>
  getAllNeededDimensions(requirements.value, filters.value, sourceMode.value),
);

// ===== 第 6 步：高级设置（关注状态快速校验通道） =====
const fastFollowerCheck = ref(true);

/** 是否已经需要完整遍历粉丝列表（例如全局纯抽粉丝列表，或动态/视频仅单选关注 UP 主） */
const needsFullFollowersScan = computed(() => {
  const dims = requiredDims.value;
  return dims.length === 1 && dims[0] === "followers";
});

// 需要完整拉取粉丝列表时，自动关闭并置灰快速通道
watch(
  needsFullFollowersScan,
  (forcedFull) => {
    if (forcedFull) {
      fastFollowerCheck.value = false;
    }
  },
  { immediate: true },
);

const missingDimsHint = computed<FetchDimension[]>(() => {
  return findMissingDimensions(cachedPreview.value, allNeededDims.value, {
    allowPartialFollowers:
      fastFollowerCheck.value && !needsFullFollowersScan.value,
  });
});

const COOKIE_REQUIRED_DIMS: readonly FetchDimension[] = [
  "followers",
  "comments",
  "danmaku",
  "reposts",
  "likes",
];

const cookieRequiredSelectedDims = computed<FetchDimension[]>(() =>
  requiredDims.value.filter((d) => COOKIE_REQUIRED_DIMS.includes(d)),
);

const cookieRequiredReasons = computed<string[]>(() => {
  const list = cookieRequiredSelectedDims.value.map((d) => DIM_LABELS[d]);
  if (filters.value.excludePureLotteryReposts) {
    list.push("近 5 条动态过滤");
  }
  return list;
});

/** 是否必须使用本机 Cookie（全局模式始终需要登录账号；动态/视频模式勾选需登录态的互动维度或动态扫描过滤时必填） */
const isCookieRequired = computed(
  () => sourceMode.value === "global" || cookieRequiredReasons.value.length > 0,
);

const isLocalFilterEnabled = computed(() =>
  hasActiveLocalFilters(filters.value),
);

const ratioExampleCount = computed(() =>
  computeWinnerCount(1000, winnerRule.value),
);

const DIM_LABELS: Record<FetchDimension, string> = {
  followers: "关注 UP 主",
  comments: "评论",
  danmaku: "弹幕",
  reposts: "转发",
  likes: "点赞",
  guards: "大航海舰长",
  fansClub: "粉丝团",
};

const normalizedFollowersMinDays = computed(() =>
  normalizePositiveInt(requirements.value.followersMinDays),
);

const normalizedFansClubMinLevel = computed(() =>
  normalizePositiveInt(requirements.value.fansClubMinLevel),
);

const normalizedExemptFansClubMinLevel = computed(() =>
  normalizePositiveInt(filters.value.exemptFansClubMinLevel),
);

// ===== 拉取进度 & 阶段流转 =====
const currentView = ref<"setup" | "stage">("setup");
const isCollecting = ref(false);
const progressInfo = ref<CollectProgressEvent | null>(null);
const errorBanner = ref("");
const cacheNotice = ref("");
let activeAbortController: AbortController | null = null;

interface OwnerMismatchPrompt {
  sourceMode: LotterySourceMode;
  targetLabel: string;
  targetTitle: string;
  targetUpMid: string;
  targetUpName: string;
  targetUpAvatar: string;
  loginUid: string;
  loginUname: string;
  isLoggedIn: boolean;
  ignoreCache: boolean;
  targetDetail: DynamicMeta | null;
}

interface FastChannelModalState {
  kind: "error_not_owner" | "suggest_enable";
  targetLabel: string;
  targetUpMid: string;
  targetUpName: string;
  loginUid: string;
  loginUname: string;
  isLoggedIn: boolean;
  ignoreCache: boolean;
  targetDetail: DynamicMeta | null;
}

interface ApiLimitConfirmPrompt {
  kind: "global_fans_1000" | "video_likes_inaccurate";
  title: string;
  subtitle: string;
  summary: string;
  detail: string;
  ignoreCache: boolean;
  skipOwnerConfirm?: boolean;
  skipFastChannelSuggest?: boolean;
  targetDetail?: DynamicMeta | null;
}

const ownerMismatchPrompt = ref<OwnerMismatchPrompt | null>(null);
const fastChannelModal = ref<FastChannelModalState | null>(null);
const apiLimitConfirmPrompt = ref<ApiLimitConfirmPrompt | null>(null);

const handleCancelApiLimitConfirm = () => {
  apiLimitConfirmPrompt.value = null;
};

const handleConfirmApiLimitContinue = () => {
  const prompt = apiLimitConfirmPrompt.value;
  if (!prompt) return;
  apiLimitConfirmPrompt.value = null;
  appendDebugLog({
    level: "warn",
    tag: "接口限制确认",
    message: `用户已确认「${prompt.title}」，继续执行本次拉取`,
  });
  void handleStartCollect(prompt.ignoreCache, {
    skipApiLimitConfirm: true,
    skipOwnerConfirm: prompt.skipOwnerConfirm,
    skipFastChannelSuggest: prompt.skipFastChannelSuggest,
    precheckedDetail: prompt.targetDetail ?? undefined,
  });
};

const handleCancelOwnerMismatch = () => {
  ownerMismatchPrompt.value = null;
};

const handleConfirmOwnerMismatch = () => {
  const prompt = ownerMismatchPrompt.value;
  if (!prompt) return;
  ownerMismatchPrompt.value = null;
  void handleStartCollect(prompt.ignoreCache, {
    skipOwnerConfirm: true,
    skipApiLimitConfirm: true,
    precheckedDetail: prompt.targetDetail,
  });
};

const handleCloseFastChannelModal = () => {
  fastChannelModal.value = null;
};

const handleDisableFastChannelAndContinue = () => {
  const modal = fastChannelModal.value;
  if (!modal) return;
  fastChannelModal.value = null;
  fastFollowerCheck.value = false;
  void handleStartCollect(modal.ignoreCache, {
    skipOwnerConfirm: true,
    skipFastChannelSuggest: true,
    skipApiLimitConfirm: true,
    precheckedDetail: modal.targetDetail,
  });
};

const handleEnableFastChannelAndContinue = () => {
  const modal = fastChannelModal.value;
  if (!modal) return;
  fastChannelModal.value = null;
  if (!needsFullFollowersScan.value) {
    fastFollowerCheck.value = true;
  }
  void handleStartCollect(modal.ignoreCache, {
    skipOwnerConfirm: true,
    skipFastChannelSuggest: true,
    skipApiLimitConfirm: true,
    precheckedDetail: modal.targetDetail,
  });
};

const handleKeepLegacyFollowersAndContinue = () => {
  const modal = fastChannelModal.value;
  if (!modal) return;
  fastChannelModal.value = null;
  void handleStartCollect(modal.ignoreCache, {
    skipOwnerConfirm: true,
    skipFastChannelSuggest: true,
    skipApiLimitConfirm: sourceMode.value !== "global",
    precheckedDetail: modal.targetDetail,
  });
};

// 过滤审核弹窗状态
const showReviewModal = ref(false);
const pendingDetail = ref<DynamicMeta | null>(null);
const pendingTotalBeforeFilter = ref(0);
const pendingPassedPool = ref<CandidateProfile[]>([]);
const pendingFilteredOut = ref<FilteredOutEntry[]>([]);
const pendingExempted = ref<ExemptedEntry[]>([]);
const pendingWarnings = ref<string[]>([]);
const pendingUsedCache = ref(false);
const pendingIsDemo = ref(false);

const pendingWinnerCount = computed(() =>
  computeWinnerCount(pendingPassedPool.value.length, winnerRule.value),
);

// 正式抽选舞台状态
const stageDetail = ref<DynamicMeta | null>(null);
const stagePool = ref<CandidateProfile[]>([]);
const stageWinnerCount = ref(1);

const handleClearCache = async () => {
  await clearAllLocalCache();
  cachedPreview.value = null;
  cacheNotice.value = "已清空全部本地 24 小时缓存喵~";
  setTimeout(() => {
    cacheNotice.value = "";
  }, 2600);
};

// ===== 底部运行调试日志控制台 =====
interface DebugLogEntry {
  id: number;
  ts: number;
  level: BridgeLogLevel;
  tag: string;
  message: string;
}

const MAX_DEBUG_LOGS = 800;
let debugLogSeq = 0;
const debugLogs = ref<DebugLogEntry[]>([]);
const debugLogFilter = ref<"all" | "flow" | "api" | "issues">("all");
const debugLogAutoScroll = ref(true);
// 默认折叠，需要排查问题时再点击右上角展开
const debugLogCollapsed = ref(true);
const debugLogCopied = ref(false);
const debugLogScrollEl = ref<HTMLElement | null>(null);

const formatLogTime = (ts: number): string => {
  const d = new Date(ts);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const pad3 = (n: number) => String(n).padStart(3, "0");
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}.${pad3(d.getMilliseconds())}`;
};

const appendDebugLog = (ev: BridgeLogEvent) => {
  debugLogSeq += 1;
  debugLogs.value.push({
    id: debugLogSeq,
    ts: typeof ev.ts === "number" ? ev.ts : Date.now(),
    level: ev.level,
    tag: ev.tag,
    message: ev.message,
  });
  if (debugLogs.value.length > MAX_DEBUG_LOGS) {
    debugLogs.value.splice(0, debugLogs.value.length - MAX_DEBUG_LOGS);
  }
  if (debugLogAutoScroll.value && !debugLogCollapsed.value) {
    void nextTick(() => {
      const el = debugLogScrollEl.value;
      if (el) el.scrollTop = el.scrollHeight;
    });
  }
};

// 展开时若开启自动滚底，立即定位到最新日志（折叠期间 v-show 隐藏，scrollHeight 无效）
watch(debugLogCollapsed, (collapsed) => {
  if (collapsed || !debugLogAutoScroll.value) return;
  void nextTick(() => {
    const el = debugLogScrollEl.value;
    if (el) el.scrollTop = el.scrollHeight;
  });
});

const debugLogIssueCount = computed(
  () =>
    debugLogs.value.filter(
      (item) => item.level === "warn" || item.level === "error",
    ).length,
);

const filteredDebugLogs = computed(() => {
  if (debugLogFilter.value === "all") return debugLogs.value;
  if (debugLogFilter.value === "api") {
    return debugLogs.value.filter((item) => item.level === "api");
  }
  if (debugLogFilter.value === "issues") {
    return debugLogs.value.filter(
      (item) => item.level === "warn" || item.level === "error",
    );
  }
  return debugLogs.value.filter((item) => item.level !== "api");
});

const getLogBadgeClass = (level: BridgeLogLevel): string => {
  switch (level) {
    case "ok":
      return "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-300/60 dark:border-emerald-500/30";
    case "cache":
      return "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-300/60 dark:border-violet-500/30";
    case "api":
      return "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-300/60 dark:border-sky-500/30";
    case "warn":
      return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-300/70 dark:border-amber-500/35";
    case "error":
      return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300/70 dark:border-rose-500/35";
    default:
      return "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-300/60 dark:border-slate-600/40";
  }
};

const handleClearDebugLogs = () => {
  debugLogs.value = [];
};

const handleCopyDebugLogs = async () => {
  const list = filteredDebugLogs.value;
  if (list.length === 0) return;
  const text = list
    .map(
      (item) =>
        `[${formatLogTime(item.ts)}] [${item.level.toUpperCase()}/${item.tag}] ${item.message}`,
    )
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    debugLogCopied.value = true;
    setTimeout(() => {
      debugLogCopied.value = false;
    }, 1800);
  } catch {
    // 忽略剪贴板权限拒绝
  }
};

// ===== 接口自动重试仍失败时的报错决策弹窗（绝不静默忽略） =====
interface RequestFailurePromptState {
  info: BridgeFailureInfo;
  resolve: (decision: BridgeFailureDecision) => void;
}
const requestFailurePrompt = ref<RequestFailurePromptState | null>(null);
const failurePromptQueue: RequestFailurePromptState[] = [];

const pumpFailurePromptQueue = () => {
  if (requestFailurePrompt.value || failurePromptQueue.length === 0) return;
  requestFailurePrompt.value = failurePromptQueue.shift() ?? null;
};

const handleBridgeRequestFailure: BridgeFailureHandler = (info, resolve) => {
  if (activeAbortController?.signal.aborted) {
    resolve("abort");
    return;
  }
  appendDebugLog({
    level: info.is412 ? "warn" : "error",
    tag: "失败弹窗",
    message: `${info.apiLabel}（重试 ${info.autoRetryCount} 次后仍失败）: ${info.message}`,
  });
  failurePromptQueue.push({ info, resolve });
  pumpFailurePromptQueue();
};

const handleResolveRequestFailure = (decision: BridgeFailureDecision) => {
  const active = requestFailurePrompt.value;
  if (!active) return;
  const decisionLabel =
    decision === "retry"
      ? "立即重试"
      : decision === "wait_retry"
        ? "冷却 30 秒后重试"
        : decision === "skip_continue"
          ? "跳过此项并继续"
          : "中止拉取";
  appendDebugLog({
    level: decision === "abort" ? "warn" : "info",
    tag: "用户决策",
    message: `针对「${active.info.apiLabel}」选择：${decisionLabel}`,
  });
  requestFailurePrompt.value = null;
  active.resolve(decision);
  pumpFailurePromptQueue();
};

const flushFailurePromptsAsAbort = () => {
  if (requestFailurePrompt.value) {
    const active = requestFailurePrompt.value;
    requestFailurePrompt.value = null;
    active.resolve("abort");
  }
  while (failurePromptQueue.length > 0) {
    const item = failurePromptQueue.shift();
    item?.resolve("abort");
  }
};

// ===== 大批量前置过滤扫描前的风险与耗时预警确认弹窗 =====
interface HeavyScanPromptState {
  title: string;
  uncachedDynCount: number;
  uncachedCardCount: number;
  uncachedFollowCount: number;
  cachedHitCount: number;
  estimatedSeconds: number;
  resolve: (proceed: boolean) => void;
}
const heavyScanPrompt = ref<HeavyScanPromptState | null>(null);

const formatEstimatedDuration = (sec: number): string => {
  if (sec < 60) return `约 ${Math.max(5, sec)} 秒`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem >= 10 ? `约 ${mins} 分 ${rem} 秒` : `约 ${mins} 分钟`;
};

const confirmHeavyScan = (
  plan: Omit<HeavyScanPromptState, "resolve">,
): Promise<boolean> => {
  return new Promise((resolve) => {
    heavyScanPrompt.value = { ...plan, resolve };
  });
};

const handleResolveHeavyScan = (proceed: boolean) => {
  const active = heavyScanPrompt.value;
  if (!active) return;
  heavyScanPrompt.value = null;
  active.resolve(proceed);
};

const handleCancelCollect = () => {
  appendDebugLog({
    level: "warn",
    tag: "流程控制",
    message: "用户手动点击取消，正在中止在途请求...",
  });
  activeAbortController?.abort();
  activeAbortController = null;
  flushFailurePromptsAsAbort();
  if (heavyScanPrompt.value) {
    handleResolveHeavyScan(false);
  }
  apiLimitConfirmPrompt.value = null;
  isCollecting.value = false;
  progressInfo.value = null;
};

/**
 * 核心本机流程（兼容动态 / 视频 / 全局三种抽选模式）：
 * 1. 校验目标输入、Cookie 必填项与安全签名桥接脚本；
 * 2. ignoreCache = false 时按需增量复用 24 小时缓存；ignoreCache = true（「重新载入」）忽略全部缓存重拉；
 * 3. 本机按参与要求 + 粉丝团等级求交集；
 * 4. 本机富化过滤字段（免去条件命中者跳过查询）+ 执行过滤与免去规则；
 * 5. 弹出审核确认窗口。
 */
const handleStartCollect = async (
  ignoreCache = false,
  options?: {
    skipOwnerConfirm?: boolean;
    skipFastChannelSuggest?: boolean;
    skipApiLimitConfirm?: boolean;
    precheckedDetail?: DynamicMeta | null;
  },
) => {
  const skipOwnerConfirm = Boolean(options?.skipOwnerConfirm);
  const skipFastChannelSuggest = Boolean(options?.skipFastChannelSuggest);
  const skipApiLimitConfirm = Boolean(options?.skipApiLimitConfirm);
  errorBanner.value = "";
  ownerMismatchPrompt.value = null;
  fastChannelModal.value = null;
  apiLimitConfirmPrompt.value = null;
  const mode = sourceMode.value;
  let cacheKey = currentTargetCacheKey.value;

  if (mode !== "global" && !cacheKey) {
    errorBanner.value =
      mode === "dynamic"
        ? "请先填入有效的 B 站 Opus 动态 ID 或完整动态链接喵~"
        : "请先填入有效的视频 BV 号（如 BV1...）、av 号或完整视频链接喵~";
    return;
  }

  const reqDims = requiredDims.value;
  if (reqDims.length === 0) {
    errorBanner.value = "请至少勾选一项抽选要求后再开始喵~";
    return;
  }

  // 全局模式直接面向当前已登录账号，先确保已开启登录态且解析出登录 UID
  if (mode === "global") {
    if (!hasActiveCookie.value) {
      errorBanner.value =
        "全局抽选直接调用当前已登录的 B 站账号，请先开启「无感调用浏览器登录态」开关或手动填写 Cookie 喵~";
      return;
    }
    if (!currentOriginAllowed.value) {
      errorBanner.value = `当前访问域不在桥接插件授权白名单内，请使用正式域 ${PRODUCTION_BRIDGE_ORIGIN}`;
      return;
    }
    if (!bridgeV3Ready.value) {
      errorBanner.value = bridgeVersion.value
        ? `检测到旧版油猴桥接脚本（v${bridgeVersion.value}），请先点击顶部「升级安全桥接 ${latestBridgeLabel}」并刷新页面`
        : "尚未检测到配套安全油猴桥接脚本，请先点击顶部「安装安全桥接」安装并刷新页面";
      return;
    }
    if (!cacheKey) {
      try {
        const status = await checkLocalBiliAuth(activeAuth.value);
        authStatus.value = status;
        if (!status.isLogin || !status.uid) {
          errorBanner.value =
            activeAuth.value.mode === "browser"
              ? "当前浏览器尚未登录 bilibili.com，请先登录 B 站后再使用全局抽选"
              : "手动填写的 Cookie 无效或已过期，无法识别当前登录账号";
          return;
        }
        cacheKey = `global:${status.uid}`;
      } catch (err) {
        errorBanner.value =
          err instanceof Error ? err.message : "检测当前登录账号失败";
        return;
      }
    }
  }

  const resolvedCacheKey = cacheKey!;
  const existingCache = ignoreCache
    ? null
    : await getCachedDynamic(resolvedCacheKey);
  const allDims = allNeededDims.value;
  const allowPartialFollowersCache =
    fastFollowerCheck.value && !needsFullFollowersScan.value;
  const missingDims = findMissingDimensions(existingCache, allDims, {
    allowPartialFollowers: allowPartialFollowersCache,
  });

  // 如果之前缓存的 followers 是非本人 UP 截断版，且用户刚切成了该 UP 本人的 Cookie，自动补拉 followers
  const needsFollowerUpgrade = Boolean(
    existingCache &&
    allDims.includes("followers") &&
    !missingDims.includes("followers") &&
    existingCache.dimensions.followers?.truncated &&
    !existingCache.detail.isCookieOwnerUp &&
    authStatus.value?.isLogin &&
    authStatus.value.uid === existingCache.detail.upMid,
  );
  const effectiveMissingDims: FetchDimension[] = needsFollowerUpgrade
    ? [...missingDims, "followers"]
    : missingDims;

  const needsNetworkCollect = ignoreCache || effectiveMissingDims.length > 0;

  if (
    (needsNetworkCollect || filters.value.excludePureLotteryReposts) &&
    isCookieRequired.value &&
    !hasActiveCookie.value
  ) {
    errorBanner.value = `已勾选需要登录态的功能（${cookieRequiredReasons.value.join("、")}），请在下方开启「无感调用浏览器已登录 B 站 Cookie」或手动填写 Cookie 后再开始喵~`;
    return;
  }

  if (needsNetworkCollect) {
    if (!currentOriginAllowed.value) {
      errorBanner.value = `当前访问域不在桥接插件授权白名单内，请使用正式域 ${PRODUCTION_BRIDGE_ORIGIN}`;
      return;
    }
    if (!bridgeV3Ready.value) {
      errorBanner.value = bridgeVersion.value
        ? `检测到旧版油猴桥接脚本（v${bridgeVersion.value}），请先点击顶部「升级安全桥接 ${latestBridgeLabel}」并刷新页面`
        : "尚未检测到配套安全油猴桥接脚本，请先点击顶部「安装安全桥接」安装并刷新页面";
      return;
    }
  }

  // 提交前置提醒：全局纯粉丝受 B 站前 1000 位接口限制；视频点赞受限于无全量历史赞接口可能不准确（均允许继续）
  if (!skipApiLimitConfirm) {
    if (mode === "global" && needsFullFollowersScan.value) {
      apiLimitConfirmPrompt.value = {
        kind: "global_fans_1000",
        title: "全局粉丝抽选范围提示",
        subtitle: "受 B 站接口限制，仅能拿到最新前 1000 位粉丝",
        summary:
          "当前全局模式需要直接遍历粉丝列表。受 B 站粉丝接口服务端上限限制，最多只能拿到最新的前 1000 位粉丝，超过 1000 位的较早粉丝 B 站接口不再返回。",
        detail:
          "如果你希望基于这前 1000 位粉丝（或你的总粉丝数不超过 1000 人）开抽，仍可点击「仍要继续」直接拉取；若希望在完整的大航海舰长或粉丝团名单中抽选，也可返回勾选对应身份项。",
        ignoreCache,
      };
      return;
    }

    if (mode === "video" && reqDims.includes("likes")) {
      apiLimitConfirmPrompt.value = {
        kind: "video_likes_inaccurate",
        title: "视频点赞列表可能不准确",
        subtitle: "B 站未提供完整历史视频点赞人接口，结果仅供参考",
        summary:
          "当前视频模式已勾选「点赞视频」。由于 B 站没有开放完整的视频点赞用户列表接口，本工具仅能从 UP 主消息中心收到的赞通知与视频关联动态点赞中汇总，点赞列表可能不完整或不准确。",
        detail:
          "对于发布较久或点赞量较高的视频，较早的点赞记录可能无法完整召回。若需严格完整的参与名单，建议返回取消勾选「点赞视频」改用评论、转发或弹幕，也可点击「仍要继续」继续拉取。",
        ignoreCache,
      };
      return;
    }
  }

  isCollecting.value = true;
  pendingIsDemo.value = false;
  progressInfo.value = {
    stage: "detail",
    message: skipOwnerConfirm
      ? ignoreCache
        ? "正在忽略缓存，准备重新拉取全部数据..."
        : "正在检查本地 24 小时缓存..."
      : "正在核验当前登录 B 站账号与目标内容归属...",
    current: 0,
  };
  activeAbortController = new AbortController();

  appendDebugLog({
    level: "info",
    tag: "任务启动",
    message: `模式=${mode} | 目标=${resolvedCacheKey} | 参与要求=[${reqDims.map((d) => DIM_LABELS[d]).join("、")}] | 登录态=${activeAuth.value.mode === "browser" ? "浏览器无感" : activeAuth.value.mode === "manual" ? "手动Cookie" : "无Cookie游客"} | 忽略缓存=${ignoreCache ? "是" : "否"}`,
  });

  try {
    // 1. 获取当前登录账号与目标内容作者归属（优先复用预检或缓存，绝不重复发预检请求）
    let currentLogin: BiliAuthStatus | null = authStatus.value;
    if (
      hasActiveCookie.value &&
      bridgeV3Ready.value &&
      currentOriginAllowed.value &&
      (!currentLogin || !currentLogin.isLogin || !currentLogin.uid)
    ) {
      try {
        currentLogin = await checkLocalBiliAuth(activeAuth.value);
        authStatus.value = currentLogin;
      } catch {
        currentLogin = null;
      }
    } else if (!hasActiveCookie.value) {
      currentLogin = null;
    }

    if (activeAbortController.signal.aborted) {
      return;
    }

    let targetDetail: DynamicMeta | null =
      options?.precheckedDetail ??
      (!ignoreCache && existingCache?.detail?.upMid
        ? existingCache.detail
        : null);

    if (!targetDetail) {
      if (mode === "dynamic") {
        const preview = await collectDynamicViaBridge({
          opusId: parsedOpusId.value!,
          dimensions: [],
          auth: activeAuth.value,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
        targetDetail = preview.detail;
      } else if (mode === "video") {
        const preview = await collectVideoViaBridge({
          bvid: parsedVideo.value?.bvid,
          aid: parsedVideo.value?.aid,
          dimensions: [],
          auth: activeAuth.value,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
        targetDetail = preview.detail;
      } else if (currentLogin?.isLogin && currentLogin.uid) {
        targetDetail = {
          sourceType: "global",
          targetKey: `global:${currentLogin.uid}`,
          opusId: `global:${currentLogin.uid}`,
          upMid: currentLogin.uid,
          upName: currentLogin.uname || `UID_${currentLogin.uid}`,
          upAvatar: currentLogin.face || "",
          roomId: null,
          commentOid: "",
          commentType: 0,
          textSnippet: `全局抽选 · ${currentLogin.uname || `UID_${currentLogin.uid}`}`,
          publishTime: null,
          stats: { commentCount: 0, forwardCount: 0, likeCount: 0 },
          isCookieOwnerUp: true,
        };
      }
    }

    if (activeAbortController.signal.aborted) {
      return;
    }

    const targetUpMid = String(targetDetail?.upMid || "").trim();
    const loginUid =
      currentLogin?.isLogin && currentLogin.uid
        ? String(currentLogin.uid).trim()
        : "";
    const isOwnContent = Boolean(
      loginUid && targetUpMid && loginUid === targetUpMid,
    );
    const targetLabel =
      mode === "video"
        ? `视频 ${targetDetail?.bvid || parsedVideo.value?.displayLabel || ""}`
        : mode === "global"
          ? `全局粉丝池 · UID ${targetUpMid || "未知"}`
          : `动态 Opus ${parsedOpusId.value || targetDetail?.opusId || ""}`;

    // 2. 全源前置检查：目标非当前登录 B 站 ID 本人时，先弹出「取消 / 继续」提醒
    if (!skipOwnerConfirm && !isOwnContent) {
      ownerMismatchPrompt.value = {
        sourceMode: mode,
        targetLabel,
        targetTitle: targetDetail?.textSnippet || "",
        targetUpMid: targetUpMid || "未知",
        targetUpName: targetDetail?.upName || `UID_${targetUpMid || "未知"}`,
        targetUpAvatar: targetDetail?.upAvatar || "",
        loginUid,
        loginUname: currentLogin?.uname || "",
        isLoggedIn: Boolean(loginUid),
        ignoreCache,
        targetDetail,
      };
      return;
    }

    // 3. 仅在需要拉取/核验是否关注且非完整粉丝列表场景下，校验「6. 高级设置 · 关注快速通道」状态
    const willFetchFollowers = Boolean(
      reqDims.includes("followers") &&
      !needsFullFollowersScan.value &&
      (ignoreCache ||
        effectiveMissingDims.includes("followers") ||
        effectiveMissingDims.length > 0 ||
        existingCache?.dimensions.followers?.truncated ||
        existingCache?.dimensions.followers?.partialCandidateScoped),
    );

    if (willFetchFollowers) {
      if (fastFollowerCheck.value && !isOwnContent) {
        // 开启了快速通道，但检测并非 UP 主本人：直接弹窗报异常
        fastChannelModal.value = {
          kind: "error_not_owner",
          targetLabel,
          targetUpMid: targetUpMid || "未知",
          targetUpName: targetDetail?.upName || `UID_${targetUpMid || "未知"}`,
          loginUid,
          loginUname: currentLogin?.uname || "",
          isLoggedIn: Boolean(loginUid),
          ignoreCache,
          targetDetail,
        };
        return;
      }

      if (!fastFollowerCheck.value && isOwnContent && !skipFastChannelSuggest) {
        // 关闭了快速通道，但检测是 UP 主本人：弹窗提醒可开启新方案加速
        fastChannelModal.value = {
          kind: "suggest_enable",
          targetLabel,
          targetUpMid: targetUpMid || "未知",
          targetUpName: targetDetail?.upName || `UID_${targetUpMid || "未知"}`,
          loginUid,
          loginUname: currentLogin?.uname || "",
          isLoggedIn: Boolean(loginUid),
          ignoreCache,
          targetDetail,
        };
        return;
      }
    }

    const useFastFollowersNow = Boolean(
      fastFollowerCheck.value &&
      !needsFullFollowersScan.value &&
      isOwnContent &&
      reqDims.includes("followers"),
    );

    // 全局模式下若同时勾选了「UP 主粉丝」且用户明确选择关闭快速通道遍历粉丝列表（无舰长名单兜底），同样提示前 1000 位限制
    if (
      !skipApiLimitConfirm &&
      mode === "global" &&
      reqDims.includes("followers") &&
      !useFastFollowersNow &&
      !reqDims.includes("guards")
    ) {
      apiLimitConfirmPrompt.value = {
        kind: "global_fans_1000",
        title: "全局粉丝抽选范围提示",
        subtitle: "受 B 站接口限制，仅能拿到最新前 1000 位粉丝",
        summary:
          "当前全局模式已选择直接遍历粉丝列表。受 B 站粉丝接口服务端上限限制，最多只能拿到最新的前 1000 位粉丝，超过 1000 位的较早粉丝 B 站接口不再返回。",
        detail:
          "点击「仍要继续」将继续基于这前 1000 位粉丝拉取并抽选；若希望按完整粉丝团名单精准核验关注状态，可返回开启「关注状态快速校验通道」。",
        ignoreCache,
        skipOwnerConfirm: true,
        skipFastChannelSuggest: true,
        targetDetail,
      };
      return;
    }
    let activeCache: CachedDynamicRecord;
    let collectWarnings: string[] = [];
    let usedDynamicCache = false;
    let usedMedalCache = false;
    let usedRelationCache = false;

    if (!needsNetworkCollect && existingCache) {
      activeCache = existingCache;
      collectWarnings = [...existingCache.warnings];
      usedDynamicCache = true;
      appendDebugLog({
        level: "cache",
        tag: "缓存命中",
        message: `目标 ${resolvedCacheKey} 所选维度全部命中本地 24 小时缓存，0 请求秒速加载`,
      });
      progressInfo.value = {
        stage: "done",
        message: "全部所选维度均命中本地 24 小时缓存，0 请求秒速加载！",
        current: 1,
        total: 1,
      };
    } else {
      if (existingCache && !ignoreCache) {
        usedDynamicCache = true;
      }

      const knownUidSet = new Set<string>();
      if (existingCache) {
        for (const dim of [
          "comments",
          "danmaku",
          "reposts",
          "likes",
          "guards",
          "fansClub",
        ] as const) {
          for (const u of existingCache.dimensions[dim]?.users ?? []) {
            knownUidSet.add(u.uid);
          }
        }
      }

      const knownUids = Array.from(knownUidSet);
      let cachedMedalUids: string[] = [];
      let cachedRelationUids: string[] = [];
      const needLightedMedal = Boolean(
        (requirements.value.fansClub &&
          requirements.value.fansClubRequireLighted) ||
        (filters.value.exemptFansClub &&
          filters.value.exemptFansClubRequireLighted),
      );
      if (
        !ignoreCache &&
        existingCache?.detail?.upMid &&
        knownUids.length > 0
      ) {
        const [medalMap, relMap] = await Promise.all([
          getCachedUserMedalsMap(existingCache.detail.upMid, knownUids),
          getCachedUserRelationsMap(existingCache.detail.upMid, knownUids),
        ]);
        cachedMedalUids = Array.from(medalMap.values())
          .filter(
            (m) =>
              !(
                needLightedMedal &&
                m.hasMedal &&
                m.guardLevel === 0 &&
                m.medalLighted === null
              ),
          )
          .map((m) => m.uid);
        cachedRelationUids = Array.from(relMap.keys());
        if (cachedMedalUids.length > 0) usedMedalCache = true;
        if (cachedRelationUids.length > 0) usedRelationCache = true;
      }

      const dimsToFetch = ignoreCache ? allDims : effectiveMissingDims;
      appendDebugLog({
        level: "info",
        tag: "维度采集",
        message: `待联网拉取维度：[${dimsToFetch.map((d) => DIM_LABELS[d]).join("、")}] | 快速通道=${useFastFollowersNow ? "开启" : "关闭"} | 脚本=${bridgeVersion.value ? `v${bridgeVersion.value}` : "未知"}`,
      });
      progressInfo.value = {
        stage: "detail",
        message: `正在拉取：${dimsToFetch.map((d) => DIM_LABELS[d]).join("、")}...`,
        current: 0,
      };

      let localPayload: CollectResponsePayload;
      if (mode === "dynamic") {
        localPayload = await collectDynamicViaBridge({
          opusId: parsedOpusId.value!,
          dimensions: dimsToFetch,
          auth: activeAuth.value,
          knownCandidateUids: knownUids,
          cachedMedalUids,
          cachedRelationUids,
          fastFollowerCheck: useFastFollowersNow,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
      } else if (mode === "video") {
        localPayload = await collectVideoViaBridge({
          bvid: parsedVideo.value?.bvid,
          aid: parsedVideo.value?.aid,
          linkedOpusId: parsedVideoLinkedOpus.value ?? undefined,
          dimensions: dimsToFetch,
          auth: activeAuth.value,
          knownCandidateUids: knownUids,
          cachedMedalUids,
          cachedRelationUids,
          fastFollowerCheck: useFastFollowersNow,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
      } else {
        localPayload = await collectGlobalViaBridge({
          dimensions: dimsToFetch,
          auth: activeAuth.value,
          knownCandidateUids: knownUids,
          cachedMedalUids,
          cachedRelationUids,
          fastFollowerCheck: useFastFollowersNow,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
      }

      // 确保以当前目标键保存，兼容 av 号归一化与全局登录账号缓存复用
      localPayload.opusId = resolvedCacheKey;
      activeCache = await mergeCachedDynamic(localPayload, ignoreCache);
      cachedPreview.value = activeCache;
      collectWarnings = [...activeCache.warnings];

      const dimSummary = Object.entries(localPayload.dimensions)
        .map(
          ([k, v]) =>
            `${DIM_LABELS[k as FetchDimension] || k}=${v?.users.length ?? 0}${v?.totalReported ? `/${v.totalReported}` : ""}${v?.truncated ? "(截断)" : ""}`,
        )
        .join("，");
      appendDebugLog({
        level: "ok",
        tag: "维度完成",
        message: `采集落盘完成：${dimSummary || "无新增维度"}`,
      });
      for (const note of localPayload.bonusCachedNotes ?? []) {
        appendDebugLog({
          level: "cache",
          tag: "顺带缓存",
          message: note,
        });
      }
    }

    const mergedPayload: CollectResponsePayload = {
      opusId: activeCache.opusId,
      fetchedAt: activeCache.detailFetchedAt,
      detail: activeCache.detail,
      dimensions: { ...activeCache.dimensions },
      warnings: collectWarnings,
    };

    // 若需要粉丝团维度（抽选要求或免去条件），用 userMedals 正负缓存回填，并对新增未缓存互动候选人按需增量补查
    if (allDims.includes("fansClub") && mode !== "global") {
      const needLightedMedal = Boolean(
        (requirements.value.fansClub &&
          requirements.value.fansClubRequireLighted) ||
        (filters.value.exemptFansClub &&
          filters.value.exemptFansClubRequireLighted),
      );
      const interactionUidSet = new Set<string>();
      for (const dim of ["comments", "danmaku", "reposts", "likes"] as const) {
        for (const u of mergedPayload.dimensions[dim]?.users ?? []) {
          interactionUidSet.add(u.uid);
        }
      }
      if (interactionUidSet.size > 0) {
        const medalSync = await syncMedalCacheIntoPayload({
          payload: mergedPayload,
          candidateUids: Array.from(interactionUidSet),
          needMedalCheck: true,
          requireLighted: needLightedMedal,
          auth: activeAuth.value,
          ignoreCache,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
        if (medalSync.usedMedalCache) {
          usedMedalCache = true;
        }
        if (medalSync.skippedCount > 0) {
          collectWarnings.push(
            `粉丝灯牌增量补查中有 ${medalSync.skippedCount} 人因接口失败已由你选择跳过继续。`,
          );
        }
      }
    }

    // 若开启了「关注」且为 UP 本人快速通道，自动回填 24 小时 userRelations 缓存并对新增未查候选人增量批量补验
    if (useFastFollowersNow && mergedPayload.detail.upMid) {
      const candidateForFastRel = new Set<string>();
      for (const dim of [
        "comments",
        "danmaku",
        "reposts",
        "likes",
        "guards",
        "fansClub",
      ] as const) {
        for (const u of mergedPayload.dimensions[dim]?.users ?? []) {
          candidateForFastRel.add(u.uid);
        }
      }
      if (candidateForFastRel.size > 0) {
        const fastSync = await syncOwnerFollowersFastIntoPayload({
          payload: mergedPayload,
          candidateUids: Array.from(candidateForFastRel),
          auth: activeAuth.value,
          ignoreCache,
          signal: activeAbortController.signal,
          onRequestFailure: handleBridgeRequestFailure,
          onLog: appendDebugLog,
          onProgress: (ev) => {
            progressInfo.value = ev;
          },
        });
        if (fastSync.usedRelationCache) {
          usedRelationCache = true;
        }
      }
    } else if (
      reqDims.includes("followers") &&
      !ignoreCache &&
      mergedPayload.detail.upMid &&
      mode !== "global"
    ) {
      // 常规路径：把本地 userRelations 中已缓存的关注正结果（含 mtime）回填至 followers 维度
      const candidateForRel = new Set<string>();
      for (const dim of [
        "comments",
        "danmaku",
        "reposts",
        "likes",
        "guards",
        "fansClub",
      ] as const) {
        for (const u of mergedPayload.dimensions[dim]?.users ?? []) {
          candidateForRel.add(u.uid);
        }
      }
      if (candidateForRel.size > 0) {
        const cachedRels = await getCachedUserRelationsMap(
          mergedPayload.detail.upMid,
          Array.from(candidateForRel),
        );
        if (cachedRels.size > 0) {
          const existingFollowers =
            mergedPayload.dimensions.followers?.users ?? [];
          const followerMap = new Map(existingFollowers.map((u) => [u.uid, u]));
          let hydrated = false;
          for (const [uid, rel] of cachedRels) {
            if (!rel.followed) continue;
            const prev = followerMap.get(uid);
            if (!prev) {
              followerMap.set(uid, {
                uid,
                uname: `UID_${uid}`,
                avatar: "",
                ...(rel.followTime ? { actionTime: rel.followTime } : {}),
              });
              hydrated = true;
            } else if (!prev.actionTime && rel.followTime) {
              followerMap.set(uid, { ...prev, actionTime: rel.followTime });
              hydrated = true;
            }
          }
          if (hydrated && mergedPayload.dimensions.followers) {
            mergedPayload.dimensions.followers = {
              ...mergedPayload.dimensions.followers,
              users: Array.from(followerMap.values()),
            };
            usedRelationCache = true;
          }
        }
      }
    }

    // 按多选参与要求求交集（同步应用粉丝团最低等级/点亮状态、关注满 N 天与 UP 主本人参与规则）
    const activeFollowersMinDays = requirements.value.followers
      ? normalizedFollowersMinDays.value
      : null;
    let basePool = buildIntersectionPool(mergedPayload, reqDims, {
      fansClubMinLevel: requirements.value.fansClub
        ? normalizedFansClubMinLevel.value
        : null,
      fansClubRequireLighted: requirements.value.fansClub
        ? requirements.value.fansClubRequireLighted
        : false,
      followersMinDays: activeFollowersMinDays,
      includeUpOwner: requirements.value.includeUpOwner,
    });

    // 非本人 UP 且开启了「关注」且粉丝列表被 B 站截断前 100 时，补充核查候选人公开关注列表（正负结果缓存 24 小时）
    if (
      reqDims.includes("followers") &&
      mergedPayload.dimensions.followers?.truncated &&
      !mergedPayload.detail.isCookieOwnerUp &&
      bridgeV3Ready.value
    ) {
      const otherDims = reqDims.filter((d) => d !== "followers");
      if (otherDims.length > 0) {
        const nonFollowerPool = buildIntersectionPool(
          mergedPayload,
          otherDims,
          {
            fansClubMinLevel: requirements.value.fansClub
              ? normalizedFansClubMinLevel.value
              : null,
            fansClubRequireLighted: requirements.value.fansClub
              ? requirements.value.fansClubRequireLighted
              : false,
            includeUpOwner: false,
          },
        );
        const alreadyFollowed = new Set(basePool.map((u) => u.uid));
        const toSupplement = nonFollowerPool.filter(
          (u) =>
            !alreadyFollowed.has(u.uid) &&
            u.uid !== mergedPayload.detail.upMid &&
            !u.isUpOwnerSelf,
        );
        if (toSupplement.length > 0) {
          const cachedFollowMap = ignoreCache
            ? new Map()
            : await getCachedUserRelationsMap(
                mergedPayload.detail.upMid,
                toSupplement.map((u) => u.uid),
              );
          const uncachedFollowCount = toSupplement.filter(
            (u) => !cachedFollowMap.has(u.uid),
          ).length;
          if (uncachedFollowCount >= 80) {
            const proceedFollow = await confirmHeavyScan({
              title: "非本人公开关注列表补查人数较多",
              uncachedDynCount: 0,
              uncachedCardCount: 0,
              uncachedFollowCount,
              cachedHitCount: toSupplement.length - uncachedFollowCount,
              estimatedSeconds: Math.ceil(uncachedFollowCount * 0.75),
            });
            if (!proceedFollow) {
              errorBanner.value = "已取消大批量公开关注列表补查";
              return;
            }
          }

          const nowSec = Math.floor(Date.now() / 1000);
          let checked = 0;
          let skippedFollowCount = 0;
          progressInfo.value = {
            stage: "local-enrich",
            message: `正在补充核查候选人公开关注列表（0/${toSupplement.length}）`,
            current: 0,
            total: toSupplement.length,
          };

          for (const candidate of toSupplement) {
            if (activeAbortController?.signal.aborted) {
              const abortErr = new Error("已取消本次拉取操作");
              abortErr.name = "AbortError";
              throw abortErr;
            }
            const res = await checkCandidateFollowsViaBridge(
              candidate.uid,
              mergedPayload.detail.upMid,
              activeAuth.value,
              ignoreCache,
              {
                signal: activeAbortController.signal,
                onRequestFailure: handleBridgeRequestFailure,
                onLog: appendDebugLog,
                onProgress: (ev) => {
                  progressInfo.value = ev;
                },
              },
            );
            if (res.fromCache) {
              usedRelationCache = true;
            }
            if (res.skipped) {
              skippedFollowCount += 1;
            } else if (res.status === "followed") {
              const followTs = res.followTime ?? null;
              const meetsDays =
                activeFollowersMinDays === null ||
                (followTs !== null &&
                  followTs > 0 &&
                  nowSec - followTs >= activeFollowersMinDays * 86400);
              if (meetsDays) {
                basePool.push({
                  ...candidate,
                  followTime: followTs,
                  badges: [...candidate.badges, "followers"],
                });
              }
            }
            checked += 1;
            progressInfo.value = {
              stage: "local-enrich",
              message: `正在补充核查候选人公开关注列表（${checked}/${toSupplement.length}）`,
              current: checked,
              total: toSupplement.length,
            };
            if (!res.fromCache && checked < toSupplement.length) {
              await new Promise((r) =>
                setTimeout(r, 240 + Math.floor(Math.random() * 140)),
              );
            }
          }

          if (skippedFollowCount > 0) {
            collectWarnings.push(
              `公开关注列表补查中有 ${skippedFollowCount} 人因接口失败已由你选择跳过继续。`,
            );
          }
        }
      }
    }

    // 开始大批量前置过滤扫描前，先 0 请求预估需联网查询的未缓存人数，人数较多时弹窗提示风险与预计耗时
    appendDebugLog({
      level: "info",
      tag: "第一道交集",
      message: `按参与要求求交集后共 ${basePool.length} 人满足参与资格，准备进入第二道过滤`,
    });
    const enrichPlan = await previewLocalEnrichPlan({
      candidates: basePool,
      filters: filters.value,
      auth: activeAuth.value,
      ignoreCache,
    });
    if (
      enrichPlan.uncachedDynCount >= 80 ||
      (!enrichPlan.cardBatchMode &&
        enrichPlan.uncachedCardCount + enrichPlan.uncachedDynCount >= 120)
    ) {
      const proceedEnrich = await confirmHeavyScan({
        title: "前置过滤需扫描人数较多，请注意 412 风控与耗时",
        uncachedDynCount: enrichPlan.uncachedDynCount,
        uncachedCardCount: enrichPlan.uncachedCardCount,
        uncachedFollowCount: 0,
        cachedHitCount: enrichPlan.cachedHitCount,
        estimatedSeconds: enrichPlan.estimatedSeconds,
      });
      if (!proceedEnrich) {
        errorBanner.value =
          "已取消前置过滤扫描（可在第 4 步调整过滤条件或稍后继续）";
        return;
      }
    }

    // 富化过滤字段（单线程温和节流 + 批次停顿 + 自动重试与失败弹窗决策）
    const {
      enriched,
      warnings: enrichWarnings,
      usedLocalCache: usedEnrichCache,
    } = await enrichCandidatesLocally({
      candidates: basePool,
      filters: filters.value,
      auth: activeAuth.value,
      ignoreCache,
      signal: activeAbortController.signal,
      onRequestFailure: handleBridgeRequestFailure,
      onLog: appendDebugLog,
      onProgress: (ev) => {
        progressInfo.value = ev;
      },
    });

    // 执行过滤条件与免去保留规则
    const { passed, filteredOut, exempted } = applyLocalFilters(
      enriched,
      filters.value,
    );

    appendDebugLog({
      level: "ok",
      tag: "过滤完成",
      message: `第二道过滤完成：满足参与要求 ${enriched.length} 人 -> 剔除 ${filteredOut.length} 人 / 免去保护 ${exempted.length} 人 / 最终有效入池 ${passed.length} 人`,
    });

    pendingDetail.value = mergedPayload.detail;
    pendingTotalBeforeFilter.value = enriched.length;
    pendingPassedPool.value = passed;
    pendingFilteredOut.value = filteredOut;
    pendingExempted.value = exempted;
    pendingWarnings.value = [...collectWarnings, ...enrichWarnings];
    pendingUsedCache.value =
      !ignoreCache &&
      (usedDynamicCache ||
        usedMedalCache ||
        usedRelationCache ||
        usedEnrichCache);
    showReviewModal.value = true;
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      errorBanner.value = "已取消本次拉取操作";
      appendDebugLog({
        level: "warn",
        tag: "已中止",
        message:
          "本次采集/过滤流程已中止（已拉取数据已保存在本地 24 小时缓存）",
      });
    } else {
      const msg =
        err instanceof Error ? err.message : "拉取数据失败，请稍后重试";
      errorBanner.value = msg;
      appendDebugLog({
        level: "error",
        tag: "运行异常",
        message: msg,
      });
    }
  } finally {
    flushFailurePromptsAsAbort();
    if (heavyScanPrompt.value) {
      handleResolveHeavyScan(false);
    }
    isCollecting.value = false;
    progressInfo.value = null;
    activeAbortController = null;
  }
};

/** 审核弹窗点击「重新载入」：关闭弹窗并忽略全部缓存重新拉取 */
const handleReloadIgnoreCache = () => {
  showReviewModal.value = false;
  void handleStartCollect(true, { skipApiLimitConfirm: true });
};

/** 本地一键演示模式（适配当前所选的动态 / 视频 / 全局三种模式，不改写用户输入框） */
const handleRunDemoMode = () => {
  errorBanner.value = "";
  const mode = sourceMode.value;
  const targetId =
    mode === "video"
      ? "BV1xxxxxxxxx"
      : mode === "global"
        ? "1xxxx1"
        : "1xxxxxx1";

  const { payload, candidates } = buildDemoDataset(mode, targetId);
  const demoByUid = new Map(candidates.map((c) => [c.uid, c]));
  const reqDims = requiredDims.value;
  const effectiveDemoDims: FetchDimension[] =
    reqDims.length > 0
      ? reqDims
      : mode === "global"
        ? ["followers"]
        : ["reposts"];

  const rawDemoPool = buildIntersectionPool(payload, effectiveDemoDims, {
    fansClubMinLevel: requirements.value.fansClub
      ? normalizedFansClubMinLevel.value
      : null,
    fansClubRequireLighted: requirements.value.fansClub
      ? requirements.value.fansClubRequireLighted
      : false,
    followersMinDays: requirements.value.followers
      ? normalizedFollowersMinDays.value
      : null,
    includeUpOwner: requirements.value.includeUpOwner,
  });

  // 回填演示数据预设的过滤模拟字段（等级/关注数/粉丝数/纯抽奖转发标记），UP 主本人保持直通标记
  const demoPool: CandidateProfile[] = rawDemoPool.map((u) => {
    const preset = demoByUid.get(u.uid);
    if (!preset) return u;
    return {
      ...preset,
      badges: u.badges,
      isUpOwnerSelf: u.isUpOwnerSelf,
    };
  });

  const { passed, filteredOut, exempted } = applyLocalFilters(
    demoPool,
    filters.value,
  );

  pendingDetail.value = payload.detail;
  pendingTotalBeforeFilter.value = demoPool.length;
  pendingPassedPool.value = passed;
  pendingFilteredOut.value = filteredOut;
  pendingExempted.value = exempted;
  pendingWarnings.value = payload.warnings;
  pendingUsedCache.value = false;
  pendingIsDemo.value = true;
  showReviewModal.value = true;
};

const handleConfirmReview = () => {
  if (!pendingDetail.value || pendingPassedPool.value.length === 0) return;
  stageDetail.value = pendingDetail.value;
  stagePool.value = [...pendingPassedPool.value];
  stageWinnerCount.value = pendingWinnerCount.value;
  showReviewModal.value = false;
  currentView.value = "stage";
};

const handleCancelReview = () => {
  showReviewModal.value = false;
};

const handleSanitizeIntInput = (
  target: "reqFansClub" | "exemptFansClub" | "reqFollowersDays",
  raw: string,
) => {
  const digits = raw.replace(/[^\d]/g, "");
  if (target === "reqFollowersDays") {
    requirements.value.followersMinDays = digits
      ? Math.min(3650, Math.max(1, parseInt(digits, 10)))
      : null;
    return;
  }
  const num = digits ? Math.min(40, Math.max(1, parseInt(digits, 10))) : null;
  if (target === "reqFansClub") {
    requirements.value.fansClubMinLevel = num;
  } else {
    filters.value.exemptFansClubMinLevel = num;
  }
};
</script>

<template>
  <div class="min-h-screen flex flex-col">
    <!-- 顶部清透 Bento 导航栏 -->
    <header class="sticky top-0 z-40 px-4 pt-3.5 pb-1.5">
      <nav
        class="max-w-5xl mx-auto bento-card px-4 py-2.5 flex items-center justify-between gap-2 backdrop-blur-md"
      >
        <div class="flex items-center gap-2.5 min-w-0">
          <img
            src="/icon.avif"
            alt="猫猫小破站抽选助手"
            class="w-9 h-9 rounded-full object-cover shadow-sm shrink-0"
          />
          <div class="min-w-0">
            <h1
              class="text-sm sm:text-base font-extrabold tracking-tight text-slate-800 dark:text-slate-100 truncate"
            >
              猫猫小破站抽选助手
            </h1>
            <p
              class="text-[10px] text-slate-400 dark:text-slate-500 leading-none truncate mt-0.5"
            >
              动态 / 视频 / 全局三合一 · 非对称签名直连 · 零后端零上传
            </p>
          </div>
        </div>

        <div class="flex items-center gap-1.5 shrink-0">
          <!-- 油猴安全签名桥接状态胶囊 -->
          <a
            v-if="!bridgeVersion"
            :href="BRIDGE_GREASYFORK_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/90 dark:border-amber-500/30 hover:brightness-95 transition-all"
            title="安装配套安全桥接油猴脚本（绑定 biliselection.nanorocky.top，ECDSA P-256 + 1s 防重放）"
          >
            <Download class="w-3.5 h-3.5" />
            <span>安装安全桥接</span>
          </a>
          <a
            v-else-if="!bridgeV3Ready"
            :href="BRIDGE_GREASYFORK_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-200/90 dark:border-rose-500/30 hover:brightness-95 transition-all"
            :title="`点击升级至 ${latestBridgeLabel}：启用最新非对称签名与缓存优化`"
          >
            <Download class="w-3.5 h-3.5" />
            <span>升级安全桥接 {{ latestBridgeLabel }}</span>
          </a>
          <a
            v-else-if="bridgeUpdateAvailable"
            :href="BRIDGE_GREASYFORK_URL"
            target="_blank"
            rel="noopener noreferrer"
            class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold bg-sky-50 dark:bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-500/30 hover:brightness-95 transition-all"
            :title="`当前已安装 v${bridgeVersion}（可正常使用），点击可更新至 ${latestBridgeLabel}`"
          >
            <Plug class="w-3.5 h-3.5" />
            <span
              >桥接 v{{ bridgeVersion }} · 可更新 {{ latestBridgeLabel }}</span
            >
          </a>
          <span
            v-else
            class="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-2xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
            :title="`已就绪 · 协议 ${BRIDGE_AUTH_SCHEME} · 绑定域 biliselection.nanorocky.top`"
          >
            <Plug class="w-3.5 h-3.5" />
            <span>安全桥接 v{{ bridgeVersion }}</span>
          </span>

          <!-- 本地演示按钮 -->
          <button
            v-if="currentView === 'setup'"
            type="button"
            @click="handleRunDemoMode"
            class="btn-ghost text-xs px-3 py-1.5 border border-[#dce6f5] dark:border-[#293855]"
            title="使用 120 位模拟用户直接预览当前模式的过滤免去弹窗与抽选动画"
          >
            <Play class="w-3.5 h-3.5 text-[#fb7299]" />
            <span class="hidden md:inline">演示动画</span>
          </button>

          <!-- 清空本地缓存 -->
          <button
            type="button"
            @click="handleClearCache"
            class="btn-ghost text-xs p-2"
            title="清空本地 24 小时 IndexedDB 缓存"
          >
            <Trash2 class="w-4 h-4" />
          </button>

          <!-- 深浅主题切换 -->
          <button
            type="button"
            @click="toggleTheme"
            class="btn-ghost text-xs p-2"
            :title="isDark ? '切换浅色模式' : '切换深色模式'"
          >
            <Sun v-if="isDark" class="w-4 h-4 text-amber-400" />
            <Moon v-else class="w-4 h-4 text-[#7c7cf6]" />
          </button>
        </div>
      </nav>
    </header>

    <!-- 轻提示条 -->
    <div v-if="cacheNotice" class="max-w-5xl w-full mx-auto px-4 pt-2">
      <div
        class="rounded-2xl px-4 py-2 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2"
      >
        <CheckCircle2 class="w-4 h-4 shrink-0" />
        <span>{{ cacheNotice }}</span>
      </div>
    </div>

    <!-- 主内容区域 -->
    <main class="flex-1 max-w-5xl w-full mx-auto px-4 py-6">
      <!-- ================= 视图 A：规则与目标配置页 ================= -->
      <div v-if="currentView === 'setup'" class="space-y-5">
        <!-- 模式切换卡 + 卡片 1：填写抽选目标 -->
        <section class="bento-card p-6 space-y-4">
          <!-- 三合一模式分段切换器 -->
          <div
            class="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-[#f1f5fb] dark:bg-[#101726]"
          >
            <button
              type="button"
              @click="sourceMode = 'dynamic'"
              class="py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              :class="
                sourceMode === 'dynamic'
                  ? 'bg-white dark:bg-[#1e2a42] text-[#fb7299] shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              "
            >
              <FileText class="w-3.5 h-3.5 shrink-0" />
              <span>动态抽选</span>
            </button>
            <button
              type="button"
              @click="sourceMode = 'video'"
              class="py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              :class="
                sourceMode === 'video'
                  ? 'bg-white dark:bg-[#1e2a42] text-[#4f8ff7] shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              "
            >
              <Film class="w-3.5 h-3.5 shrink-0" />
              <span>视频抽选</span>
            </button>
            <button
              type="button"
              @click="sourceMode = 'global'"
              class="py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5"
              :class="
                sourceMode === 'global'
                  ? 'bg-white dark:bg-[#1e2a42] text-[#7c7cf6] shadow-sm'
                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
              "
            >
              <Globe class="w-3.5 h-3.5 shrink-0" />
              <span>全局抽选</span>
            </button>
          </div>

          <div class="flex items-center justify-between gap-2 flex-wrap pt-1">
            <div class="flex items-center gap-2.5">
              <div
                class="w-8 h-8 rounded-xl flex items-center justify-center"
                :class="
                  sourceMode === 'video'
                    ? 'bg-[#eef5ff] dark:bg-sky-500/18 text-[#4f8ff7]'
                    : sourceMode === 'global'
                      ? 'bg-[#eeecff] dark:bg-indigo-500/18 text-[#7c7cf6]'
                      : 'bg-[#fdebf1] dark:bg-[#fb7299]/18 text-[#fb7299]'
                "
              >
                <Link2 class="w-4 h-4" />
              </div>
              <div>
                <h2
                  class="text-sm font-bold text-slate-800 dark:text-slate-100"
                >
                  <template v-if="sourceMode === 'dynamic'">
                    1. 填写 B 站 Opus 动态 ID 或链接
                  </template>
                  <template v-else-if="sourceMode === 'video'">
                    1. 填写 B 站视频 BV / av 号或视频链接
                  </template>
                  <template v-else>
                    1. 全局抽选目标（自动调用当前已登录 B 站账号）
                  </template>
                </h2>
                <p class="text-[11px] text-slate-400">
                  <template v-if="sourceMode === 'dynamic'">
                    支持粘贴纯 ID（如 1xxxxxx1）或完整
                    bilibili.com/opus/1xxxxxx1 链接，自动提取
                  </template>
                  <template v-else-if="sourceMode === 'video'">
                    支持 BV 号（如 BV1xxxxxxxxx）、av 号（如 av1xxxx1）或完整
                    bilibili.com/video/BV1xxxxxxxxx/ 链接
                  </template>
                  <template v-else>
                    无需填写 UID，直接对当前登录账号的大航海舰长 / 粉丝团 /
                    关注粉丝池开抽
                  </template>
                </p>
              </div>
            </div>

            <!-- 命中本地缓存状态 + 一键重新载入按钮 -->
            <div
              v-if="cachedPreview"
              class="inline-flex items-center gap-2 flex-wrap"
            >
              <span
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
              >
                <Database class="w-3.5 h-3.5" />
                <span>
                  命中本地缓存（剩
                  {{ formatCacheRemaining(cachedPreview.detailFetchedAt) }}）
                </span>
              </span>
              <button
                type="button"
                :disabled="isCollecting || requiredDims.length === 0"
                @click="handleStartCollect(true)"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#eef5ff] dark:bg-sky-500/15 text-[#2e5ec4] dark:text-sky-300 border border-[#c7dcff] dark:border-sky-500/35 hover:brightness-95 transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                title="忽略全部本地 24 小时缓存，立刻重新拉取全部数据"
              >
                <RefreshCw class="w-3 h-3" />
                <span>重新载入</span>
              </button>
            </div>
          </div>

          <!-- 动态模式输入框 -->
          <template v-if="sourceMode === 'dynamic'">
            <input
              v-model="opusInput"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="例如：1xxxxxx1 或 https://www.bilibili.com/opus/1xxxxxx1"
              class="bento-input text-sm font-mono"
            />
          </template>

          <!-- 视频模式输入框 -->
          <template v-else-if="sourceMode === 'video'">
            <input
              v-model="videoInput"
              type="text"
              autocomplete="off"
              spellcheck="false"
              placeholder="例如：BV1xxxxxxxxx、av1xxxx1 或 https://www.bilibili.com/video/BV1xxxxxxxxx/"
              class="bento-input text-sm font-mono"
            />
            <div>
              <button
                type="button"
                @click="showVideoLinkedOpus = !showVideoLinkedOpus"
                class="text-[11px] text-slate-500 dark:text-slate-400 hover:text-[#4f8ff7] inline-flex items-center gap-1 cursor-pointer"
              >
                <ChevronUp v-if="showVideoLinkedOpus" class="w-3 h-3" />
                <ChevronDown v-else class="w-3 h-3" />
                <span>
                  可选：手动指定该视频对应的投稿动态
                  ID（用于很早发布的视频补抓转发/动态赞）
                </span>
              </button>
              <input
                v-if="showVideoLinkedOpus"
                v-model="videoLinkedOpusInput"
                type="text"
                autocomplete="off"
                spellcheck="false"
                placeholder="默认自动匹配 UP 主近期空间投稿动态，若发布很久可在此粘贴关联动态 ID 或链接"
                class="bento-input text-xs font-mono mt-2"
              />
            </div>
          </template>

          <!-- 全局模式：自动锁定本机已登录账号，不填写 UID -->
          <template v-else>
            <div
              class="rounded-2xl p-4 border flex items-center justify-between gap-3 flex-wrap"
              :class="
                authStatus?.isLogin
                  ? 'bg-[#f4f3ff]/80 dark:bg-indigo-500/12 border-[#c8c4ff] dark:border-indigo-500/35'
                  : 'bento-tile'
              "
            >
              <div
                v-if="authStatus?.isLogin"
                class="flex items-center gap-3 min-w-0"
              >
                <UserAvatar
                  :src="authStatus.face"
                  :name="authStatus.uname"
                  :uid="authStatus.uid"
                  size-class="w-10 h-10 text-sm"
                />
                <div class="min-w-0">
                  <div
                    class="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5 flex-wrap"
                  >
                    <UserCheck class="w-3.5 h-3.5 text-[#7c7cf6] shrink-0" />
                    <span class="truncate">{{ authStatus.uname }}</span>
                    <span
                      class="text-[10px] font-mono text-slate-400 dark:text-slate-500"
                    >
                      UID {{ authStatus.uid }}
                    </span>
                  </div>
                  <p class="text-[11px] text-emerald-600 dark:text-emerald-400">
                    已自动绑定当前登录账号，无需手动输入 UID
                  </p>
                </div>
              </div>

              <div v-else class="flex items-center gap-2.5 text-xs">
                <UserCheck class="w-4 h-4 text-[#7c7cf6] shrink-0" />
                <div class="space-y-0.5">
                  <div class="font-bold text-slate-700 dark:text-slate-200">
                    {{
                      hasActiveCookie
                        ? "已提供 Cookie，点击下方检测或直接开始将自动识别登录账号"
                        : "请先开启「无感调用浏览器已登录 B 站 Cookie」或手动填写 Cookie"
                    }}
                  </div>
                  <p class="text-[11px] text-slate-400">
                    非本人账号无法拉取完整粉丝池，全局抽选始终直接面向当前登录账号
                  </p>
                </div>
              </div>

              <button
                v-if="!useBrowserCookie && !manualCookie.trim()"
                type="button"
                @click="useBrowserCookie = true"
                class="btn-sky text-xs px-4 py-2 shrink-0"
              >
                <Sparkles class="w-3.5 h-3.5" />
                <span>一键开启无感浏览器登录态</span>
              </button>
              <button
                v-else
                type="button"
                :disabled="isCheckingAuth"
                @click="verifyLocalAuth"
                class="btn-ghost text-xs px-3 py-1.5 border border-[#d6d4ff] dark:border-indigo-500/35 shrink-0"
              >
                <RefreshCw
                  class="w-3.5 h-3.5"
                  :class="{ 'animate-spin': isCheckingAuth }"
                />
                <span>{{ authStatus?.isLogin ? "刷新账号" : "检测账号" }}</span>
              </button>
            </div>
          </template>

          <!-- 实时解析识别徽章 + 缓存提示 -->
          <div class="flex items-center gap-2 flex-wrap text-xs">
            <template v-if="sourceMode === 'dynamic'">
              <span
                v-if="parsedOpusId"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eef5ff] dark:bg-sky-500/15 text-[#3b76e5] dark:text-sky-300 font-mono text-[11px] font-semibold"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>已识别 Opus ID：{{ parsedOpusId }}</span>
              </span>
              <span
                v-else-if="opusInput.trim()"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[11px]"
              >
                <AlertCircle class="w-3.5 h-3.5" />
                <span>未识别到有效的 B 站动态 ID</span>
              </span>
            </template>

            <template v-else-if="sourceMode === 'video'">
              <span
                v-if="parsedVideo"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eef5ff] dark:bg-sky-500/15 text-[#3b76e5] dark:text-sky-300 font-mono text-[11px] font-semibold"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span>已识别视频：{{ parsedVideo.displayLabel }}</span>
              </span>
              <span
                v-else-if="videoInput.trim()"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 text-[11px]"
              >
                <AlertCircle class="w-3.5 h-3.5" />
                <span>未识别到有效的 BV 号或 av 号</span>
              </span>
            </template>

            <template v-else>
              <span
                v-if="authStatus?.isLogin && authStatus.uid"
                class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#eeecff] dark:bg-indigo-500/15 text-[#5b5ce6] dark:text-indigo-300 font-mono text-[11px] font-semibold"
              >
                <CheckCircle2 class="w-3.5 h-3.5" />
                <span
                  >全局目标：{{ authStatus.uname }} (UID
                  {{ authStatus.uid }})</span
                >
              </span>
            </template>

            <span
              v-if="
                currentTargetCacheKey &&
                cachedPreview &&
                missingDimsHint.length > 0
              "
              class="text-[11px] text-slate-500 dark:text-slate-400"
            >
              本次仅需增量补拉：{{
                missingDimsHint.map((d) => DIM_LABELS[d]).join("、")
              }}
            </span>
            <span
              v-else-if="
                currentTargetCacheKey &&
                cachedPreview &&
                missingDimsHint.length === 0 &&
                requiredDims.length > 0
              "
              class="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium"
            >
              所需维度本地均已缓存，点击确认即可 0
              请求秒进（也可点右上「重新载入」全量刷新）
            </span>
          </div>
        </section>

        <!-- 卡片 2 & 3：抽选人数规则 & 参与要求 -->
        <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <!-- 左侧 5 栏：抽选人数规则 -->
          <section class="lg:col-span-5 bento-card p-6 space-y-4">
            <div class="flex items-center gap-2.5">
              <div
                class="w-8 h-8 rounded-xl bg-[#eef5ff] dark:bg-sky-500/18 text-[#4f8ff7] flex items-center justify-center"
              >
                <Users class="w-4 h-4" />
              </div>
              <div>
                <h2
                  class="text-sm font-bold text-slate-800 dark:text-slate-100"
                >
                  2. 抽选人数规则
                </h2>
                <p class="text-[11px] text-slate-400">
                  支持固定名额，或随最终有效人数自动递增
                </p>
              </div>
            </div>

            <div
              class="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#f1f5fb] dark:bg-[#101726]"
            >
              <button
                type="button"
                @click="winnerRule.mode = 'fixed'"
                class="py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                :class="
                  winnerRule.mode === 'fixed'
                    ? 'bg-white dark:bg-[#1e2a42] text-[#fb7299] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                "
              >
                固定抽选人数
              </button>
              <button
                type="button"
                @click="winnerRule.mode = 'ratio'"
                class="py-2 rounded-xl text-xs font-bold transition-all cursor-pointer"
                :class="
                  winnerRule.mode === 'ratio'
                    ? 'bg-white dark:bg-[#1e2a42] text-[#4f8ff7] shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                "
              >
                按过滤后人数动态调整
              </button>
            </div>

            <div
              v-if="winnerRule.mode === 'fixed'"
              class="bento-tile p-4 space-y-2.5"
            >
              <label
                class="block text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                固定中奖人数
              </label>
              <div class="flex items-center gap-2.5">
                <input
                  v-model.number="winnerRule.fixedCount"
                  type="number"
                  min="1"
                  max="999"
                  class="bento-input w-28 text-center font-bold text-sm tabular-nums"
                />
                <span class="text-xs text-slate-500">位幸运儿</span>
              </div>
              <div class="flex gap-1.5 pt-1 flex-wrap">
                <button
                  v-for="n in [1, 2, 3, 5, 10]"
                  :key="n"
                  type="button"
                  @click="winnerRule.fixedCount = n"
                  class="px-2.5 py-1 rounded-xl text-[11px] bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] hover:border-[#fb7299] cursor-pointer"
                >
                  {{ n }} 人
                </button>
              </div>
            </div>

            <div v-else class="bento-tile p-4 space-y-3">
              <div
                class="flex items-center gap-2 flex-wrap text-xs text-slate-600 dark:text-slate-300"
              >
                <span>最终过滤后每满</span>
                <input
                  v-model.number="winnerRule.ratioStep"
                  type="number"
                  min="1"
                  class="bento-input w-20 py-1.5 text-center font-bold text-xs tabular-nums"
                />
                <span>人，名额 +</span>
                <input
                  v-model.number="winnerRule.ratioAdd"
                  type="number"
                  min="1"
                  class="bento-input w-16 py-1.5 text-center font-bold text-xs tabular-nums"
                />
                <span>人</span>
              </div>
              <div class="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">
                    保底最少抽（人）
                  </label>
                  <input
                    v-model.number="winnerRule.ratioMin"
                    type="number"
                    min="1"
                    class="bento-input py-1.5 text-xs text-center font-semibold"
                  />
                </div>
                <div>
                  <label class="block text-[11px] text-slate-400 mb-1">
                    封顶上限（0=不限）
                  </label>
                  <input
                    v-model.number="winnerRule.ratioMax"
                    type="number"
                    min="0"
                    class="bento-input py-1.5 text-xs text-center font-semibold"
                  />
                </div>
              </div>
              <div
                class="text-[11px] px-3 py-2 rounded-xl bg-white/80 dark:bg-[#151d2e]/80 text-slate-500 dark:text-slate-400"
              >
                示例预览：若最终有效入池
                <strong class="text-slate-700 dark:text-slate-200">1000</strong>
                人，将自动抽选
                <strong class="text-[#4f8ff7]">{{ ratioExampleCount }}</strong>
                人
              </div>
            </div>
          </section>

          <!-- 右侧 7 栏：按模式动态适配的参与要求多选（交集） -->
          <section class="lg:col-span-7 bento-card p-6 space-y-4">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2.5">
                <div
                  class="w-8 h-8 rounded-xl bg-[#eeecff] dark:bg-indigo-500/18 text-[#7c7cf6] flex items-center justify-center"
                >
                  <Sparkles class="w-4 h-4" />
                </div>
                <div>
                  <h2
                    class="text-sm font-bold text-slate-800 dark:text-slate-100"
                  >
                    3. 抽选参与要求（可多选，取交集）
                  </h2>
                  <p class="text-[11px] text-slate-400">
                    <template v-if="sourceMode === 'global'">
                      全局模式直接面向当前登录账号的大航海舰长 /
                      粉丝团（含熄灭灯牌）/ 粉丝池开抽
                    </template>
                    <template v-else-if="sourceMode === 'video'">
                      支持视频评论、弹幕（UP 主本人）、转发、点赞（UP
                      主本人）与身份要求
                    </template>
                    <template v-else>
                      例如「关注 +
                      转发」需同时满足；勾选「舰长」将自动置灰「粉丝团」
                    </template>
                  </p>
                </div>
              </div>
            </div>

            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <!-- 关注 UP 主 / 全局粉丝（三模式通用） -->
              <label
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.followers
                    ? 'bg-[#fdebf1]/90 dark:bg-[#fb7299]/18 border-[#fb7299] text-[#d94672] dark:text-[#ff98b6]'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.followers"
                  type="checkbox"
                  class="accent-[#fb7299]"
                />
                <Users class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">
                    {{ sourceMode === "global" ? "UP 主粉丝" : "关注 UP 主" }}
                  </div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    {{
                      requirements.followers && normalizedFollowersMinDays
                        ? `满 ${normalizedFollowersMinDays} 天${sourceMode === "global" ? "" : " · 本人最准"}`
                        : sourceMode === "global"
                          ? "需 Cookie"
                          : "需 Cookie · 本人最准"
                    }}
                  </div>
                </div>
              </label>

              <!-- 转发（动态 & 视频） -->
              <label
                v-if="sourceMode !== 'global'"
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.reposts
                    ? 'bg-[#eef5ff] dark:bg-sky-500/18 border-[#4f8ff7] text-[#2e5ec4] dark:text-sky-300'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.reposts"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <Repeat2 class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">
                    {{ sourceMode === "video" ? "转发视频" : "转发动态" }}
                  </div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    需 Cookie
                  </div>
                </div>
              </label>

              <!-- 评论（动态 & 视频） -->
              <label
                v-if="sourceMode !== 'global'"
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.comments
                    ? 'bg-[#eef5ff] dark:bg-sky-500/18 border-[#4f8ff7] text-[#2e5ec4] dark:text-sky-300'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.comments"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <MessageSquare class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">
                    {{ sourceMode === "video" ? "评论视频" : "评论动态" }}
                  </div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    需 Cookie
                  </div>
                </div>
              </label>

              <!-- 弹幕（仅视频模式） -->
              <label
                v-if="sourceMode === 'video'"
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.danmaku
                    ? 'bg-[#eef5ff] dark:bg-sky-500/18 border-[#4f8ff7] text-[#2e5ec4] dark:text-sky-300'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.danmaku"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <MessageCircle class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">发送弹幕</div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    需 UP 本人 Cookie
                  </div>
                </div>
              </label>

              <!-- 点赞（动态 & 视频） -->
              <label
                v-if="sourceMode !== 'global'"
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.likes
                    ? 'bg-[#eef5ff] dark:bg-sky-500/18 border-[#4f8ff7] text-[#2e5ec4] dark:text-sky-300'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.likes"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <ThumbsUp class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">
                    {{ sourceMode === "video" ? "点赞视频" : "点赞动态" }}
                  </div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    {{
                      sourceMode === "video" ? "需 UP 本人 Cookie" : "需 Cookie"
                    }}
                  </div>
                </div>
              </label>

              <!-- 舰长（三模式通用） -->
              <label
                class="rounded-2xl p-3.5 border cursor-pointer transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.guards
                    ? 'bg-amber-50 dark:bg-amber-500/18 border-amber-400 text-amber-700 dark:text-amber-300'
                    : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
                "
              >
                <input
                  v-model="requirements.guards"
                  type="checkbox"
                  class="accent-amber-500"
                />
                <Anchor class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">大航海舰长</div>
                  <div class="text-[9px] opacity-70 leading-tight mt-0.5">
                    免 Cookie 可用
                  </div>
                </div>
              </label>

              <!-- 粉丝团（勾选舰长时置灰不可勾选） -->
              <label
                class="rounded-2xl p-3.5 border transition-all select-none flex items-center gap-2.5"
                :class="
                  requirements.guards
                    ? 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-400 dark:text-slate-500 opacity-55 cursor-not-allowed'
                    : requirements.fansClub
                      ? 'bg-[#eeecff] dark:bg-indigo-500/18 border-[#7c7cf6] text-[#5b5ce6] dark:text-indigo-300 cursor-pointer'
                      : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7] cursor-pointer'
                "
                :title="
                  requirements.guards
                    ? '已勾选大航海舰长（自动包含粉丝团），此项置灰不可选'
                    : '要求拥有该 UP 主粉丝团勋章（支持设定最低等级或无限制）'
                "
              >
                <input
                  v-model="requirements.fansClub"
                  type="checkbox"
                  :disabled="requirements.guards"
                  class="accent-[#7c7cf6] disabled:cursor-not-allowed"
                />
                <Heart class="w-4 h-4 shrink-0" />
                <div class="min-w-0">
                  <div class="text-xs font-bold leading-tight">粉丝团</div>
                  <div
                    v-if="requirements.guards"
                    class="text-[9px] leading-tight mt-0.5"
                  >
                    舰长已包含
                  </div>
                  <div
                    v-else
                    class="text-[9px] opacity-70 leading-tight mt-0.5"
                  >
                    {{
                      requirements.fansClub && normalizedFansClubMinLevel
                        ? `≥ ${normalizedFansClubMinLevel} 级${requirements.fansClubRequireLighted ? " · 需点亮" : ""}`
                        : requirements.fansClub &&
                            requirements.fansClubRequireLighted
                          ? "仅限灯牌点亮"
                          : "默认含熄灭灯牌"
                    }}
                  </div>
                </div>
              </label>
            </div>

            <!-- 动态 / 视频模式：部分功能仅本人发布才能正常工作的提示 -->
            <div
              v-if="sourceMode !== 'global'"
              class="rounded-2xl px-3.5 py-2.5 border text-[11px] leading-relaxed flex items-start gap-2 transition-colors"
              :class="
                (sourceMode === 'video' &&
                  (requirements.danmaku ||
                    requirements.likes ||
                    requirements.followers)) ||
                (sourceMode === 'dynamic' && requirements.followers)
                  ? 'bg-amber-50/90 dark:bg-amber-500/12 border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                  : 'bg-[#f4f8ff] dark:bg-sky-500/10 border-[#dbe8fb] dark:border-sky-500/25 text-slate-600 dark:text-slate-300'
              "
            >
              <AlertCircle class="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span v-if="sourceMode === 'dynamic'">
                <strong>提示：</strong>受 B 站接口权限限制，<strong
                  >「关注 UP 主」</strong
                >的完整精准核验仅对<strong>本人发布的动态</strong>才能正常工作（非本人发布仅可查前
                100 名粉丝及公开关注列表）；其余转发 / 评论 / 点赞 / 舰长 /
                粉丝团不限本人。
              </span>
              <span v-else>
                <strong>提示：</strong>受 B
                站接口权限限制，<strong>「发送弹幕」「点赞视频」</strong>以及<strong
                  >「关注 UP 主」</strong
                >的完整精准核验仅对<strong>本人发布的视频</strong>才能正常工作（非本人账号无法读取他人视频的弹幕发送者与点赞列表）；评论
                / 转发 / 舰长 / 粉丝团不限本人。
              </span>
            </div>

            <!-- 全局模式：B 站粉丝接口前 1000 位限制提示 -->
            <div
              v-if="sourceMode === 'global'"
              class="rounded-2xl px-3.5 py-2.5 border text-[11px] leading-relaxed flex items-start gap-2 transition-colors"
              :class="
                requirements.followers
                  ? 'bg-amber-50/90 dark:bg-amber-500/12 border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-200'
                  : 'bg-[#f4f8ff] dark:bg-sky-500/10 border-[#dbe8fb] dark:border-sky-500/25 text-slate-600 dark:text-slate-300'
              "
            >
              <AlertCircle class="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                <strong>提示：</strong>受 B
                站粉丝列表接口限制，全局抽选直接拉取<strong
                  >「UP 主粉丝」</strong
                >最多只能拿到最新的<strong>前 1000 位</strong
                >粉丝（仍允许继续抽选）；若同时勾选「大航海舰长」或「粉丝团」并开启快速通道，则会针对对应名单精准核验关注状态，不受
                1000 位上限影响。
              </span>
            </div>

            <!-- 抽选条件的关注时长门槛子配置 -->
            <div
              v-if="requirements.followers"
              class="rounded-2xl p-3.5 bg-[#fff4f8] dark:bg-[#fb7299]/10 border border-[#f8cbd9] dark:border-[#fb7299]/30 space-y-2"
            >
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-2 text-xs">
                  <Users class="w-3.5 h-3.5 text-[#fb7299] shrink-0" />
                  <span class="font-bold text-[#d94672] dark:text-[#ff98b6]">
                    关注时长门槛：
                  </span>
                  <span class="text-slate-500 dark:text-slate-400">满</span>
                  <input
                    :value="requirements.followersMinDays ?? ''"
                    @input="
                      handleSanitizeIntInput(
                        'reqFollowersDays',
                        ($event.target as HTMLInputElement).value,
                      )
                    "
                    type="number"
                    min="1"
                    max="3650"
                    step="1"
                    placeholder="不限"
                    class="bento-input w-20 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-[11px] text-slate-500 dark:text-slate-400">
                    天（留空不限）
                  </span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    @click="requirements.followersMinDays = null"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer"
                    :class="
                      normalizedFollowersMinDays === null
                        ? 'bg-[#fb7299] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] text-slate-600 dark:text-slate-300 border border-[#dce6f5] dark:border-[#2a3956]'
                    "
                  >
                    不限
                  </button>
                  <button
                    v-for="d in [7, 30, 90, 365]"
                    :key="d"
                    type="button"
                    @click="requirements.followersMinDays = d"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer"
                    :class="
                      normalizedFollowersMinDays === d
                        ? 'bg-[#fb7299] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] text-slate-600 dark:text-slate-300 border border-[#dce6f5] dark:border-[#2a3956]'
                    "
                  >
                    ≥ {{ d }} 天
                  </button>
                </div>
              </div>
              <p class="text-[10px] text-slate-400 dark:text-slate-500">
                按 B 站关注时间戳实时计算，调整天数直接复用本地 24
                小时缓存，无需重拉接口
              </p>
            </div>

            <!-- 抽选条件的粉丝团等级与点亮状态子配置 -->
            <div
              v-if="requirements.fansClub && !requirements.guards"
              class="rounded-2xl p-3.5 bg-[#f4f3ff] dark:bg-indigo-500/12 border border-[#d6d4ff] dark:border-indigo-500/30 space-y-2.5"
            >
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <div class="flex items-center gap-2 text-xs">
                  <Heart class="w-3.5 h-3.5 text-[#7c7cf6] shrink-0" />
                  <span class="font-bold text-[#5353d9] dark:text-indigo-200">
                    粉丝团等级门槛：
                  </span>
                  <span class="text-slate-500 dark:text-slate-400">≥</span>
                  <input
                    :value="requirements.fansClubMinLevel ?? ''"
                    @input="
                      handleSanitizeIntInput(
                        'reqFansClub',
                        ($event.target as HTMLInputElement).value,
                      )
                    "
                    type="number"
                    min="1"
                    max="40"
                    step="1"
                    placeholder="不限"
                    class="bento-input w-20 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-[11px] text-slate-500 dark:text-slate-400">
                    级（留空不限）
                  </span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    @click="requirements.fansClubMinLevel = null"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer"
                    :class="
                      normalizedFansClubMinLevel === null
                        ? 'bg-[#7c7cf6] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] text-slate-600 dark:text-slate-300 border border-[#dce6f5] dark:border-[#2a3956]'
                    "
                  >
                    无限制
                  </button>
                  <button
                    v-for="lv in [5, 10, 15, 20]"
                    :key="lv"
                    type="button"
                    @click="requirements.fansClubMinLevel = lv"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer"
                    :class="
                      normalizedFansClubMinLevel === lv
                        ? 'bg-[#7c7cf6] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] text-slate-600 dark:text-slate-300 border border-[#dce6f5] dark:border-[#2a3956]'
                    "
                  >
                    ≥ {{ lv }} 级
                  </button>
                </div>
              </div>

              <label
                class="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none pt-1 border-t border-indigo-200/60 dark:border-indigo-500/20"
              >
                <input
                  v-model="requirements.fansClubRequireLighted"
                  type="checkbox"
                  class="accent-[#7c7cf6]"
                />
                <span class="font-semibold">要求灯牌处于点亮状态</span>
                <span class="text-[10px] text-slate-400">
                  （不勾选则无论点亮或熄灭均有效）
                </span>
              </label>
            </div>

            <!-- UP 主本人参与开关（默认忽略 UP 主自己；勾选后直通筛选池） -->
            <label
              class="rounded-2xl p-3.5 border transition-all select-none flex items-start gap-2.5 cursor-pointer"
              :class="
                requirements.includeUpOwner
                  ? 'bg-[#eef8ff] dark:bg-sky-500/14 border-[#4f8ff7] text-slate-700 dark:text-slate-100'
                  : 'bento-tile text-slate-600 dark:text-slate-300 hover:border-[#b9d4f7]'
              "
            >
              <input
                v-model="requirements.includeUpOwner"
                type="checkbox"
                class="accent-[#4f8ff7] mt-0.5 shrink-0"
              />
              <div class="min-w-0 flex-1 space-y-0.5">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs font-bold">
                    允许 UP 主自己参与抽选
                  </span>
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                    :class="
                      requirements.includeUpOwner
                        ? 'bg-[#4f8ff7]/15 text-[#2e5ec4] dark:text-sky-300'
                        : 'bg-slate-200/75 dark:bg-white/10 text-slate-500 dark:text-slate-400'
                    "
                  >
                    {{
                      requirements.includeUpOwner
                        ? "已开启 · UP 主直通入池"
                        : "默认忽略 UP 主自己"
                    }}
                  </span>
                </div>
                <p
                  class="text-[10px] leading-relaxed text-slate-500 dark:text-slate-400"
                >
                  未勾选时默认忽略 UP 主自己；勾选后只要 UP
                  主本人符合其余抽选参与要求（自动忽略“关注 UP
                  主”条件），存在即直接进入最终抽选池，不经过过滤条件与免去规则。
                </p>
              </div>
            </label>
          </section>
        </div>

        <!-- 卡片 4：本机过滤条件 + 免去条件 -->
        <section class="bento-card p-6 space-y-4">
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2.5">
              <div
                class="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 flex items-center justify-center"
              >
                <SlidersHorizontal class="w-4 h-4" />
              </div>
              <div>
                <h2
                  class="text-sm font-bold text-slate-800 dark:text-slate-100"
                >
                  4. 过滤条件与免去规则（三模式通用）
                </h2>
                <p class="text-[11px] text-slate-400">
                  过滤后会自动弹出被筛除用户「头像 +
                  昵称」审核窗口，确认后才进入抽选
                </p>
              </div>
            </div>
          </div>

          <!-- 四项基础过滤条件 -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            <label
              class="bento-tile p-4 flex items-start gap-3 cursor-pointer hover:border-[#b9d4f7]"
            >
              <input
                v-model="filters.excludePureLotteryReposts"
                type="checkbox"
                class="accent-[#fb7299] mt-0.5"
              />
              <div class="space-y-1">
                <div
                  class="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  近 5 条动态不全为转发抽奖
                </div>
                <p class="text-[11px] text-slate-400 leading-relaxed">
                  拉取候选人最近 5 条动态，筛除全部为转发抽奖的纯羊毛号
                </p>
              </div>
            </label>

            <div class="bento-tile p-4 space-y-2.5">
              <label class="flex items-center gap-2.5 cursor-pointer">
                <input
                  v-model="filters.enableMinLevel"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <span
                  class="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  账号等级不低于 LV.{{ filters.minLevel }}
                </span>
              </label>
              <div class="flex items-center gap-1.5 pl-6 flex-wrap">
                <button
                  v-for="lv in [1, 2, 3, 4, 5, 6]"
                  :key="lv"
                  type="button"
                  :disabled="!filters.enableMinLevel"
                  @click="filters.minLevel = lv"
                  class="px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  :class="
                    filters.enableMinLevel && filters.minLevel === lv
                      ? 'bg-[#4f8ff7] text-white shadow-sm'
                      : 'bg-white dark:bg-[#151d2e] text-slate-600 dark:text-slate-300 border border-[#dce6f5] dark:border-[#2a3956]'
                  "
                >
                  LV.{{ lv }}
                </button>
              </div>
            </div>

            <div class="bento-tile p-4 space-y-2.5">
              <label class="flex items-center gap-2.5 cursor-pointer">
                <input
                  v-model="filters.enableFollowingLimit"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <span
                  class="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  已关注 UP 主数量限制
                </span>
              </label>
              <div
                class="grid grid-cols-2 gap-2.5 pl-6 text-xs"
                :class="{
                  'opacity-45 pointer-events-none':
                    !filters.enableFollowingLimit,
                }"
              >
                <div>
                  <label class="block text-[10px] text-slate-400 mb-1">
                    最少关注（留空不限）
                  </label>
                  <input
                    v-model.number="filters.minFollowing"
                    type="number"
                    min="0"
                    placeholder="不限"
                    class="bento-input py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label class="block text-[10px] text-slate-400 mb-1">
                    最多关注（防狂关号）
                  </label>
                  <input
                    v-model.number="filters.maxFollowing"
                    type="number"
                    min="0"
                    placeholder="例如 1500"
                    class="bento-input py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>

            <div class="bento-tile p-4 space-y-2.5">
              <label class="flex items-center gap-2.5 cursor-pointer">
                <input
                  v-model="filters.enableFollowerLimit"
                  type="checkbox"
                  class="accent-[#4f8ff7]"
                />
                <span
                  class="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  账号粉丝数限制
                </span>
              </label>
              <div
                class="grid grid-cols-2 gap-2.5 pl-6 text-xs"
                :class="{
                  'opacity-45 pointer-events-none':
                    !filters.enableFollowerLimit,
                }"
              >
                <div>
                  <label class="block text-[10px] text-slate-400 mb-1">
                    最少粉丝（留空不限）
                  </label>
                  <input
                    v-model.number="filters.minFollower"
                    type="number"
                    min="0"
                    placeholder="例如 5"
                    class="bento-input py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label class="block text-[10px] text-slate-400 mb-1">
                    最多粉丝（留空不限）
                  </label>
                  <input
                    v-model.number="filters.maxFollower"
                    type="number"
                    min="0"
                    placeholder="不限"
                    class="bento-input py-1.5 text-xs"
                  />
                </div>
              </div>
            </div>
          </div>

          <!-- 过滤免去条件（白名单保护） -->
          <div
            class="rounded-2xl p-4 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/25 space-y-3 transition-opacity"
            :class="{ 'opacity-60': !isLocalFilterEnabled }"
          >
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <div class="flex items-center gap-2">
                <ShieldCheck
                  class="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0"
                />
                <span
                  class="text-xs font-bold text-emerald-800 dark:text-emerald-200"
                >
                  过滤免去条件（满足任意项即直接保留，不被上述规则筛除）
                </span>
              </div>
              <span
                v-if="!isLocalFilterEnabled"
                class="text-[10px] text-slate-400"
              >
                开启上方任意一项过滤条件后生效
              </span>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
              <label
                class="rounded-2xl p-3 bg-white/85 dark:bg-[#151d2e]/90 border border-emerald-200/70 dark:border-emerald-500/25 flex items-start gap-2.5 cursor-pointer hover:border-emerald-400 transition-colors"
              >
                <input
                  v-model="filters.exemptGuards"
                  type="checkbox"
                  class="accent-emerald-500 mt-0.5"
                />
                <div class="space-y-0.5">
                  <div
                    class="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5"
                  >
                    <Anchor class="w-3.5 h-3.5 text-amber-500" />
                    <span>是该 UP 主的大航海舰长则保留</span>
                  </div>
                  <p class="text-[11px] text-slate-400">
                    总督 / 提督 / 舰长成员免去全部过滤检查，直接入池
                  </p>
                </div>
              </label>

              <!-- 免去 2：粉丝团（勾选舰长时自动取消并置灰不可选；灯牌无论是否熄灭都算） -->
              <div
                class="rounded-2xl p-3 border space-y-2.5 transition-all"
                :class="
                  filters.exemptGuards
                    ? 'bg-slate-100/80 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 opacity-55 cursor-not-allowed'
                    : 'bg-white/85 dark:bg-[#151d2e]/90 border-emerald-200/70 dark:border-emerald-500/25'
                "
                :title="
                  filters.exemptGuards
                    ? '已勾选大航海舰长免去过滤（舰长已包含粉丝团），此项置灰不可选'
                    : '拥有该 UP 主的粉丝团即直接保留（灯牌无论是否熄灭都算）'
                "
              >
                <label
                  class="flex items-start gap-2.5"
                  :class="
                    filters.exemptGuards
                      ? 'cursor-not-allowed'
                      : 'cursor-pointer'
                  "
                >
                  <input
                    v-model="filters.exemptFansClub"
                    type="checkbox"
                    :disabled="filters.exemptGuards"
                    class="accent-emerald-500 mt-0.5 disabled:cursor-not-allowed"
                  />
                  <div class="space-y-0.5">
                    <div
                      class="text-xs font-bold flex items-center gap-1.5 flex-wrap"
                      :class="
                        filters.exemptGuards
                          ? 'text-slate-400 dark:text-slate-500'
                          : 'text-slate-700 dark:text-slate-200'
                      "
                    >
                      <Heart class="w-3.5 h-3.5 text-[#7c7cf6]" />
                      <span>拥有该 UP 主的粉丝团则保留</span>
                      <span
                        v-if="filters.exemptGuards"
                        class="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200/80 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                      >
                        舰长已包含
                      </span>
                    </div>
                    <p class="text-[11px] text-slate-400">
                      灯牌无论是否熄灭均算；可限制等级 ≥
                      指定整数，留空则不限等级
                    </p>
                  </div>
                </label>

                <div
                  class="pl-6 flex items-center gap-1.5 flex-wrap text-xs"
                  :class="{
                    'opacity-45 pointer-events-none':
                      filters.exemptGuards || !filters.exemptFansClub,
                  }"
                >
                  <span class="text-[11px] text-slate-500 dark:text-slate-400">
                    等级 ≥
                  </span>
                  <input
                    :value="filters.exemptFansClubMinLevel ?? ''"
                    @input="
                      handleSanitizeIntInput(
                        'exemptFansClub',
                        ($event.target as HTMLInputElement).value,
                      )
                    "
                    type="number"
                    min="1"
                    max="40"
                    step="1"
                    placeholder="不限"
                    class="bento-input w-18 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-[11px] text-slate-500 dark:text-slate-400">
                    级
                  </span>
                  <button
                    type="button"
                    @click="filters.exemptFansClubMinLevel = null"
                    class="px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer"
                    :class="
                      normalizedExemptFansClubMinLevel === null
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[#f1f5fb] dark:bg-[#1e2a42] text-slate-500 dark:text-slate-300'
                    "
                  >
                    不限
                  </button>
                  <button
                    v-for="lv in [5, 10, 15]"
                    :key="lv"
                    type="button"
                    @click="filters.exemptFansClubMinLevel = lv"
                    class="px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer"
                    :class="
                      normalizedExemptFansClubMinLevel === lv
                        ? 'bg-emerald-500 text-white'
                        : 'bg-[#f1f5fb] dark:bg-[#1e2a42] text-slate-500 dark:text-slate-300'
                    "
                  >
                    ≥{{ lv }}
                  </button>
                </div>

                <label
                  class="pl-6 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none"
                  :class="{
                    'opacity-45 pointer-events-none':
                      filters.exemptGuards || !filters.exemptFansClub,
                  }"
                >
                  <input
                    v-model="filters.exemptFansClubRequireLighted"
                    type="checkbox"
                    :disabled="filters.exemptGuards || !filters.exemptFansClub"
                    class="accent-emerald-500 disabled:cursor-not-allowed"
                  />
                  <span class="font-semibold">要求灯牌处于点亮状态</span>
                  <span class="text-[10px] text-slate-400">
                    （不勾选则熄灭也算）
                  </span>
                </label>
              </div>
            </div>
          </div>
        </section>

        <!-- 卡片 5：本机 B 站 Cookie 凭证与非对称签名安全保护 -->
        <section class="bento-card p-6 space-y-4">
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2.5">
              <div
                class="w-8 h-8 rounded-xl bg-[#fdebf1] dark:bg-[#fb7299]/18 text-[#fb7299] flex items-center justify-center"
              >
                <KeyRound class="w-4 h-4" />
              </div>
              <div>
                <h2
                  class="text-sm font-bold text-slate-800 dark:text-slate-100"
                >
                  5. B 站登录态 / Cookie 凭证
                </h2>
                <p class="text-[11px] text-slate-400">
                  仅授权域 biliselection.nanorocky.top 可经 ECDSA P-256 + 1
                  秒混淆时间戳调用插件，绝不上传后端
                </p>
              </div>
            </div>

            <!-- 动态必填 / 可选状态标签 -->
            <span
              v-if="isCookieRequired"
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-[#fdebf1] dark:bg-[#fb7299]/18 text-[#d94672] dark:text-[#ff98b6] border border-[#fac6d7] dark:border-[#fb7299]/35"
            >
              <Lock class="w-3 h-3" />
              <span>
                <template v-if="sourceMode === 'global'">
                  必填 · 全局抽选直接调用当前登录账号
                </template>
                <template v-else>
                  必填 · 已选
                  {{ cookieRequiredReasons.join("、") }}
                </template>
              </span>
            </span>
            <span
              v-else
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-500/30"
            >
              <ShieldCheck class="w-3.5 h-3.5" />
              <span>可选 · 当前仅需公开榜单，可免 Cookie 直接运行</span>
            </span>
          </div>

          <!-- 未安装/需升级安全桥接的引导 -->
          <div
            v-if="!bridgeV3Ready"
            class="rounded-2xl p-3.5 bg-amber-50/90 dark:bg-amber-500/12 border border-amber-200/90 dark:border-amber-500/30 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs overflow-hidden"
          >
            <div
              class="flex items-start sm:items-center gap-2 text-amber-800 dark:text-amber-200 min-w-0 flex-1"
            >
              <AlertCircle class="w-4 h-4 shrink-0 mt-0.5 sm:mt-0" />
              <span class="break-words leading-relaxed">
                {{
                  bridgeVersion
                    ? `当前油猴桥接脚本为旧版 v${bridgeVersion}，请升级至 ${latestBridgeLabel} 以启用最新签名校验与缓存优化~`
                    : "首次使用请先安装配套安全油猴脚本（Tampermonkey / ScriptCat），安装并刷新后即可直连 B 站~"
                }}
              </span>
            </div>
            <div
              class="flex items-center gap-2 flex-wrap w-full sm:w-auto max-w-full"
            >
              <a
                :href="BRIDGE_GREASYFORK_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-500 text-white hover:brightness-105 transition-all whitespace-nowrap max-w-full"
                title="前往 GreasyFork 脚本页安装（支持自动更新与版本记录）"
              >
                <Download class="w-3.5 h-3.5 shrink-0" />
                <span>{{
                  bridgeVersion
                    ? `立即升级至 ${latestBridgeLabel}`
                    : `GreasyFork 一键安装 ${latestBridgeLabel}`
                }}</span>
              </a>
              <a
                :href="BRIDGE_GITHUB_RAW_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[11px] font-bold bg-white/90 dark:bg-[#1a2439] text-amber-800 dark:text-amber-200 border border-amber-300/80 dark:border-amber-500/40 hover:border-amber-500 transition-all whitespace-nowrap max-w-full"
                title="经 GitHub Raw 源一键触发油猴安装 / 更新"
              >
                <Download class="w-3.5 h-3.5 shrink-0" />
                <span>GitHub 安装源</span>
              </a>
              <a
                :href="BRIDGE_GITHUB_BLOB_URL"
                target="_blank"
                rel="noopener noreferrer"
                class="inline-flex items-center gap-1 px-1 py-1 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:underline whitespace-nowrap"
                title="在 GitHub 上审阅完整脚本源码"
              >
                <span>查看源码</span>
                <ExternalLink class="w-3 h-3 shrink-0" />
              </a>
            </div>
          </div>

          <!-- 已就绪时的备用安装源与源码审阅入口 -->
          <div
            v-else
            class="flex items-center justify-start sm:justify-end gap-x-3 gap-y-1.5 flex-wrap text-[11px] text-slate-400 dark:text-slate-500"
          >
            <span>
              安全桥接 v{{ bridgeVersion }} 已就绪{{
                bridgeUpdateAvailable ? `（可更新至 ${latestBridgeLabel}）` : ""
              }}
            </span>
            <a
              :href="BRIDGE_GREASYFORK_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="text-emerald-600 dark:text-emerald-400 hover:underline inline-flex items-center gap-1"
            >
              <span>GreasyFork</span>
              <ExternalLink class="w-3 h-3" />
            </a>
            <a
              :href="BRIDGE_GITHUB_RAW_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="text-[#4f8ff7] hover:underline inline-flex items-center gap-1"
            >
              <span>GitHub 安装源</span>
            </a>
            <a
              :href="BRIDGE_GITHUB_BLOB_URL"
              target="_blank"
              rel="noopener noreferrer"
              class="text-slate-500 dark:text-slate-400 hover:text-[#4f8ff7] hover:underline inline-flex items-center gap-1"
            >
              <span>GitHub 源码</span>
              <ExternalLink class="w-3 h-3" />
            </a>
          </div>

          <!-- 推荐方式：无感调用浏览器已登录 B 站 Cookie 开关 -->
          <div
            class="rounded-2xl p-4 border transition-all space-y-3"
            :class="
              useBrowserCookie
                ? 'bg-[#eef5ff]/85 dark:bg-sky-500/12 border-[#4f8ff7]'
                : 'bento-tile'
            "
          >
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-1 min-w-0">
                <div
                  class="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap"
                >
                  <span>无感调用当前浏览器已登录的 B 站账号 Cookie</span>
                  <span
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#fdebf1] dark:bg-[#fb7299]/20 text-[#e0527b] dark:text-[#ff98b6]"
                  >
                    推荐 · 免复制
                  </span>
                </div>
                <p class="text-[11px] text-slate-500 dark:text-slate-400">
                  开启后由签名验证通过的油猴脚本复用浏览器 bilibili.com 会话（含
                  HttpOnly SESSDATA），网页 JS 无法读取您的原始 Cookie。
                </p>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="useBrowserCookie"
                @click="useBrowserCookie = !useBrowserCookie"
                class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer"
                :class="
                  useBrowserCookie
                    ? 'bg-gradient-to-r from-[#fb7299] to-[#4f8ff7]'
                    : 'bg-slate-300 dark:bg-slate-700'
                "
              >
                <span
                  class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                  :class="useBrowserCookie ? 'translate-x-6' : 'translate-x-1'"
                />
              </button>
            </div>

            <!-- 开启开关后的本机账号实时检测结果 -->
            <div
              v-if="useBrowserCookie"
              class="pt-2 border-t border-sky-200/60 dark:border-sky-500/20 flex items-center justify-between gap-3 flex-wrap"
            >
              <div
                v-if="isCheckingAuth"
                class="flex items-center gap-2 text-xs text-slate-500"
              >
                <Loader2 class="w-3.5 h-3.5 animate-spin text-[#4f8ff7]" />
                <span
                  >正在经非对称签名校验并检测浏览器 bilibili.com 登录态...</span
                >
              </div>

              <div
                v-else-if="authStatus?.isLogin"
                class="flex items-center gap-2.5 min-w-0"
              >
                <UserAvatar
                  :src="authStatus.face"
                  :name="authStatus.uname"
                  :uid="authStatus.uid"
                  size-class="w-8 h-8 text-xs"
                />
                <div class="min-w-0 text-xs">
                  <div
                    class="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 flex-wrap"
                  >
                    <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
                    <span class="truncate">{{ authStatus.uname }}</span>
                    <span class="text-[10px] font-mono opacity-80">
                      UID {{ authStatus.uid }} · LV.{{ authStatus.level }}
                    </span>
                  </div>
                  <div class="text-[10px] text-slate-400">
                    若所抽动态/视频为该账号发布，关注校验、视频弹幕与收到的赞将自动启用
                    UP 本人精准模式
                  </div>
                </div>
              </div>

              <div
                v-else
                class="flex items-center gap-2 text-xs text-amber-700 dark:text-amber-300 flex-wrap"
              >
                <AlertCircle class="w-3.5 h-3.5 shrink-0" />
                <span>{{
                  authCheckError ||
                  "暂未检测到 B 站登录态，请先在同浏览器登录 bilibili.com"
                }}</span>
                <a
                  href="https://www.bilibili.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="inline-flex items-center gap-1 underline font-semibold"
                >
                  <span>去登录 B 站</span>
                  <ExternalLink class="w-3 h-3" />
                </a>
              </div>

              <button
                type="button"
                :disabled="isCheckingAuth"
                @click="verifyLocalAuth"
                class="btn-ghost text-[11px] px-3 py-1 border border-sky-200 dark:border-sky-500/35 shrink-0"
              >
                <RefreshCw
                  class="w-3 h-3"
                  :class="{ 'animate-spin': isCheckingAuth }"
                />
                <span>重新检测</span>
              </button>
            </div>
          </div>

          <!-- 备选方式：手动填写 Cookie -->
          <div v-if="!useBrowserCookie" class="bento-tile p-4 space-y-3">
            <div class="flex items-center justify-between gap-2 flex-wrap">
              <label
                class="text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                或手动填写 B 站 Cookie（{{
                  isCookieRequired ? "必填" : "可选"
                }}，仅保存在本页内存，刷新即清除）
              </label>
              <div class="flex items-center gap-2">
                <button
                  type="button"
                  @click="showManualCookieText = !showManualCookieText"
                  class="text-[11px] text-slate-500 hover:text-[#4f8ff7] inline-flex items-center gap-1 cursor-pointer"
                >
                  <EyeOff v-if="showManualCookieText" class="w-3.5 h-3.5" />
                  <Eye v-else class="w-3.5 h-3.5" />
                  <span>{{ showManualCookieText ? "隐藏" : "显示" }}</span>
                </button>
                <button
                  v-if="manualCookie.trim()"
                  type="button"
                  :disabled="isCheckingAuth"
                  @click="verifyLocalAuth"
                  class="text-[11px] font-semibold text-[#4f8ff7] hover:underline cursor-pointer"
                >
                  校验 Cookie
                </button>
                <button
                  v-if="manualCookie.trim()"
                  type="button"
                  @click="manualCookie = ''"
                  class="text-[11px] text-rose-500 hover:underline cursor-pointer"
                >
                  清空
                </button>
              </div>
            </div>

            <input
              v-model="manualCookie"
              :type="showManualCookieText ? 'text' : 'password'"
              autocomplete="off"
              spellcheck="false"
              placeholder="粘贴包含 SESSDATA=...; DedeUserID=...; bili_jct=... 的完整 Cookie 字符串（或直接打开上方无感开关）"
              class="bento-input text-xs font-mono"
            />

            <div
              v-if="authStatus?.isLogin && !useBrowserCookie"
              class="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 class="w-3.5 h-3.5 shrink-0" />
              <span>
                校验通过：{{ authStatus.uname }}（UID {{ authStatus.uid }}）
              </span>
            </div>
            <div
              v-else-if="authCheckError && !useBrowserCookie"
              class="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-300"
            >
              <AlertCircle class="w-3.5 h-3.5 shrink-0" />
              <span>{{ authCheckError }}</span>
            </div>

            <div class="pt-1 border-t border-[#e3ecf9] dark:border-[#24314a]">
              <button
                type="button"
                @click="showCookieGuide = !showCookieGuide"
                class="w-full flex items-center justify-between text-[11px] font-semibold text-[#4f8ff7] hover:opacity-85 cursor-pointer py-1"
              >
                <span
                  >不知道怎么获取 B 站 Cookie？点此查看详细图文步骤指引</span
                >
                <ChevronUp v-if="showCookieGuide" class="w-3.5 h-3.5" />
                <ChevronDown v-else class="w-3.5 h-3.5" />
              </button>

              <div
                v-if="showCookieGuide"
                class="mt-2 rounded-2xl p-3.5 bg-white/85 dark:bg-[#151d2e]/90 border border-[#dce6f5] dark:border-[#2a3956] text-[11px] text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed"
              >
                <p class="font-semibold text-[#fb7299]">
                  💡 最省事的方法：直接打开上方「无感调用当前浏览器已登录的 B
                  站账号 Cookie」开关即可，完全不需要手动复制！
                </p>
                <p class="font-semibold text-slate-700 dark:text-slate-200">
                  若需手动复制其他账号的 Cookie，请按以下 4 步操作：
                </p>
                <ol class="list-decimal list-inside space-y-1">
                  <li>
                    在浏览器打开
                    <a
                      href="https://www.bilibili.com/"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="text-[#4f8ff7] underline"
                      >bilibili.com</a
                    >
                    并登录目标账号（抽关注 / 视频弹幕 / 视频点赞请登录 UP
                    主本人账号）；
                  </li>
                  <li>
                    按键盘
                    <kbd
                      class="px-1.5 py-0.5 rounded bg-slate-200/80 dark:bg-slate-700 font-mono text-[10px]"
                      >F12</kbd
                    >
                    打开开发者工具，切到顶部
                    <strong>「网络 / Network」</strong> 面板并筛选
                    <strong>「Fetch/XHR」</strong>；
                  </li>
                  <li>
                    刷新页面，点击任意一条发往
                    <code class="font-mono text-[#4f8ff7]"
                      >api.bilibili.com</code
                    >
                    的请求（例如 <code class="font-mono">nav</code>）；
                  </li>
                  <li>
                    在右侧
                    <strong
                      >「标头 / Headers」→「请求标头 / Request Headers」</strong
                    >
                    中复制完整的 <code class="font-mono">Cookie:</code> 值（含
                    <code class="font-mono">SESSDATA</code> 与
                    <code class="font-mono">DedeUserID</code
                    >）粘贴至上方输入框即可。
                  </li>
                </ol>
              </div>
            </div>
          </div>
        </section>

        <!-- 卡片 6：高级设置 -->
        <section class="bento-card p-6 space-y-4">
          <div class="flex items-center justify-between gap-3 flex-wrap">
            <div class="flex items-center gap-2.5">
              <div
                class="w-8 h-8 rounded-xl bg-violet-50 dark:bg-violet-500/18 text-violet-600 dark:text-violet-300 flex items-center justify-center shrink-0"
              >
                <Settings2 class="w-4 h-4" />
              </div>
              <div>
                <h2
                  class="text-sm font-bold text-slate-800 dark:text-slate-100"
                >
                  6. 高级设置
                </h2>
                <p class="text-[11px] text-slate-400">
                  针对大粉丝量 UP 主与特殊抽选场景的接口调度策略
                </p>
              </div>
            </div>
          </div>

          <!-- 关注状态快速校验通道开关 -->
          <div
            class="rounded-2xl p-4 border transition-all space-y-2.5"
            :class="
              needsFullFollowersScan
                ? 'bg-slate-100/80 dark:bg-slate-800/55 border-slate-200 dark:border-slate-700 opacity-65'
                : fastFollowerCheck
                  ? 'bg-[#f4f3ff]/85 dark:bg-violet-500/12 border-[#7c7cf6] dark:border-violet-400/60'
                  : 'bento-tile'
            "
          >
            <div class="flex items-center justify-between gap-4">
              <div class="space-y-1 min-w-0">
                <div
                  class="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 flex-wrap"
                >
                  <Zap
                    class="w-3.5 h-3.5 shrink-0"
                    :class="
                      needsFullFollowersScan
                        ? 'text-slate-400'
                        : fastFollowerCheck
                          ? 'text-[#7c7cf6]'
                          : 'text-slate-400'
                    "
                  />
                  <span>关注状态快速校验通道</span>
                  <span
                    v-if="needsFullFollowersScan"
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/85 dark:bg-slate-700 text-slate-500 dark:text-slate-300"
                  >
                    需完整拉取粉丝列表
                  </span>
                  <span
                    v-else-if="fastFollowerCheck"
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#eeecff] dark:bg-violet-500/20 text-[#5b5ce6] dark:text-violet-300"
                  >
                    默认开启 · 仅限 UP 主本人
                  </span>
                  <span
                    v-else
                    class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-200/75 dark:bg-white/10 text-slate-500 dark:text-slate-400"
                  >
                    已关闭 · 遍历粉丝列表
                  </span>
                </div>
                <p
                  class="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400"
                >
                  <template v-if="needsFullFollowersScan">
                    当前仅选择了「{{
                      sourceMode === "global" ? "UP 主粉丝" : "关注 UP 主"
                    }}」，已需要完整遍历粉丝列表，快速通道不可用。
                  </template>
                  <template v-else>
                    仅在勾选「关注 UP 主 / UP
                    主粉丝」时生效。开启后跳过粉丝列表翻页，按 20 人/批直查 B
                    站双向关系接口（互关自动校准关注时间），仅 UP 主本人可用。
                  </template>
                </p>
              </div>

              <button
                type="button"
                role="switch"
                :aria-checked="fastFollowerCheck"
                :disabled="needsFullFollowersScan"
                @click="fastFollowerCheck = !fastFollowerCheck"
                class="relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                :class="
                  fastFollowerCheck && !needsFullFollowersScan
                    ? 'bg-gradient-to-r from-[#7c7cf6] to-[#4f8ff7]'
                    : 'bg-slate-300 dark:bg-slate-700'
                "
                :title="
                  needsFullFollowersScan
                    ? '当前需要完整拉取粉丝列表，快速通道已自动关闭'
                    : fastFollowerCheck
                      ? '点击关闭关注状态快速校验通道'
                      : '点击开启关注状态快速校验通道'
                "
              >
                <span
                  class="inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform"
                  :class="
                    fastFollowerCheck && !needsFullFollowersScan
                      ? 'translate-x-6'
                      : 'translate-x-1'
                  "
                />
              </button>
            </div>
          </div>
        </section>

        <!-- 错误提示 -->
        <div
          v-if="errorBanner"
          class="rounded-2xl p-4 bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2.5"
        >
          <AlertCircle class="w-4 h-4 shrink-0" />
          <span>{{ errorBanner }}</span>
        </div>

        <!-- 实时本机直连与过滤进度卡片 -->
        <div
          v-if="isCollecting && progressInfo"
          class="bento-card p-5 space-y-3"
        >
          <div class="flex items-center justify-between gap-2 text-xs">
            <span
              class="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200"
            >
              <Loader2 class="w-4 h-4 animate-spin text-[#fb7299]" />
              <span>{{ progressInfo.message }}</span>
            </span>
            <button
              type="button"
              @click="handleCancelCollect"
              class="text-rose-500 hover:underline cursor-pointer"
            >
              取消
            </button>
          </div>
          <div
            class="w-full h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden"
          >
            <div
              class="h-full bg-gradient-to-r from-[#fb7299] via-[#7c7cf6] to-[#38bdf8] transition-all duration-300"
              :style="{
                width: progressInfo.total
                  ? `${Math.min(100, Math.max(8, Math.round((progressInfo.current / progressInfo.total) * 100)))}%`
                  : '45%',
              }"
            />
          </div>
        </div>

        <!-- 主确认动作按钮区 -->
        <div class="flex flex-col items-center gap-2.5 pt-1">
          <div class="flex items-center justify-center gap-3 flex-wrap">
            <button
              type="button"
              :disabled="
                isCollecting ||
                !hasValidTargetForSubmit ||
                requiredDims.length === 0
              "
              @click="handleStartCollect(false)"
              class="btn-bili text-sm px-10 py-3.5"
            >
              <Loader2 v-if="isCollecting" class="w-4 h-4 animate-spin" />
              <Sparkles v-else class="w-4 h-4" />
              <span>{{
                isCollecting
                  ? "正在拉取数据与过滤..."
                  : cachedPreview && missingDimsHint.length === 0
                    ? "使用缓存 · 秒速进入过滤审核"
                    : "确认规则 · 拉取数据与过滤"
              }}</span>
            </button>

            <button
              v-if="currentTargetCacheKey && cachedPreview && !isCollecting"
              type="button"
              :disabled="requiredDims.length === 0"
              @click="handleStartCollect(true)"
              class="btn-ghost text-xs px-5 py-3.5 border border-[#c7dcff] dark:border-sky-500/40 bg-white/80 dark:bg-[#172236] text-[#2e5ec4] dark:text-sky-300 font-bold"
              title="忽略全部 24 小时缓存，重新拉取最新数据"
            >
              <RefreshCw class="w-4 h-4" />
              <span>重新载入（忽略缓存）</span>
            </button>
          </div>

          <p class="text-[11px] text-slate-400 dark:text-slate-500 text-center">
            <template v-if="activeAuth.mode === 'browser'">
              当前模式：无感使用浏览器登录态 · ECDSA P-256 1 秒签名直连
            </template>
            <template v-else-if="activeAuth.mode === 'manual'">
              当前模式：手动填写 Cookie · ECDSA P-256 1 秒签名直连
            </template>
            <template v-else>
              当前模式：无 Cookie 游客模式{{
                isCookieRequired ? "（请先开启或填写 Cookie）" : ""
              }}
            </template>
          </p>
        </div>
      </div>

      <!-- ================= 视图 B：正式抽选与趣味筛人舞台 ================= -->
      <DrawStage
        v-else-if="stageDetail"
        :detail="stageDetail"
        :initial-pool="stagePool"
        :target-winner-count="stageWinnerCount"
        @back="currentView = 'setup'"
      />
    </main>

    <!-- 过滤审核确认弹窗 -->
    <FilteredReviewModal
      :open="showReviewModal"
      :total-before-filter="pendingTotalBeforeFilter"
      :passed-count="pendingPassedPool.length"
      :winner-count="pendingWinnerCount"
      :winner-rule="winnerRule"
      :filtered-out="pendingFilteredOut"
      :exempted="pendingExempted"
      :warnings="pendingWarnings"
      :used-cache="pendingUsedCache"
      :is-demo-mode="pendingIsDemo"
      @confirm="handleConfirmReview"
      @cancel="handleCancelReview"
      @reload="handleReloadIgnoreCache"
    />

    <!-- 非当前登录 B 站账号内容提醒确认弹窗 -->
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
          v-if="ownerMismatchPrompt"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          @click.self="handleCancelOwnerMismatch"
        >
          <div class="bento-card w-full max-w-lg overflow-hidden">
            <div
              class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-2xl bg-amber-100/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0"
                >
                  <AlertTriangle class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <h3
                    class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{
                      ownerMismatchPrompt.isLoggedIn
                        ? "目标内容非当前登录账号本人发布"
                        : "当前未登录 B 站账号"
                    }}
                  </h3>
                  <p
                    class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
                  >
                    {{ ownerMismatchPrompt.targetLabel }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                @click="handleCancelOwnerMismatch"
                class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X class="w-4 h-4" />
              </button>
            </div>

            <div class="p-6 space-y-4 text-xs">
              <div class="bento-tile p-3.5 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-slate-400 shrink-0">目标内容作者</span>
                  <div class="flex items-center gap-2 min-w-0">
                    <UserAvatar
                      :src="ownerMismatchPrompt.targetUpAvatar"
                      :name="ownerMismatchPrompt.targetUpName"
                      :uid="ownerMismatchPrompt.targetUpMid"
                      size-class="w-6 h-6 text-[10px]"
                    />
                    <span
                      class="font-bold text-slate-800 dark:text-slate-100 truncate"
                    >
                      {{ ownerMismatchPrompt.targetUpName }}
                    </span>
                    <span class="font-mono text-[10px] text-slate-400 shrink-0">
                      UID {{ ownerMismatchPrompt.targetUpMid }}
                    </span>
                  </div>
                </div>

                <div
                  class="flex items-center justify-between gap-2 pt-2 border-t border-[#e3ecf9] dark:border-[#24314a]"
                >
                  <span class="text-slate-400 shrink-0">当前登录账号</span>
                  <span
                    v-if="ownerMismatchPrompt.isLoggedIn"
                    class="font-semibold text-[#4f8ff7] truncate"
                  >
                    {{
                      ownerMismatchPrompt.loginUname ||
                      `UID_${ownerMismatchPrompt.loginUid}`
                    }}
                    <span class="font-mono text-[10px] opacity-75">
                      (UID {{ ownerMismatchPrompt.loginUid }})
                    </span>
                  </span>
                  <span
                    v-else
                    class="font-semibold text-amber-600 dark:text-amber-300"
                  >
                    未登录（无 Cookie 游客模式）
                  </span>
                </div>

                <p
                  v-if="ownerMismatchPrompt.targetTitle"
                  class="text-[11px] text-slate-500 dark:text-slate-400 pt-2 border-t border-[#e3ecf9] dark:border-[#24314a] line-clamp-2"
                >
                  {{ ownerMismatchPrompt.targetTitle }}
                </p>
              </div>

              <div
                class="rounded-2xl p-3.5 bg-amber-50/90 dark:bg-amber-500/12 border border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 leading-relaxed"
              >
                <template v-if="ownerMismatchPrompt.isLoggedIn">
                  检测到该目标并非当前登录 B 站账号本人发布的内容。受 B
                  站权限限制，非本人发布时「关注 UP
                  主」完整粉丝核验、视频明文弹幕及视频点赞列表等功能可能受限或不完整，是否仍要继续拉取？
                </template>
                <template v-else>
                  当前未启用或未检测到有效的 B
                  站登录态，无法确认该目标是否为你本人发布的内容，且无登录态时部分互动与关注数据将受限，是否仍要继续拉取？
                </template>
              </div>
            </div>

            <div
              class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-end gap-2.5"
            >
              <button
                type="button"
                @click="handleCancelOwnerMismatch"
                class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
              >
                取消
              </button>
              <button
                type="button"
                @click="handleConfirmOwnerMismatch"
                class="btn-bili text-xs px-5 py-2.5"
              >
                继续拉取
              </button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 提交前 B 站接口能力限制提示弹窗（全局粉丝前 1000 位 / 视频点赞列表可能不准确） -->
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
          v-if="apiLimitConfirmPrompt"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          @click.self="handleCancelApiLimitConfirm"
        >
          <div class="bento-card w-full max-w-lg overflow-hidden">
            <div
              class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-2xl bg-amber-100/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0"
                >
                  <AlertTriangle class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <h3
                    class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{ apiLimitConfirmPrompt.title }}
                  </h3>
                  <p
                    class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
                  >
                    {{ apiLimitConfirmPrompt.subtitle }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                @click="handleCancelApiLimitConfirm"
                class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X class="w-4 h-4" />
              </button>
            </div>

            <div class="p-6 space-y-3.5 text-xs leading-relaxed">
              <div
                class="rounded-2xl p-4 bg-amber-50/90 dark:bg-amber-500/12 border border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 space-y-2"
              >
                <p class="font-semibold">
                  {{ apiLimitConfirmPrompt.summary }}
                </p>
                <p class="opacity-90">
                  {{ apiLimitConfirmPrompt.detail }}
                </p>
              </div>
            </div>

            <div
              class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-end gap-2.5 flex-wrap"
            >
              <button
                type="button"
                @click="handleCancelApiLimitConfirm"
                class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
              >
                取消返回
              </button>
              <button
                type="button"
                @click="handleConfirmApiLimitContinue"
                class="btn-bili text-xs px-5 py-2.5"
              >
                已知晓，仍要继续
              </button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 高级设置：关注快速校验通道异常报错 / 本人开启建议弹窗 -->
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
          v-if="fastChannelModal"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          @click.self="handleCloseFastChannelModal"
        >
          <div class="bento-card w-full max-w-lg overflow-hidden">
            <div
              class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                  :class="
                    fastChannelModal.kind === 'error_not_owner'
                      ? 'bg-rose-100/90 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300'
                      : 'bg-violet-100/90 dark:bg-violet-500/20 text-violet-600 dark:text-violet-300'
                  "
                >
                  <AlertCircle
                    v-if="fastChannelModal.kind === 'error_not_owner'"
                    class="w-5 h-5"
                  />
                  <Zap v-else class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <h3
                    class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{
                      fastChannelModal.kind === "error_not_owner"
                        ? "异常：快速通道仅限 UP 主本人使用"
                        : "检测到本人内容 · 可开启快速校验通道"
                    }}
                  </h3>
                  <p
                    class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
                  >
                    {{ fastChannelModal.targetLabel }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                @click="handleCloseFastChannelModal"
                class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X class="w-4 h-4" />
              </button>
            </div>

            <div class="p-6 space-y-4 text-xs leading-relaxed">
              <div
                v-if="fastChannelModal.kind === 'error_not_owner'"
                class="rounded-2xl p-4 bg-rose-50/90 dark:bg-rose-500/12 border border-rose-200/90 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 space-y-2"
              >
                <p class="font-bold">
                  当前「6. 高级设置 →
                  关注状态快速校验通道」处于开启状态，无法对非本人目标执行校验！
                </p>
                <p>
                  B
                  站批量关系接口仅能查询用户是否关注<strong>当前登录账号本人</strong>（当前登录：{{
                    fastChannelModal.isLoggedIn
                      ? `${fastChannelModal.loginUname || `UID_${fastChannelModal.loginUid}`} (UID
                  ${fastChannelModal.loginUid})`
                      : "未登录"
                  }}），而目标内容作者为
                  <strong
                    >{{ fastChannelModal.targetUpName }} (UID
                    {{ fastChannelModal.targetUpMid }})</strong
                  >。
                </p>
                <p class="opacity-90">
                  请切换为目标 UP
                  主本人账号，或关闭快速通道改用常规「遍历粉丝列表」方案继续。
                </p>
              </div>

              <div
                v-else
                class="rounded-2xl p-4 bg-violet-50/90 dark:bg-violet-500/12 border border-violet-200/90 dark:border-violet-500/30 text-violet-900 dark:text-violet-200 space-y-2"
              >
                <p class="font-bold">
                  检测到该目标为当前登录账号本人（{{
                    fastChannelModal.loginUname ||
                    `UID_${fastChannelModal.loginUid}`
                  }}）发布，推荐使用「关注状态快速校验通道」！
                </p>
                <p>
                  当前快速通道处于关闭状态。开启后将完全跳过粉丝列表翻页，以
                  <strong>20 人/批</strong
                  >直接精准核验所有候选人的关注状态与关注时长，速度大幅提升且不受百万粉丝分页上限限制。
                </p>
              </div>
            </div>

            <div
              class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-end gap-2.5 flex-wrap"
            >
              <template v-if="fastChannelModal.kind === 'error_not_owner'">
                <button
                  type="button"
                  @click="handleCloseFastChannelModal"
                  class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
                >
                  取消返回
                </button>
                <button
                  type="button"
                  @click="handleDisableFastChannelAndContinue"
                  class="btn-bili text-xs px-5 py-2.5"
                >
                  关闭快速通道并改用粉丝遍历
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  @click="handleCloseFastChannelModal"
                  class="btn-ghost text-xs px-3.5 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
                >
                  取消
                </button>
                <button
                  type="button"
                  @click="handleKeepLegacyFollowersAndContinue"
                  class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855] font-semibold"
                >
                  继续遍历粉丝列表
                </button>
                <button
                  type="button"
                  @click="handleEnableFastChannelAndContinue"
                  class="btn-sky text-xs px-5 py-2.5"
                >
                  <Zap class="w-3.5 h-3.5" />
                  <span>开启快速通道并继续</span>
                </button>
              </template>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 大批量过滤扫描前的风控与耗时确认弹窗 -->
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
          v-if="heavyScanPrompt"
          class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 backdrop-blur-sm"
          @click.self="handleResolveHeavyScan(false)"
        >
          <div class="bento-card w-full max-w-lg overflow-hidden">
            <div
              class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-2xl bg-amber-100/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0"
                >
                  <AlertTriangle class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <h3
                    class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{ heavyScanPrompt.title }}
                  </h3>
                  <p class="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    预计温和节流耗时：{{
                      formatEstimatedDuration(heavyScanPrompt.estimatedSeconds)
                    }}
                  </p>
                </div>
              </div>
              <button
                type="button"
                @click="handleResolveHeavyScan(false)"
                class="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="关闭"
              >
                <X class="w-4 h-4" />
              </button>
            </div>

            <div class="p-6 space-y-4 text-xs leading-relaxed">
              <div class="bento-tile p-3.5 space-y-2">
                <div
                  v-if="heavyScanPrompt.uncachedDynCount > 0"
                  class="flex items-center justify-between"
                >
                  <span class="text-slate-500 dark:text-slate-400"
                    >待联网扫描近 5 条动态</span
                  >
                  <strong class="text-rose-500 font-mono"
                    >{{ heavyScanPrompt.uncachedDynCount }} 人</strong
                  >
                </div>
                <div
                  v-if="heavyScanPrompt.uncachedCardCount > 0"
                  class="flex items-center justify-between"
                >
                  <span class="text-slate-500 dark:text-slate-400"
                    >待联网查询名片 / 等级 / 粉丝数</span
                  >
                  <strong class="text-[#4f8ff7] font-mono"
                    >{{ heavyScanPrompt.uncachedCardCount }} 人</strong
                  >
                </div>
                <div
                  v-if="heavyScanPrompt.uncachedFollowCount > 0"
                  class="flex items-center justify-between"
                >
                  <span class="text-slate-500 dark:text-slate-400"
                    >待联网补查公开关注列表</span
                  >
                  <strong class="text-[#7c7cf6] font-mono"
                    >{{ heavyScanPrompt.uncachedFollowCount }} 人</strong
                  >
                </div>
                <div
                  v-if="heavyScanPrompt.cachedHitCount > 0"
                  class="flex items-center justify-between pt-2 border-t border-[#e3ecf9] dark:border-[#24314a]"
                >
                  <span class="text-slate-500 dark:text-slate-400"
                    >已命中本地 24 小时缓存跳过</span
                  >
                  <strong
                    class="text-emerald-600 dark:text-emerald-400 font-mono"
                    >{{ heavyScanPrompt.cachedHitCount }} 项</strong
                  >
                </div>
              </div>

              <div
                class="rounded-2xl p-3.5 bg-amber-50/90 dark:bg-amber-500/12 border border-amber-200/90 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 space-y-1.5"
              >
                <p>
                  B 站对大批量扫描用户动态有严格频控（易触发设备/IP 级
                  <strong>HTTP 412</strong>）。系统已启用<strong
                    >单线程拟人节流 + 批次冷却停顿</strong
                  >，若触发 412 将自动冷却等待重试。
                </p>
                <p class="opacity-90">
                  已扫描完的用户会实时存入本地 24
                  小时缓存，即便中途暂停下次也能自动断点续扫，不会重复请求。
                </p>
              </div>
            </div>

            <div
              class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-end gap-2.5 flex-wrap"
            >
              <button
                type="button"
                @click="handleResolveHeavyScan(false)"
                class="btn-ghost text-xs px-4 py-2.5 border border-[#dce6f5] dark:border-[#293855]"
              >
                取消返回
              </button>
              <button
                type="button"
                @click="handleResolveHeavyScan(true)"
                class="btn-bili text-xs px-5 py-2.5"
              >
                继续扫描
              </button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 接口请求多次重试仍失败时的报错与继续决策弹窗（绝不静默忽略） -->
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
          v-if="requestFailurePrompt"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        >
          <div class="bento-card w-full max-w-lg overflow-hidden">
            <div
              class="px-6 py-4 border-b border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-3"
            >
              <div class="flex items-center gap-3 min-w-0">
                <div
                  class="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
                  :class="
                    requestFailurePrompt.info.is412
                      ? 'bg-amber-100/90 dark:bg-amber-500/20 text-amber-600 dark:text-amber-300'
                      : 'bg-rose-100/90 dark:bg-rose-500/20 text-rose-600 dark:text-rose-300'
                  "
                >
                  <AlertCircle class="w-5 h-5" />
                </div>
                <div class="min-w-0">
                  <h3
                    class="text-base font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{
                      requestFailurePrompt.info.is412
                        ? "触发 B 站 412 频控 · 自动冷却重试仍受限"
                        : "接口请求失败 · 自动重试后仍异常"
                    }}
                  </h3>
                  <p
                    class="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5"
                  >
                    {{ requestFailurePrompt.info.apiLabel }}（已自动重试
                    {{ requestFailurePrompt.info.autoRetryCount }} 次）
                  </p>
                </div>
              </div>
            </div>

            <div class="p-6 space-y-4 text-xs leading-relaxed">
              <div
                class="rounded-2xl p-3.5 bg-rose-50/90 dark:bg-rose-500/12 border border-rose-200/90 dark:border-rose-500/30 text-rose-800 dark:text-rose-200 space-y-1.5"
              >
                <div class="font-bold flex items-center gap-2 flex-wrap">
                  <span>错误详情</span>
                  <span
                    v-if="requestFailurePrompt.info.httpStatus"
                    class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/80 dark:bg-black/25"
                  >
                    HTTP {{ requestFailurePrompt.info.httpStatus }}
                  </span>
                  <span
                    v-if="requestFailurePrompt.info.biliCode !== undefined"
                    class="px-2 py-0.5 rounded-full text-[10px] font-mono bg-white/80 dark:bg-black/25"
                  >
                    code {{ requestFailurePrompt.info.biliCode }}
                  </span>
                </div>
                <p class="break-words font-mono text-[11px] opacity-95">
                  {{ requestFailurePrompt.info.message }}
                </p>
              </div>

              <div
                class="rounded-2xl p-3.5 bg-amber-50/85 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/25 text-amber-800 dark:text-amber-200 space-y-1"
              >
                <p v-if="requestFailurePrompt.info.is412">
                  <strong>建议操作：</strong>当前设备/IP 正处于 B 站 412
                  频控窗口。你可以点击<strong>「冷却 30 秒后重试」</strong
                  >，或先打开
                  <a
                    href="https://www.bilibili.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="underline font-semibold"
                    >bilibili.com</a
                  >
                  刷新确认恢复后再点<strong>「立即重试」</strong>；也可以选择跳过当前这一项继续处理后续数据。
                </p>
                <p v-else>
                  <strong>操作说明：</strong
                  >为保证结果透明完整，系统不会静默忽略任何失败请求。你可以选择重试当前接口、跳过当前项并继续处理剩余数据，或中止拉取（已成功拉取的数据已自动保存在本地
                  24 小时缓存中）。
                </p>
              </div>
            </div>

            <div
              class="px-6 py-4 border-t border-[#e3ecf9] dark:border-[#24314a] bg-[#f8fafd] dark:bg-[#101726]/70 flex items-center justify-end gap-2 flex-wrap"
            >
              <button
                type="button"
                @click="handleResolveRequestFailure('abort')"
                class="btn-ghost text-xs px-3.5 py-2 border border-[#dce6f5] dark:border-[#293855]"
              >
                中止拉取
              </button>
              <button
                v-if="requestFailurePrompt.info.allowSkip"
                type="button"
                @click="handleResolveRequestFailure('skip_continue')"
                class="btn-ghost text-xs px-3.5 py-2 border border-amber-300/80 dark:border-amber-500/40 text-amber-700 dark:text-amber-300 font-semibold"
              >
                跳过此项并继续
              </button>
              <button
                type="button"
                @click="handleResolveRequestFailure('wait_retry')"
                class="text-xs px-4 py-2 font-bold"
                :class="
                  requestFailurePrompt.info.isRateLimited
                    ? 'btn-bili'
                    : 'btn-ghost border border-[#c7dcff] dark:border-sky-500/40 text-[#2e5ec4] dark:text-sky-300'
                "
              >
                冷却 30 秒后重试
              </button>
              <button
                type="button"
                @click="handleResolveRequestFailure('retry')"
                class="text-xs px-4 py-2 font-bold"
                :class="
                  requestFailurePrompt.info.isRateLimited
                    ? 'btn-sky'
                    : 'btn-bili'
                "
              >
                立即重试
              </button>
            </div>
          </div>
        </div>
      </transition>
    </teleport>

    <!-- 底部限高可滚动运行调试日志面板（页脚上方） -->
    <section class="max-w-5xl w-full mx-auto px-4 pt-2 pb-1">
      <div class="bento-card overflow-hidden">
        <!-- 面板顶栏 -->
        <div
          class="px-4 sm:px-5 py-3 border-b border-[#e3ecf9]/90 dark:border-[#24314a] bg-[#f8fbff]/80 dark:bg-[#111a2d]/70 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div class="flex items-center gap-2.5 min-w-0">
            <div
              class="w-8 h-8 rounded-xl bg-gradient-to-br from-[#fb7299]/16 via-[#7c7cf6]/18 to-[#38bdf8]/20 border border-[#dce6f7] dark:border-[#2c3b59] text-[#5b6ef5] dark:text-sky-300 flex items-center justify-center shrink-0"
            >
              <Terminal class="w-4 h-4" />
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <h2
                  class="text-xs sm:text-[13px] font-bold text-slate-800 dark:text-slate-100"
                >
                  运行调试日志
                </h2>
                <span
                  class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                  :class="
                    isCollecting
                      ? 'bg-[#fdebf1] dark:bg-[#fb7299]/15 text-[#d94672] dark:text-[#ff98b6] border-[#fac6d7] dark:border-[#fb7299]/35'
                      : 'bg-slate-100/90 dark:bg-white/[0.06] text-slate-500 dark:text-slate-400 border-[#e2ebf7] dark:border-[#283652]'
                  "
                >
                  <span
                    class="w-1.5 h-1.5 rounded-full"
                    :class="
                      isCollecting
                        ? 'bg-[#fb7299] animate-pulse'
                        : 'bg-emerald-400'
                    "
                  />
                  <span>{{
                    isCollecting
                      ? "采集中"
                      : `${filteredDebugLogs.length}/${debugLogs.length} 条`
                  }}</span>
                </span>
                <span
                  v-if="debugLogIssueCount > 0"
                  class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-500/35"
                >
                  <AlertTriangle class="w-3 h-3" />
                  <span>{{ debugLogIssueCount }} 提示/异常</span>
                </span>
              </div>
              <p
                class="text-[10px] text-slate-400 dark:text-slate-500 truncate mt-0.5"
              >
                实时记录无 Cookie / 带 Cookie
                请求状态、游标收敛、缓存命中与过滤分流（已自动脱敏）
              </p>
            </div>
          </div>

          <!-- 筛选与快捷工具栏 -->
          <div class="flex items-center gap-1.5 flex-wrap">
            <div
              class="inline-flex items-center p-0.5 rounded-xl bg-[#edf3fb]/90 dark:bg-[#0d1424]/90 border border-[#dce6f5] dark:border-[#24324d] text-[11px]"
            >
              <button
                type="button"
                @click="debugLogFilter = 'all'"
                class="px-2.5 py-1 rounded-[9px] font-semibold transition-all cursor-pointer"
                :class="
                  debugLogFilter === 'all'
                    ? 'bg-white dark:bg-[#1c2842] text-slate-800 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                "
              >
                全部
              </button>
              <button
                type="button"
                @click="debugLogFilter = 'flow'"
                class="px-2.5 py-1 rounded-[9px] font-semibold transition-all cursor-pointer"
                :class="
                  debugLogFilter === 'flow'
                    ? 'bg-white dark:bg-[#1c2842] text-slate-800 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                "
              >
                流程
              </button>
              <button
                type="button"
                @click="debugLogFilter = 'api'"
                class="px-2.5 py-1 rounded-[9px] font-semibold transition-all cursor-pointer"
                :class="
                  debugLogFilter === 'api'
                    ? 'bg-white dark:bg-[#1c2842] text-sky-600 dark:text-sky-300 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                "
              >
                接口
              </button>
              <button
                type="button"
                @click="debugLogFilter = 'issues'"
                class="px-2.5 py-1 rounded-[9px] font-semibold transition-all cursor-pointer"
                :class="
                  debugLogFilter === 'issues'
                    ? 'bg-white dark:bg-[#1c2842] text-amber-600 dark:text-amber-300 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                "
              >
                警告
              </button>
            </div>

            <button
              type="button"
              @click="debugLogAutoScroll = !debugLogAutoScroll"
              class="px-2.5 py-1 rounded-xl text-[11px] font-semibold border transition-colors cursor-pointer"
              :class="
                debugLogAutoScroll
                  ? 'bg-[#e7f1ff] dark:bg-sky-500/15 text-[#2e5ec4] dark:text-sky-300 border-[#c7dcff] dark:border-sky-500/35'
                  : 'bg-white/70 dark:bg-white/[0.04] text-slate-500 dark:text-slate-400 border-[#dce6f5] dark:border-[#24324d]'
              "
              title="新日志产生时自动滚动到底部"
            >
              自动滚底
            </button>

            <button
              type="button"
              @click="handleCopyDebugLogs"
              :disabled="filteredDebugLogs.length === 0"
              class="btn-ghost text-[11px] px-2.5 py-1 border border-[#dce6f5] dark:border-[#24324d] disabled:opacity-40"
              title="复制当前视图日志用于排查问题"
            >
              <Check
                v-if="debugLogCopied"
                class="w-3.5 h-3.5 text-emerald-500"
              />
              <Copy v-else class="w-3.5 h-3.5" />
              <span>{{ debugLogCopied ? "已复制" : "复制" }}</span>
            </button>

            <button
              type="button"
              @click="handleClearDebugLogs"
              :disabled="debugLogs.length === 0"
              class="btn-ghost text-[11px] px-2 py-1 border border-[#dce6f5] dark:border-[#24324d] disabled:opacity-40"
              title="清空调试日志"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              @click="debugLogCollapsed = !debugLogCollapsed"
              class="btn-ghost text-[11px] px-2 py-1 border border-[#dce6f5] dark:border-[#24324d]"
              :title="debugLogCollapsed ? '展开调试日志' : '收起调试日志'"
            >
              <ChevronDown v-if="debugLogCollapsed" class="w-3.5 h-3.5" />
              <ChevronUp v-else class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <!-- 限高可滚动日志视口 -->
        <div v-show="!debugLogCollapsed" class="p-3 sm:p-3.5">
          <div
            ref="debugLogScrollEl"
            class="debug-log-scroll h-56 sm:h-64 overflow-y-auto rounded-2xl border border-[#e3ecf9]/90 dark:border-[#1f2d47] bg-[#f7faff]/95 dark:bg-[#0b1220]/90 p-2.5 sm:p-3 font-mono text-[11px] leading-[1.65]"
          >
            <div
              v-if="filteredDebugLogs.length === 0"
              class="h-full flex flex-col items-center justify-center text-center gap-2 text-slate-400 dark:text-slate-500 px-4"
            >
              <div
                class="w-9 h-9 rounded-2xl bg-white/80 dark:bg-white/[0.04] border border-[#e2ebf7] dark:border-[#22314d] flex items-center justify-center"
              >
                <Terminal class="w-4 h-4 opacity-75" />
              </div>
              <p class="text-[11px] font-sans">
                {{
                  debugLogs.length === 0
                    ? "等待任务触发 · 请求模式（无Cookie/带Cookie）、分页游标、缓存命中与过滤分流将实时记录在此喵~"
                    : "当前筛选条件下暂无匹配日志，可切换上方「全部」查看完整记录~"
                }}
              </p>
            </div>

            <div v-else class="space-y-1">
              <div
                v-for="item in filteredDebugLogs"
                :key="item.id"
                class="flex items-start gap-2 rounded-lg px-2 py-1 transition-colors"
                :class="
                  item.level === 'error'
                    ? 'bg-rose-50/75 dark:bg-rose-500/[0.08] hover:bg-rose-50 dark:hover:bg-rose-500/[0.12]'
                    : item.level === 'warn'
                      ? 'bg-amber-50/60 dark:bg-amber-500/[0.06] hover:bg-amber-50/90 dark:hover:bg-amber-500/[0.1]'
                      : 'hover:bg-white/85 dark:hover:bg-white/[0.04]'
                "
              >
                <span
                  class="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums shrink-0 pt-[1px]"
                >
                  {{ formatLogTime(item.ts) }}
                </span>
                <span
                  class="px-1.5 py-0.5 rounded-md text-[10px] font-sans font-semibold border shrink-0 leading-none mt-[2px]"
                  :class="getLogBadgeClass(item.level)"
                >
                  {{ item.tag }}
                </span>
                <span
                  class="text-slate-700 dark:text-slate-200 break-words min-w-0 flex-1"
                >
                  {{ item.message }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 页脚 -->
    <footer
      class="py-5 px-4 text-center text-[11px] text-slate-400 dark:text-slate-500"
    >
      <span
        >猫猫小破站抽选助手 · Copyright &copy; 2023{{
          currentYear > 2023 ? ` - ${currentYear}` : ""
        }}
      </span>
      <a href="https://nanorocky.top/" target="_blank" rel="noopener noreferrer"
        >&nbsp;NanoRocky</a
      >
      <span> · </span>
      <a
        href="https://beian.miit.gov.cn"
        target="_blank"
        rel="noopener noreferrer"
        >浙ICP备2024055100号</a
      >
      <span> · </span>
      <a
        href="https://beian.mps.gov.cn"
        target="_blank"
        rel="noopener noreferrer"
        >浙公网安备33020602000992号</a
      >
      <span> · </span>
      <a
        href="https://icp.gov.moe/?keyword=20257739"
        target="_blank"
        rel="noopener noreferrer"
        >萌ICP备20257739号</a
      >
      <span> · </span>
      <a
        :href="PROJECT_REPO_URL"
        target="_blank"
        rel="noopener noreferrer"
        title="本项目遵循 GNU AGPL-3.0-only 开源协议，点击获取完整对应源码"
        >AGPL-3.0 开源</a
      >
    </footer>
  </div>
</template>

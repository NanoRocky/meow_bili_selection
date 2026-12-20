<script setup lang="ts">
/**
 * ============================================================================
 * 正式抽选与趣味筛人舞台 (DrawStage)
 * ============================================================================
 * 【核心玩法与动效设计】
 * 1. 一步步「筛人（淘汰）」：
 *    - 支持输入任意单轮筛除人数（附快捷按钮），聚光灯高速扫描头像阵后锁定淘汰名单并带飞出动画退场；
 *    - 当剩余候选人数 <= 待抽选人数时，筛人按钮立即置灰禁用，且整个筛人面板带平滑动画自动隐藏！
 * 2. 正式「抽选（揭晓中奖者）」：
 *    - 全程使用浏览器密码学随机数 crypto.getRandomValues + 无偏 Fisher-Yates 算法；
 *    - 多人中奖支持「逐个抽选（弹性减速老虎机聚光灯 + 樱花礼花）」与「一键全部抽出（错峰炫酷揭晓 + 盛大礼花）」。
 * 3. 中奖荣耀台 & 审计导出：支持一键复制格式化中奖名单与导出完整 JSON 审计记录。
 */
import {
  ref,
  computed,
  watch,
  onMounted,
  onBeforeUnmount,
  nextTick,
} from "vue";
import {
  Sparkles,
  Trophy,
  Scissors,
  Wand2,
  ArrowLeft,
  Copy,
  Check,
  Download,
  RotateCcw,
  ExternalLink,
  History,
  Crown,
  Users,
  Timer,
  Gauge,
  FastForward,
  Shuffle,
  Layers,
  MousePointerClick,
} from "@lucide/vue";
import type {
  CandidateProfile,
  DynamicMeta,
  EliminationRound,
  WinnerRecord,
} from "../types/lottery";
import { secureSample, secureRandomInt } from "../utils/opus";
import { launchCelebrationConfetti } from "../utils/confetti";
import UserAvatar from "./UserAvatar.vue";

const props = defineProps<{
  detail: DynamicMeta;
  initialPool: CandidateProfile[];
  targetWinnerCount: number;
}>();

const emit = defineEmits<{
  back: [];
}>();

const remainingPool = ref<CandidateProfile[]>([...props.initialPool]);
const winners = ref<WinnerRecord[]>([]);
const eliminationRounds = ref<EliminationRound[]>([]);

const isAnimating = ref(false);
const animationPhase = ref<"idle" | "eliminating" | "drawing">("idle");
const spotlightUser = ref<CandidateProfile | null>(null);
const spotlightUids = ref<Set<string>>(new Set());
const leavingUids = ref<Set<string>>(new Set());
/** 抽中 / 筛中锁定高亮态（配合圆角虚线空心长方形停留 1.5 秒） */
const LOCK_HOLD_MS = 1500;
const lockedKind = ref<"none" | "draw" | "elim">("none");
const lockedUsers = ref<CandidateProfile[]>([]);
const lockedUids = ref<Set<string>>(new Set());
const lastEliminatedBatch = ref<CandidateProfile[]>([]);
const latestWinner = ref<WinnerRecord | null>(null);
const avatarDisplayMode = ref<"compact" | "partial" | "all">("compact");
const showHistory = ref(false);
const copiedNotice = ref(false);

// ===== 舞台模式与性能阈值约束 =====
const CARD_MODE_MAX_POOL = 300;
const PARTIAL_EXPAND_MAX_POOL = 300;
const EXPAND_ALL_MAX_POOL = 3000;
const CARD_FLIP_EXACT_MAX = 180;

type StageDrawMode = "default" | "cards";
type CardActionMode = "draw" | "elim" | null;

const stageMode = ref<StageDrawMode>("default");
const cardDeckFaceState = ref<"front" | "back">("front");
const revealedCardUids = ref<Set<string>>(new Set());
const cardActionMode = ref<CardActionMode>(null);
const shuffleSeconds = ref<number>(7);
const isShuffling = ref(false);
const isFlippingDeck = ref(false);
const isWaveShuffling = ref(false);
const shuffleProgress = ref(0);
const shuffleRemainSec = ref(0);
const shufflePhaseText = ref("");
const cardSelectHint = ref("");
const shakeCardControls = ref(false);

let shuffleRafId: number | null = null;
let isComponentUnmounted = false;
const cardElMap = new Map<string, HTMLElement>();

function setCardEl(uid: string, el: unknown) {
  if (el instanceof HTMLElement) {
    cardElMap.set(uid, el);
  } else {
    cardElMap.delete(uid);
  }
}

const effectiveShuffleSeconds = computed(() => {
  const n = Math.round(Number(shuffleSeconds.value) || 7);
  return Math.min(30, Math.max(1, n));
});

const canUseCardMode = computed(
  () => remainingPool.value.length <= CARD_MODE_MAX_POOL,
);
const canExpandAllAvatars = computed(
  () => remainingPool.value.length <= EXPAND_ALL_MAX_POOL,
);

onBeforeUnmount(() => {
  isComponentUnmounted = true;
  if (shuffleRafId !== null) {
    cancelAnimationFrame(shuffleRafId);
    shuffleRafId = null;
  }
  cardElMap.clear();
});

// ===== 可选自定义抽选与筛人节奏（默认 / 每跳 N 下 / 每 T 秒） =====
type DrawPacingMode = "default" | "steps" | "seconds";
const PACING_STORAGE_KEY = "meow_bili_draw_pacing";

const pacingMode = ref<DrawPacingMode>("default");
const pacingSteps = ref<number>(15);
const pacingSeconds = ref<number>(2.5);
const pacingStatusText = ref("");
const skipRequested = ref(false);

const effectivePacingSteps = computed(() => {
  const n = Math.round(Number(pacingSteps.value) || 15);
  return Math.min(120, Math.max(1, n));
});

const effectivePacingSeconds = computed(() => {
  const s = Number(pacingSeconds.value);
  if (!Number.isFinite(s) || s <= 0) return 2.5;
  return Math.min(15, Math.max(0.3, Math.round(s * 10) / 10));
});

const pacingSummaryLabel = computed(() => {
  if (pacingMode.value === "steps") {
    return `每跳 ${effectivePacingSteps.value} 下锁定`;
  }
  if (pacingMode.value === "seconds") {
    return `每 ${effectivePacingSeconds.value} 秒锁定`;
  }
  return "默认平滑节奏";
});

onMounted(() => {
  // 抽选 / 筛人节奏默认始终为「默认」，仅恢复用户上次习惯的自定义次数与时长数值
  pacingMode.value = "default";
  try {
    const raw = localStorage.getItem(PACING_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as {
      steps?: number;
      seconds?: number;
    };
    if (typeof parsed.steps === "number" && Number.isFinite(parsed.steps)) {
      pacingSteps.value = Math.min(120, Math.max(1, Math.round(parsed.steps)));
    }
    if (typeof parsed.seconds === "number" && Number.isFinite(parsed.seconds)) {
      pacingSeconds.value = Math.min(
        15,
        Math.max(0.3, Math.round(parsed.seconds * 10) / 10),
      );
    }
  } catch {
    // 忽略本地配置读取异常
  }
});

watch([pacingSteps, pacingSeconds], () => {
  try {
    localStorage.setItem(
      PACING_STORAGE_KEY,
      JSON.stringify({
        steps: effectivePacingSteps.value,
        seconds: effectivePacingSeconds.value,
      }),
    );
  } catch {
    // 忽略本地配置写入异常
  }
});

function requestSkipAnimation() {
  skipRequested.value = true;
}

const remainingToDraw = computed(() =>
  Math.max(0, props.targetWinnerCount - winners.value.length),
);

/** 硬约束：剩余人数不大于待抽选人数时，不允许继续筛人并带动画隐藏筛人面板 */
const maxEliminateNow = computed(() =>
  Math.max(0, remainingPool.value.length - remainingToDraw.value),
);

const canEliminate = computed(
  () => remainingToDraw.value > 0 && maxEliminateNow.value > 0,
);

const isAllDrawn = computed(() => remainingToDraw.value === 0);

const eliminateInput = ref(
  Math.min(5, Math.max(1, Math.floor(props.initialPool.length / 4) || 1)),
);

watch(maxEliminateNow, (maxVal) => {
  if (maxVal > 0 && eliminateInput.value > maxVal) {
    eliminateInput.value = maxVal;
  } else if (maxVal > 0 && eliminateInput.value < 1) {
    eliminateInput.value = 1;
  }
});

// 剩余人数 > 3000 时强制禁止完整展开列表（最多仅允许部分展开至 300 人）
watch(
  canExpandAllAvatars,
  (allowed) => {
    if (!allowed && avatarDisplayMode.value === "all") {
      avatarDisplayMode.value = "partial";
    }
  },
  { immediate: true },
);

// 抽卡模式硬联动：剩余人数不再大于待抽选人数时，自动切为「选卡」模式并隐藏「筛卡」选项
watch(canEliminate, (allowed) => {
  if (!allowed && stageMode.value === "cards" && !isShuffling.value) {
    cardActionMode.value = "draw";
  }
});

const visibleCandidates = computed(() => {
  // 抽卡模式强制全部展开（且受剩余人数 <= 300 硬约束保护）
  if (stageMode.value === "cards") {
    return remainingPool.value;
  }
  if (
    (avatarDisplayMode.value === "all" && canExpandAllAvatars.value) ||
    remainingPool.value.length <= 72
  ) {
    return remainingPool.value;
  }
  const limit =
    avatarDisplayMode.value === "partial" ? PARTIAL_EXPAND_MAX_POOL : 72;
  if (remainingPool.value.length <= limit) {
    return remainingPool.value;
  }
  // 候选池过大时先展示前 limit 位 + 当前高亮/锁定/退场目标，保证 60fps 丝滑动画
  const head = remainingPool.value.slice(0, limit);
  const headSet = new Set(head.map((u) => u.uid));
  const extras = remainingPool.value.filter(
    (u) =>
      !headSet.has(u.uid) &&
      (spotlightUids.value.has(u.uid) ||
        lockedUids.value.has(u.uid) ||
        leavingUids.value.has(u.uid)),
  );
  return [...head, ...extras];
});

function isCardFaceDown(uid: string): boolean {
  if (stageMode.value !== "cards") return false;
  if (cardDeckFaceState.value === "front") return false;
  if (revealedCardUids.value.has(uid)) return false;
  return true;
}

function getCardNumberLabel(index: number): string {
  const digits = remainingPool.value.length >= 100 ? 3 : 2;
  return `#${String(index + 1).padStart(digits, "0")}`;
}

function getCardFlipDelay(index: number): string {
  if (!isFlippingDeck.value) return "0ms";
  const delay = Math.min(260, (index % 12) * 16 + Math.floor(index / 12) * 12);
  return `${delay}ms`;
}

const totalEliminatedCount = computed(() =>
  eliminationRounds.value.reduce((acc, r) => acc + r.removed.length, 0),
);

/** 本场全部已筛除用户列表（按最新筛除顺序排列，供下方正面小块完整展示） */
const eliminatedUsersList = computed<CandidateProfile[]>(() => {
  const seen = new Set<string>();
  const list: CandidateProfile[] = [];
  for (const round of eliminationRounds.value) {
    for (const u of round.removed) {
      if (seen.has(u.uid)) continue;
      seen.add(u.uid);
      list.push(u);
    }
  }
  return list;
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** 支持随时点击「跳过动画」中断等待的睡眠函数 */
async function sleepInterruptible(ms: number): Promise<void> {
  if (ms <= 0 || skipRequested.value) return;
  const end = performance.now() + ms;
  while (!skipRequested.value) {
    const remain = end - performance.now();
    if (remain <= 0) break;
    await sleep(Math.min(remain, 50));
  }
}

/** 抽取与上一跳尽量不同的展示候选，让每一次跳动清晰可见 */
function pickSpotlightSample(
  pool: CandidateProfile[],
  sampleSize: number,
  prevHeadUid: string | null,
): CandidateProfile[] {
  if (pool.length === 0) return [];
  if (sampleSize <= 1) {
    if (pool.length === 1) return [pool[0]];
    let picked = pool[secureRandomInt(pool.length)];
    for (let retry = 0; retry < 3 && picked.uid === prevHeadUid; retry++) {
      picked = pool[secureRandomInt(pool.length)];
    }
    return [picked];
  }
  return secureSample(pool, Math.min(sampleSize, pool.length));
}

/**
 * 统一聚光灯节奏引擎：
 * - default：维持原有弹性减速曲线；
 * - steps  ：严格跳满用户设定的 N 下后再锁定结果；
 * - seconds：按缓出权重归一化到精确 T 秒后再锁定结果。
 */
async function runPacingSpotlight(options: {
  pool: CandidateProfile[];
  sampleSize: number;
  defaultSteps: number;
  defaultDelayFn: (stepIndex: number, totalSteps: number) => number;
  prefixLabel?: string;
}): Promise<void> {
  const {
    pool,
    sampleSize,
    defaultSteps,
    defaultDelayFn,
    prefixLabel = "",
  } = options;
  if (pool.length <= 1 || skipRequested.value) return;

  let prevHeadUid: string | null = spotlightUser.value?.uid ?? null;

  if (pacingMode.value === "steps") {
    const total = effectivePacingSteps.value;
    const speedScale = total > 40 ? Math.max(0.42, 40 / total) : 1;
    for (let i = 0; i < total; i++) {
      if (skipRequested.value) break;
      const sample = pickSpotlightSample(pool, sampleSize, prevHeadUid);
      prevHeadUid = sample[0]?.uid ?? null;
      spotlightUser.value = sample[0] ?? null;
      spotlightUids.value = new Set(sample.map((u) => u.uid));
      pacingStatusText.value = `${prefixLabel}第 ${i + 1} / ${total} 跳`;
      const progress = total > 1 ? i / (total - 1) : 1;
      const delay =
        total === 1
          ? 180
          : Math.max(
              35,
              Math.round((56 + progress * progress * 165) * speedScale),
            );
      await sleepInterruptible(delay);
    }
    return;
  }

  if (pacingMode.value === "seconds") {
    const totalMs = Math.round(effectivePacingSeconds.value * 1000);
    const totalTicks = Math.max(4, Math.min(90, Math.round(totalMs / 105)));
    const weights: number[] = [];
    let weightSum = 0;
    for (let i = 0; i < totalTicks; i++) {
      const p = totalTicks > 1 ? i / (totalTicks - 1) : 1;
      const w = 0.55 + p * p * 1.85;
      weights.push(w);
      weightSum += w;
    }
    const endAt = performance.now() + totalMs;
    for (let i = 0; i < totalTicks; i++) {
      if (skipRequested.value) break;
      const remainBefore = Math.max(0, endAt - performance.now());
      if (remainBefore <= 10) break;
      const sample = pickSpotlightSample(pool, sampleSize, prevHeadUid);
      prevHeadUid = sample[0]?.uid ?? null;
      spotlightUser.value = sample[0] ?? null;
      spotlightUids.value = new Set(sample.map((u) => u.uid));
      pacingStatusText.value = `${prefixLabel}倒计时 ${(remainBefore / 1000).toFixed(1)}s`;
      const plannedDelay = Math.round((weights[i] / weightSum) * totalMs);
      const stepDelay =
        i === totalTicks - 1
          ? Math.max(0, endAt - performance.now())
          : Math.min(plannedDelay, Math.max(0, endAt - performance.now()));
      await sleepInterruptible(stepDelay);
    }
    return;
  }

  // 默认平滑曲线
  for (let i = 0; i < defaultSteps; i++) {
    if (skipRequested.value) break;
    const sample = pickSpotlightSample(pool, sampleSize, prevHeadUid);
    prevHeadUid = sample[0]?.uid ?? null;
    spotlightUser.value = sample[0] ?? null;
    spotlightUids.value = new Set(sample.map((u) => u.uid));
    pacingStatusText.value = prefixLabel
      ? `${prefixLabel.replace(/\s*·\s*$/, "")}`
      : "";
    await sleepInterruptible(defaultDelayFn(i, defaultSteps));
  }
}

function setEliminateQuick(count: number) {
  const clamped = Math.min(maxEliminateNow.value, Math.max(1, count));
  eliminateInput.value = clamped;
}

/** 趣味筛人动画：锁定后用圆角虚线空心框高亮停留 1.5 秒，再触发飞出退场 */
async function handleEliminate() {
  if (isAnimating.value || !canEliminate.value) return;
  const count = Math.min(
    maxEliminateNow.value,
    Math.max(1, Math.floor(eliminateInput.value || 1)),
  );
  if (count <= 0) return;

  isAnimating.value = true;
  skipRequested.value = false;
  pacingStatusText.value = "";
  animationPhase.value = "eliminating";
  lockedKind.value = "none";
  lockedUsers.value = [];
  lockedUids.value = new Set();
  latestWinner.value = null;
  lastEliminatedBatch.value = [];

  try {
    if (pacingMode.value !== "default") {
      // 自定义「每跳 N 下 / 每 T 秒」：严格逐位按选定节奏筛除，每位锁定虚线框停留 1.5 秒
      const eliminatedBatch: CandidateProfile[] = [];
      for (let idx = 0; idx < count; idx++) {
        const currentPool = remainingPool.value;
        if (currentPool.length === 0) break;

        if (skipRequested.value) {
          const leftNeed = Math.min(
            count - eliminatedBatch.length,
            currentPool.length,
          );
          if (leftNeed > 0) {
            const rest = secureSample(currentPool, leftNeed);
            const restSet = new Set(rest.map((u) => u.uid));
            spotlightUids.value = new Set();
            lockedKind.value = "none";
            lockedUsers.value = [];
            lockedUids.value = new Set();
            leavingUids.value = restSet;
            eliminatedBatch.push(...rest);
            lastEliminatedBatch.value = [...eliminatedBatch];
            spotlightUser.value = rest[0] ?? null;
            pacingStatusText.value = `已快速筛除剩余 ${leftNeed} 人`;
            await sleep(180);
            remainingPool.value = currentPool.filter(
              (u) => !restSet.has(u.uid),
            );
          }
          break;
        }

        if (currentPool.length > 1) {
          await runPacingSpotlight({
            pool: currentPool,
            sampleSize: 1,
            defaultSteps: 12,
            defaultDelayFn: (i) => 55 + i * 12,
            prefixLabel: count > 1 ? `第 ${idx + 1}/${count} 位 · ` : "",
          });
        }

        // 若在跳动过程中点击了跳过动画，立刻批量收尾剩余名额
        if (skipRequested.value && count - eliminatedBatch.length > 1) {
          const leftNeed = Math.min(
            count - eliminatedBatch.length,
            currentPool.length,
          );
          const rest = secureSample(currentPool, leftNeed);
          const restSet = new Set(rest.map((u) => u.uid));
          spotlightUids.value = new Set();
          lockedKind.value = "none";
          lockedUsers.value = [];
          lockedUids.value = new Set();
          leavingUids.value = restSet;
          eliminatedBatch.push(...rest);
          lastEliminatedBatch.value = [...eliminatedBatch];
          spotlightUser.value = rest[0] ?? null;
          pacingStatusText.value = `已快速筛除剩余 ${leftNeed} 人`;
          await sleep(180);
          remainingPool.value = currentPool.filter((u) => !restSet.has(u.uid));
          break;
        }

        const [victim] = secureSample(currentPool, 1);
        if (!victim) break;

        // 1. 筛中锁定态：亮起琥珀橙圆角虚线空心框并停留 1.5 秒
        spotlightUids.value = new Set();
        spotlightUser.value = victim;
        lockedKind.value = "elim";
        lockedUsers.value = [victim];
        lockedUids.value = new Set([victim.uid]);
        eliminatedBatch.push(victim);
        lastEliminatedBatch.value = [...eliminatedBatch];
        pacingStatusText.value =
          count > 1 ? `第 ${idx + 1}/${count} 位已筛中` : "已筛中";

        await sleepInterruptible(LOCK_HOLD_MS);

        // 2. 退场飞出并移出候选池
        lockedKind.value = "none";
        lockedUsers.value = [];
        lockedUids.value = new Set();
        leavingUids.value = new Set([victim.uid]);
        await sleep(skipRequested.value ? 120 : 340);

        remainingPool.value = currentPool.filter((u) => u.uid !== victim.uid);
        leavingUids.value = new Set();
      }

      if (eliminatedBatch.length > 0) {
        eliminationRounds.value.unshift({
          round: eliminationRounds.value.length + 1,
          removed: eliminatedBatch,
          remainingAfter: remainingPool.value.length,
          timestamp: Date.now(),
        });
      }
      return;
    }

    // 默认模式：扫描光波 -> 琥珀橙虚线空心框锁定停留 1.5 秒 -> 卡片飞出退场
    const pool = remainingPool.value;
    await runPacingSpotlight({
      pool,
      sampleSize: Math.min(count, 6, pool.length),
      defaultSteps: 12,
      defaultDelayFn: (i) => 55 + i * 12,
    });

    const eliminated = secureSample(pool, count);
    const elimSet = new Set(eliminated.map((u) => u.uid));
    spotlightUids.value = new Set();
    spotlightUser.value = eliminated[0] ?? null;
    lockedKind.value = "elim";
    lockedUsers.value = eliminated;
    lockedUids.value = elimSet;
    lastEliminatedBatch.value = eliminated;
    pacingStatusText.value =
      eliminated.length > 1 ? `本轮已筛中 ${eliminated.length} 人` : "已筛中";

    await sleepInterruptible(LOCK_HOLD_MS);

    lockedKind.value = "none";
    lockedUsers.value = [];
    lockedUids.value = new Set();
    leavingUids.value = elimSet;
    pacingStatusText.value = "";

    await sleep(skipRequested.value ? 150 : 520);

    remainingPool.value = pool.filter((u) => !elimSet.has(u.uid));
    eliminationRounds.value.unshift({
      round: eliminationRounds.value.length + 1,
      removed: eliminated,
      remainingAfter: remainingPool.value.length,
      timestamp: Date.now(),
    });
  } finally {
    lockedKind.value = "none";
    lockedUsers.value = [];
    lockedUids.value = new Set();
    leavingUids.value = new Set();
    spotlightUids.value = new Set();
    spotlightUser.value = null;
    pacingStatusText.value = "";
    skipRequested.value = false;
    animationPhase.value = "idle";
    isAnimating.value = false;
  }
}

/** 逐个抽选：按当前节奏滚动聚光灯 -> 樱花粉虚线空心框锁定停留 1.5 秒 + 礼花庆贺 */
async function handleDrawOne() {
  if (
    isAnimating.value ||
    remainingToDraw.value <= 0 ||
    remainingPool.value.length === 0
  ) {
    return;
  }

  isAnimating.value = true;
  skipRequested.value = false;
  pacingStatusText.value = "";
  animationPhase.value = "drawing";
  lockedKind.value = "none";
  lockedUsers.value = [];
  lockedUids.value = new Set();
  lastEliminatedBatch.value = [];

  try {
    const pool = remainingPool.value;
    if (pool.length > 1) {
      await runPacingSpotlight({
        pool,
        sampleSize: 1,
        defaultSteps: 22,
        defaultDelayFn: (i, total) => {
          const p = i / total;
          return Math.round(45 + p * p * 220);
        },
      });
    }

    const [lucky] = secureSample(pool, 1);
    if (!lucky) return;

    // 抽中锁定态：亮起樱花粉圆角虚线空心框并停留 1.5 秒
    spotlightUser.value = lucky;
    spotlightUids.value = new Set();
    lockedKind.value = "draw";
    lockedUsers.value = [lucky];
    lockedUids.value = new Set([lucky.uid]);
    pacingStatusText.value = `第 ${winners.value.length + 1} 位中奖锁定`;

    const willFinish = remainingToDraw.value <= 1;
    launchCelebrationConfetti(willFinish ? "grand" : "normal");

    await sleepInterruptible(LOCK_HOLD_MS);

    const record: WinnerRecord = {
      rank: winners.value.length + 1,
      user: lucky,
      drawnAt: Date.now(),
    };
    winners.value.push(record);
    latestWinner.value = record;
    remainingPool.value = pool.filter((u) => u.uid !== lucky.uid);
  } finally {
    lockedKind.value = "none";
    lockedUsers.value = [];
    lockedUids.value = new Set();
    spotlightUids.value = new Set();
    pacingStatusText.value = "";
    skipRequested.value = false;
    animationPhase.value = "idle";
    isAnimating.value = false;
  }
}

/** 一键全部抽出剩余中奖名额：每位中奖者均以樱花粉虚线空心框停留 1.5 秒展示（支持随时跳过） */
async function handleDrawAll() {
  if (
    isAnimating.value ||
    remainingToDraw.value <= 0 ||
    remainingPool.value.length === 0
  ) {
    return;
  }

  isAnimating.value = true;
  skipRequested.value = false;
  pacingStatusText.value = "";
  animationPhase.value = "drawing";
  lockedKind.value = "none";
  lockedUsers.value = [];
  lockedUids.value = new Set();
  lastEliminatedBatch.value = [];

  try {
    const need = Math.min(remainingToDraw.value, remainingPool.value.length);

    if (pacingMode.value !== "default") {
      // 自定义「每跳 N 下 / 每 T 秒抽一人」：逐位滚动 -> 虚线空心框锁定停留 1.5 秒 -> 入榜
      for (let idx = 0; idx < need; idx++) {
        const currentPool = remainingPool.value;
        if (currentPool.length === 0) break;

        if (!skipRequested.value && currentPool.length > 1) {
          await runPacingSpotlight({
            pool: currentPool,
            sampleSize: 1,
            defaultSteps: 12,
            defaultDelayFn: (i) => 55 + i * 10,
            prefixLabel: `第 ${idx + 1}/${need} 位 · `,
          });
        }

        const [lucky] = secureSample(currentPool, 1);
        if (!lucky) break;

        const isLast = idx === need - 1;
        spotlightUser.value = lucky;
        spotlightUids.value = new Set();
        lockedKind.value = "draw";
        lockedUsers.value = [lucky];
        lockedUids.value = new Set([lucky.uid]);
        pacingStatusText.value = `第 ${idx + 1}/${need} 位已抽中`;

        if (isLast) {
          launchCelebrationConfetti("grand");
        } else if (!skipRequested.value) {
          launchCelebrationConfetti("normal");
        }

        if (!skipRequested.value) {
          await sleepInterruptible(LOCK_HOLD_MS);
        } else {
          await sleep(50);
        }

        const record: WinnerRecord = {
          rank: winners.value.length + 1,
          user: lucky,
          drawnAt: Date.now(),
        };
        winners.value.push(record);
        latestWinner.value = record;
        remainingPool.value = currentPool.filter((u) => u.uid !== lucky.uid);
        lockedKind.value = "none";
        lockedUsers.value = [];
        lockedUids.value = new Set();
      }
      return;
    }

    // 默认模式：多点聚光灯预热 -> 逐位虚线空心框锁定停留 1.5 秒揭晓 + 礼花庆贺
    const pool = remainingPool.value;
    await runPacingSpotlight({
      pool,
      sampleSize: Math.min(need, 8, pool.length),
      defaultSteps: 16,
      defaultDelayFn: (i) => 50 + i * 10,
    });

    const picked = secureSample(pool, need);
    spotlightUids.value = new Set();

    for (let idx = 0; idx < picked.length; idx++) {
      const lucky = picked[idx];
      const isLast = idx === picked.length - 1;
      spotlightUser.value = lucky;
      lockedKind.value = "draw";
      lockedUsers.value = [lucky];
      lockedUids.value = new Set([lucky.uid]);
      pacingStatusText.value =
        picked.length > 1
          ? `第 ${idx + 1}/${picked.length} 位已抽中`
          : "已抽中";

      if (isLast) {
        launchCelebrationConfetti("grand");
      } else if (!skipRequested.value) {
        launchCelebrationConfetti("normal");
      }

      if (!skipRequested.value) {
        await sleepInterruptible(LOCK_HOLD_MS);
      } else {
        await sleep(50);
      }

      const record: WinnerRecord = {
        rank: winners.value.length + 1,
        user: lucky,
        drawnAt: Date.now(),
      };
      winners.value.push(record);
      latestWinner.value = record;
      remainingPool.value = remainingPool.value.filter(
        (u) => u.uid !== lucky.uid,
      );
      lockedKind.value = "none";
      lockedUsers.value = [];
      lockedUids.value = new Set();
    }
  } finally {
    lockedKind.value = "none";
    lockedUsers.value = [];
    lockedUids.value = new Set();
    spotlightUids.value = new Set();
    pacingStatusText.value = "";
    skipRequested.value = false;
    animationPhase.value = "idle";
    isAnimating.value = false;
  }
}

/** 清理所有卡片在 FLIP 洗牌期间残留的内联 transform/transition */
function clearCardInlineTransforms() {
  for (const el of cardElMap.values()) {
    el.style.transition = "";
    el.style.transform = "";
    el.style.zIndex = "";
  }
}

/** 执行一轮真实 FLIP 飞舞换位洗牌（<= 180 张卡） */
async function performFlipShuffleStep(stepDurationMs: number): Promise<void> {
  const beforeRects = new Map<string, DOMRect>();
  for (const u of remainingPool.value) {
    const el = cardElMap.get(u.uid);
    if (el) {
      beforeRects.set(u.uid, el.getBoundingClientRect());
    }
  }

  remainingPool.value = secureSample(
    remainingPool.value,
    remainingPool.value.length,
  );
  await nextTick();
  if (isComponentUnmounted) return;

  const movedEls: HTMLElement[] = [];
  for (const u of remainingPool.value) {
    const el = cardElMap.get(u.uid);
    const before = beforeRects.get(u.uid);
    if (!el || !before) continue;
    const after = el.getBoundingClientRect();
    const dx = before.left - after.left;
    const dy = before.top - after.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
    const tilt = secureRandomInt(15) - 7;
    el.style.transition = "none";
    el.style.transform = `translate3d(${dx}px, ${dy}px, 0) rotate(${tilt}deg) scale(0.95)`;
    el.style.zIndex = String(10 + secureRandomInt(20));
    movedEls.push(el);
  }

  if (movedEls.length > 0) {
    // 强制回流使初始偏移帧生效，再丝滑飞入新位置
    void document.body.offsetHeight;
    const moveMs = Math.max(240, Math.round(stepDurationMs * 0.84));
    for (const el of movedEls) {
      el.style.transition = `transform ${moveMs}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = "translate3d(0, 0, 0) rotate(0deg) scale(1)";
    }
  }

  await sleep(stepDurationMs);
  clearCardInlineTransforms();
}

/** 抽卡模式多阶段洗牌流程（严格走满设定秒数，不允许中途跳过） */
async function runCardShuffle(options: {
  flipFromFront: boolean;
}): Promise<void> {
  if (isAnimating.value || isShuffling.value || isAllDrawn.value) return;
  if (remainingPool.value.length === 0) return;

  const totalSec = effectiveShuffleSeconds.value;
  const totalMs = totalSec * 1000;
  const startAt = performance.now();

  isAnimating.value = true;
  isShuffling.value = true;
  isWaveShuffling.value = false;
  cardSelectHint.value = "";
  cardActionMode.value = null;
  revealedCardUids.value = new Set();
  lockedKind.value = "none";
  lockedUsers.value = [];
  lockedUids.value = new Set();
  spotlightUids.value = new Set();
  spotlightUser.value = null;
  shuffleProgress.value = 0;
  shuffleRemainSec.value = totalSec;
  shufflePhaseText.value = options.flipFromFront
    ? "正在将全部候选卡翻至背面..."
    : "正在重新洗牌打乱顺序...";

  const tickProgress = () => {
    if (isComponentUnmounted || !isShuffling.value) return;
    const elapsed = performance.now() - startAt;
    const ratio = Math.min(1, elapsed / totalMs);
    shuffleProgress.value = ratio * 100;
    shuffleRemainSec.value = Math.max(0, (totalMs - elapsed) / 1000);
    if (ratio < 1) {
      shuffleRafId = requestAnimationFrame(tickProgress);
    }
  };
  shuffleRafId = requestAnimationFrame(tickProgress);

  try {
    // 阶段 1：如从正面切入，先波浪式 3D 翻背隐藏身份
    if (options.flipFromFront || cardDeckFaceState.value === "front") {
      isFlippingDeck.value = true;
      cardDeckFaceState.value = "back";
      const flipWait = Math.min(720, Math.max(380, Math.round(totalMs * 0.14)));
      await sleep(flipWait);
      isFlippingDeck.value = false;
    }

    if (isComponentUnmounted) return;

    // 阶段 2：多轮花式洗牌（<= 180 人用真 FLIP 飞舞交换；181~300 人用零重排 GPU 波形交错洗牌）
    const useExactFlip =
      remainingPool.value.length > 1 &&
      remainingPool.value.length <= CARD_FLIP_EXACT_MAX;

    if (!useExactFlip && remainingPool.value.length > 1) {
      isWaveShuffling.value = true;
    }

    let round = 0;
    while (!isComponentUnmounted) {
      const remainMs = totalMs - (performance.now() - startAt);
      if (remainMs <= 420) break;
      round += 1;

      if (remainMs > totalMs * 0.25) {
        shufflePhaseText.value = `正在执行第 ${round} 轮密码学交错洗牌...`;
      } else {
        shufflePhaseText.value = "终极随机乱序并重新分配卡背编号...";
      }

      if (remainingPool.value.length <= 1) {
        await sleep(Math.min(350, remainMs));
        break;
      }

      if (useExactFlip) {
        const stepMs = Math.min(
          Math.max(460, Math.min(860, Math.round(remainMs * 0.72))),
          Math.max(260, remainMs - 240),
        );
        await performFlipShuffleStep(stepMs);
      } else {
        remainingPool.value = secureSample(
          remainingPool.value,
          remainingPool.value.length,
        );
        const stepMs = Math.min(820, Math.max(280, remainMs - 240));
        await sleep(stepMs);
      }
    }

    // 阶段 3：收尾终极密码学乱序与齐整落位
    isWaveShuffling.value = false;
    clearCardInlineTransforms();
    if (remainingPool.value.length > 1) {
      remainingPool.value = secureSample(
        remainingPool.value,
        remainingPool.value.length,
      );
    }
    shufflePhaseText.value = "洗牌完成，卡背已重新编号归位！";

    const finalRemain = totalMs - (performance.now() - startAt);
    if (finalRemain > 16 && !isComponentUnmounted) {
      await sleep(finalRemain);
    }
    shuffleProgress.value = 100;
    shuffleRemainSec.value = 0;
  } finally {
    if (shuffleRafId !== null) {
      cancelAnimationFrame(shuffleRafId);
      shuffleRafId = null;
    }
    isWaveShuffling.value = false;
    isFlippingDeck.value = false;
    clearCardInlineTransforms();
    isShuffling.value = false;
    isAnimating.value = false;
    shufflePhaseText.value = "";
    // 剩余人数不再大于待抽选人数时自动切为「选卡」并隐藏「筛卡」；否则默认不选，必须让用户选择后再翻牌
    cardActionMode.value = canEliminate.value ? null : "draw";
  }
}

/** 顶部舞台模式切换：双向保留已抽中/已筛除/剩余池结果 */
async function handleSwitchStageMode(target: StageDrawMode) {
  if (isAnimating.value || isShuffling.value || stageMode.value === target) {
    return;
  }
  cardSelectHint.value = "";

  if (target === "cards") {
    if (!canUseCardMode.value) return;
    stageMode.value = "cards";
    avatarDisplayMode.value = "all";
    await nextTick();
    if (isAllDrawn.value || remainingPool.value.length === 0) {
      cardDeckFaceState.value = "front";
      revealedCardUids.value = new Set();
      cardActionMode.value = null;
      return;
    }
    await runCardShuffle({ flipFromFront: true });
    return;
  }

  // 从抽卡模式切回现有默认模式：先将所有卡片翻转回正面，不洗牌
  if (cardDeckFaceState.value === "back") {
    isAnimating.value = true;
    isFlippingDeck.value = true;
    cardDeckFaceState.value = "front";
    revealedCardUids.value = new Set();
    await sleep(620);
    isFlippingDeck.value = false;
    isAnimating.value = false;
  }
  stageMode.value = "default";
  cardActionMode.value = null;
}

/** 抽卡模式：点击某张背面卡片进行「选卡（抽中）」或「筛卡（淘汰）」 */
async function handlePickCard(user: CandidateProfile) {
  if (
    stageMode.value !== "cards" ||
    isAnimating.value ||
    isShuffling.value ||
    isAllDrawn.value ||
    !isCardFaceDown(user.uid)
  ) {
    return;
  }

  if (!cardActionMode.value) {
    cardSelectHint.value = "请先在上方选择「选卡」或「筛卡」后再点击卡片喵~";
    shakeCardControls.value = false;
    await nextTick();
    shakeCardControls.value = true;
    setTimeout(() => {
      shakeCardControls.value = false;
    }, 420);
    return;
  }

  // 若选了「筛卡」但剩余人数已不大于抽选人数，自动切回「选卡」
  if (cardActionMode.value === "elim" && !canEliminate.value) {
    cardActionMode.value = "draw";
    return;
  }

  const action = cardActionMode.value;
  cardSelectHint.value = "";
  isAnimating.value = true;
  skipRequested.value = false;
  animationPhase.value = action === "draw" ? "drawing" : "eliminating";
  if (action === "draw") {
    lastEliminatedBatch.value = [];
  } else {
    latestWinner.value = null;
  }

  try {
    // 1. 先将该张卡片 3D 翻转回正面揭晓身份
    const nextRevealed = new Set(revealedCardUids.value);
    nextRevealed.add(user.uid);
    revealedCardUids.value = nextRevealed;
    await sleep(500);
    if (isComponentUnmounted) return;

    // 2. 亮起对应颜色的圆角虚线空心长方形底，并停留 1.5 秒
    spotlightUser.value = user;
    spotlightUids.value = new Set();
    lockedKind.value = action === "draw" ? "draw" : "elim";
    lockedUsers.value = [user];
    lockedUids.value = new Set([user.uid]);
    pacingStatusText.value =
      action === "draw"
        ? `翻牌抽中 · 第 ${winners.value.length + 1} 位`
        : "翻牌筛中";

    if (action === "draw") {
      const willFinish = remainingToDraw.value <= 1;
      launchCelebrationConfetti(willFinish ? "grand" : "normal");
    }

    await sleep(LOCK_HOLD_MS);
    if (isComponentUnmounted) return;

    // 3. 1.5 秒后执行入榜或飞出退场（期间不自动洗牌）
    if (action === "draw") {
      const record: WinnerRecord = {
        rank: winners.value.length + 1,
        user,
        drawnAt: Date.now(),
      };
      winners.value.push(record);
      latestWinner.value = record;
      remainingPool.value = remainingPool.value.filter(
        (u) => u.uid !== user.uid,
      );
      const afterRev = new Set(revealedCardUids.value);
      afterRev.delete(user.uid);
      revealedCardUids.value = afterRev;

      // 全部中奖名额抽完后，自动把剩余卡片全部翻回正面亮底牌
      if (remainingToDraw.value === 0 && remainingPool.value.length > 0) {
        lockedKind.value = "none";
        lockedUsers.value = [];
        lockedUids.value = new Set();
        isFlippingDeck.value = true;
        cardDeckFaceState.value = "front";
        revealedCardUids.value = new Set();
        await sleep(620);
        isFlippingDeck.value = false;
      }
    } else {
      lockedKind.value = "none";
      lockedUsers.value = [];
      lockedUids.value = new Set();
      leavingUids.value = new Set([user.uid]);
      lastEliminatedBatch.value = [user];
      await sleep(360);
      if (isComponentUnmounted) return;

      remainingPool.value = remainingPool.value.filter(
        (u) => u.uid !== user.uid,
      );
      const afterRev = new Set(revealedCardUids.value);
      afterRev.delete(user.uid);
      revealedCardUids.value = afterRev;
      eliminationRounds.value.unshift({
        round: eliminationRounds.value.length + 1,
        removed: [user],
        remainingAfter: remainingPool.value.length,
        timestamp: Date.now(),
      });
    }

    if (!canEliminate.value && remainingToDraw.value > 0) {
      cardActionMode.value = "draw";
    }
  } finally {
    lockedKind.value = "none";
    lockedUsers.value = [];
    lockedUids.value = new Set();
    leavingUids.value = new Set();
    spotlightUids.value = new Set();
    spotlightUser.value = null;
    pacingStatusText.value = "";
    skipRequested.value = false;
    animationPhase.value = "idle";
    isAnimating.value = false;
  }
}

/** 重置本场抽选状态（不重拉接口，直接恢复当前入池候选人再抽一次） */
function handleReplayStage() {
  if (isAnimating.value || isShuffling.value) return;
  remainingPool.value = [...props.initialPool];
  winners.value = [];
  eliminationRounds.value = [];
  lastEliminatedBatch.value = [];
  latestWinner.value = null;
  spotlightUser.value = null;
  spotlightUids.value = new Set();
  lockedKind.value = "none";
  lockedUsers.value = [];
  lockedUids.value = new Set();
  leavingUids.value = new Set();
  revealedCardUids.value = new Set();
  cardSelectHint.value = "";

  if (stageMode.value === "cards") {
    if (remainingPool.value.length > CARD_MODE_MAX_POOL) {
      cardDeckFaceState.value = "front";
      stageMode.value = "default";
      cardActionMode.value = null;
    } else {
      cardDeckFaceState.value = "front";
      void nextTick().then(() => runCardShuffle({ flipFromFront: true }));
    }
  }
}

/** 判断是否为脱敏占位 ID（演示模式使用 1xxxxxx1 / BV1xxxxxxxxx / 1xxxx1，不生成外链） */
function isPlaceholderId(id: string): boolean {
  return /x{3,}/i.test(id);
}

const targetMeta = computed(() => {
  const mode = props.detail.sourceType ?? "dynamic";
  if (mode === "video") {
    const id = props.detail.bvid || `av${props.detail.aid || ""}`;
    return {
      modeLabel: "视频",
      badgeText: `视频 ${id}`,
      href: isPlaceholderId(id) ? "" : `https://www.bilibili.com/video/${id}`,
      copyPrefix: `🎉 哔哩哔哩视频 ${id}`,
      fileSuffix: id,
    };
  }
  if (mode === "global") {
    return {
      modeLabel: "全局",
      badgeText: `全局 · UID ${props.detail.upMid}`,
      href: isPlaceholderId(props.detail.upMid)
        ? ""
        : `https://space.bilibili.com/${props.detail.upMid}`,
      copyPrefix: `🎉 哔哩哔哩 UP 主 ${props.detail.upName} (UID: ${props.detail.upMid}) 全局`,
      fileSuffix: `global-${props.detail.upMid}`,
    };
  }
  const cleanOpus = props.detail.opusId.replace(/^dynamic:/, "");
  return {
    modeLabel: "动态",
    badgeText: `Opus ${cleanOpus}`,
    href: isPlaceholderId(cleanOpus)
      ? ""
      : `https://www.bilibili.com/opus/${cleanOpus}`,
    copyPrefix: `🎉 哔哩哔哩动态 ${cleanOpus}`,
    fileSuffix: cleanOpus,
  };
});

/** 一键复制中奖名单（可直接粘贴发 B 站动态公布） */
async function handleCopyWinners() {
  if (winners.value.length === 0) return;
  const lines = [
    `${targetMeta.value.copyPrefix} 抽奖结果（共 ${winners.value.length} 位）`,
    ...winners.value.map((w) =>
      isPlaceholderId(w.user.uid)
        ? `${w.rank}. @${w.user.uname} (UID: ${w.user.uid})`
        : `${w.rank}. @${w.user.uname} (UID: ${w.user.uid}) https://space.bilibili.com/${w.user.uid}`,
    ),
  ];
  try {
    await navigator.clipboard.writeText(lines.join("\n"));
    copiedNotice.value = true;
    setTimeout(() => {
      copiedNotice.value = false;
    }, 2200);
  } catch {
    // 剪贴板不可用时静默忽略
  }
}

/** 导出完整中奖与筛人审计 JSON */
function handleExportJson() {
  const report = {
    sourceType: props.detail.sourceType ?? "dynamic",
    target: targetMeta.value.badgeText,
    opusId: props.detail.opusId,
    bvid: props.detail.bvid,
    upName: props.detail.upName,
    upMid: props.detail.upMid,
    initialPoolCount: props.initialPool.length,
    targetWinnerCount: props.targetWinnerCount,
    exportedAt: new Date().toISOString(),
    winners: winners.value.map((w) => ({
      rank: w.rank,
      uid: w.user.uid,
      uname: w.user.uname,
      level: w.user.level,
      drawnAt: new Date(w.drawnAt).toISOString(),
    })),
    eliminationRounds: eliminationRounds.value.map((r) => ({
      round: r.round,
      removedCount: r.removed.length,
      remainingAfter: r.remainingAfter,
      removed: r.removed.map((u) => ({ uid: u.uid, uname: u.uname })),
    })),
  };
  const blob = new Blob([JSON.stringify(report, null, 2)], {
    type: "application/json;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `meow-bili-lottery-${targetMeta.value.fileSuffix}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
</script>

<template>
  <div class="space-y-5">
    <!-- 顶部动态/视频/全局概览与状态条 -->
    <div
      class="bento-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
    >
      <div class="flex items-center gap-3.5 min-w-0">
        <UserAvatar
          :src="detail.upAvatar"
          :name="detail.upName"
          :uid="detail.upMid"
          size-class="w-12 h-12 text-base"
        />
        <div class="min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span
              class="text-sm font-bold text-slate-800 dark:text-slate-100 truncate"
            >
              {{ detail.upName }}
            </span>
            <a
              v-if="targetMeta.href"
              :href="targetMeta.href"
              target="_blank"
              rel="noopener noreferrer"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#eaf1fc] dark:bg-sky-500/15 text-[#3b76e5] dark:text-sky-300 hover:underline"
            >
              <span>{{ targetMeta.badgeText }}</span>
              <ExternalLink class="w-3 h-3" />
            </a>
            <span
              v-else
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono bg-[#eaf1fc] dark:bg-sky-500/15 text-[#3b76e5] dark:text-sky-300"
            >
              <span>{{ targetMeta.badgeText }}</span>
            </span>
          </div>
          <p
            v-if="detail.textSnippet"
            class="text-xs text-slate-500 dark:text-slate-400 truncate mt-1 max-w-xl"
          >
            {{ detail.textSnippet }}
          </p>
        </div>
      </div>

      <div class="flex items-center gap-2 md:shrink-0 flex-wrap max-w-full">
        <button
          type="button"
          :disabled="isAnimating || isShuffling"
          @click="handleReplayStage"
          class="btn-ghost text-xs border border-[#dce6f5] dark:border-[#293855]"
        >
          <RotateCcw class="w-3.5 h-3.5" />
          <span>重置本场</span>
        </button>
        <button
          type="button"
          :disabled="isAnimating || isShuffling"
          @click="emit('back')"
          class="btn-ghost text-xs border border-[#dce6f5] dark:border-[#293855]"
        >
          <ArrowLeft class="w-3.5 h-3.5" />
          <span>返回改规则</span>
        </button>
      </div>
    </div>

    <!-- 主舞台双栏布局：左侧主互动与候选头像阵，右侧中奖荣耀台 -->
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <!-- 左侧 8 栏：模式切换 + 中央聚光灯舞台 + 筛人/抽选控制 + 候选头像墙 -->
      <div class="lg:col-span-8 space-y-4">
        <!-- 抽选模式切换条（保留现有进度与结果；剩余 > 300 人时禁用抽卡模式） -->
        <div
          class="bento-card p-1.5 grid grid-cols-2 gap-1.5 bg-[#f4f7fd]/90 dark:bg-[#101726]/90"
        >
          <button
            type="button"
            :disabled="isAnimating || isShuffling"
            @click="handleSwitchStageMode('default')"
            class="py-2.5 px-4 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            :class="
              stageMode === 'default'
                ? 'bg-white dark:bg-[#1e2a42] text-[#fb7299] shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            "
          >
            <Wand2 class="w-4 h-4 shrink-0" />
            <span>聚光灯模式</span>
          </button>
          <button
            type="button"
            :disabled="isAnimating || isShuffling || !canUseCardMode"
            @click="handleSwitchStageMode('cards')"
            class="py-2.5 px-4 rounded-2xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed"
            :class="
              stageMode === 'cards'
                ? 'bg-white dark:bg-[#1e2a42] text-[#7c7cf6] shadow-sm'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
            "
            :title="
              canUseCardMode
                ? '切换至翻牌抽卡模式（保留当前进度与中奖结果）'
                : `剩余人数大于 ${CARD_MODE_MAX_POOL} 人时不允许启用抽卡模式，请先在聚光灯模式筛至 ${CARD_MODE_MAX_POOL} 人以内`
            "
          >
            <Layers class="w-4 h-4 shrink-0" />
            <span>翻牌抽卡</span>
            <span
              v-if="!canUseCardMode"
              class="text-[10px] font-normal opacity-75"
            >
              (需≤{{ CARD_MODE_MAX_POOL }}人)
            </span>
          </button>
        </div>

        <!-- 1. 实时聚光灯展示框 -->
        <div
          class="bento-card p-6 relative overflow-hidden bg-gradient-to-br from-white via-[#fdf7fa] to-[#f2f7ff] dark:from-[#151d2e] dark:via-[#1a1930] dark:to-[#131d33]"
        >
          <!-- 顶部四格数字状态 -->
          <div class="grid grid-cols-4 gap-2 mb-5">
            <div class="bento-tile py-2 px-3 text-center">
              <div class="text-[10px] text-slate-400">当前剩余池</div>
              <div
                class="text-lg font-extrabold text-slate-800 dark:text-slate-100 tabular-nums"
              >
                {{ remainingPool.length }}
              </div>
            </div>
            <div class="bento-tile py-2 px-3 text-center">
              <div class="text-[10px] text-slate-400">计划抽选</div>
              <div class="text-lg font-extrabold text-[#fb7299] tabular-nums">
                {{ targetWinnerCount }}
              </div>
            </div>
            <div class="bento-tile py-2 px-3 text-center">
              <div class="text-[10px] text-slate-400">已揭晓中奖</div>
              <div
                class="text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums"
              >
                {{ winners.length }}
              </div>
            </div>
            <div class="bento-tile py-2 px-3 text-center">
              <div class="text-[10px] text-slate-400">累计筛除</div>
              <div
                class="text-lg font-extrabold text-slate-500 dark:text-slate-400 tabular-nums"
              >
                {{ totalEliminatedCount }}
              </div>
            </div>
          </div>

          <!-- 中央动态聚光灯窗口 -->
          <div
            class="rounded-[22px] border border-[#f5d2df] dark:border-[#372c4e] bg-white/85 dark:bg-[#101728]/85 px-6 py-7 text-center min-h-[176px] flex flex-col items-center justify-center relative"
          >
            <!-- 正在洗牌中特写（抽卡模式专属，不允许跳过） -->
            <template v-if="isShuffling">
              <div class="flex flex-col items-center gap-2.5 w-full max-w-md">
                <div
                  class="w-12 h-12 rounded-2xl bg-[#eeecff] dark:bg-indigo-500/20 text-[#7c7cf6] flex items-center justify-center shadow-sm"
                >
                  <Shuffle class="w-6 h-6 animate-spin" />
                </div>
                <p
                  class="text-sm font-extrabold text-slate-800 dark:text-slate-100"
                >
                  {{ shufflePhaseText || "正在洗牌打乱顺序..." }}
                </p>
                <p class="text-[11px] text-slate-400 font-mono">
                  密码学真随机洗牌 · 剩余 {{ shuffleRemainSec.toFixed(1) }}s
                </p>
              </div>
            </template>

            <!-- 正在滚轮抽奖/筛人 或 锁定停留 1.5 秒展示（带不同颜色的圆角虚线空心长方形底） -->
            <template v-else-if="isAnimating && spotlightUser">
              <div
                class="flex items-center justify-center gap-2 flex-wrap mb-3.5"
              >
                <div
                  class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-colors"
                  :class="
                    lockedKind === 'draw'
                      ? 'bg-gradient-to-r from-[#fb7299] to-[#f472b6] text-white shadow-sm'
                      : lockedKind === 'elim'
                        ? 'bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-sm'
                        : animationPhase === 'eliminating'
                          ? 'bg-orange-100 text-orange-600 dark:bg-orange-500/20 dark:text-orange-300'
                          : 'bg-[#fdebf1] text-[#e0527b] dark:bg-[#fb7299]/20 dark:text-[#ff98b6]'
                  "
                >
                  <Crown v-if="lockedKind === 'draw'" class="w-3.5 h-3.5" />
                  <Scissors
                    v-else-if="lockedKind === 'elim'"
                    class="w-3.5 h-3.5"
                  />
                  <Sparkles v-else class="w-3.5 h-3.5 animate-spin" />
                  <span>
                    {{
                      lockedKind === "draw"
                        ? "🎉 抽中锁定！"
                        : lockedKind === "elim"
                          ? "✂️ 筛中锁定！"
                          : animationPhase === "eliminating"
                            ? "聚光灯锁定本轮筛除目标中..."
                            : "幸运转盘抽选中..."
                    }}
                  </span>
                  <span
                    v-if="pacingStatusText"
                    class="ml-1 px-2 py-0.5 rounded-full font-mono text-[10px]"
                    :class="
                      lockedKind !== 'none'
                        ? 'bg-white/25 text-white'
                        : 'bg-white/75 dark:bg-black/25'
                    "
                  >
                    {{ pacingStatusText }}
                  </span>
                </div>
                <button
                  v-if="!skipRequested && stageMode === 'default'"
                  type="button"
                  @click="requestSkipAnimation"
                  class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-slate-300 hover:text-[#fb7299] transition-colors cursor-pointer"
                  title="跳过当前等待，立即揭晓本轮结果"
                >
                  <FastForward class="w-3 h-3" />
                  <span>跳过动画</span>
                </button>
              </div>

              <!-- 锁定态 A：默认批量筛中多人时的圆角虚线空心长方形清单 -->
              <div
                v-if="lockedKind === 'elim' && lockedUsers.length > 1"
                :key="`elim-batch-${lockedUsers[0]?.uid}-${lockedUsers.length}`"
                class="locked-rect-elim px-5 py-3.5 max-w-full"
              >
                <div class="flex items-center justify-center flex-wrap gap-2">
                  <div
                    v-for="u in lockedUsers.slice(0, 8)"
                    :key="u.uid"
                    class="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-xl border border-dashed border-orange-400/75 dark:border-orange-400/60"
                  >
                    <UserAvatar
                      :src="u.avatar"
                      :name="u.uname"
                      :uid="u.uid"
                      size-class="w-7 h-7 text-[10px]"
                    />
                    <span
                      class="text-xs font-bold text-slate-800 dark:text-slate-100 max-w-[100px] truncate"
                    >
                      {{ u.uname }}
                    </span>
                  </div>
                  <span
                    v-if="lockedUsers.length > 8"
                    class="px-2.5 py-1 rounded-full text-[11px] font-bold text-orange-600 dark:text-orange-300 border border-dashed border-orange-400/70"
                  >
                    +{{ lockedUsers.length - 8 }} 人
                  </span>
                </div>
              </div>

              <!-- 锁定态 B：单人抽中 / 单人筛中（含连续逐人筛）的圆角虚线边缘空心长方形底 -->
              <div
                v-else-if="lockedKind !== 'none'"
                :key="`${lockedKind}-${spotlightUser.uid}`"
                class="inline-flex items-center gap-4 px-7 py-4 max-w-full"
                :class="
                  lockedKind === 'draw'
                    ? 'locked-rect-draw'
                    : 'locked-rect-elim'
                "
              >
                <UserAvatar
                  :src="spotlightUser.avatar"
                  :name="spotlightUser.uname"
                  :uid="spotlightUser.uid"
                  :size-class="
                    lockedKind === 'draw'
                      ? 'w-16 h-16 text-xl ring-4 ring-[#fb7299]/35'
                      : 'w-16 h-16 text-xl ring-4 ring-orange-400/35'
                  "
                />
                <div class="text-left min-w-0">
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <span
                      class="text-xl font-extrabold text-slate-800 dark:text-slate-100 truncate max-w-[240px]"
                    >
                      {{ spotlightUser.uname }}
                    </span>
                    <span
                      v-if="spotlightUser.isUpOwnerSelf"
                      class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#fb7299]/15 text-[#fb7299]"
                    >
                      UP
                    </span>
                  </div>
                  <div class="text-xs font-mono text-slate-400 mt-0.5">
                    UID {{ spotlightUser.uid }}
                    <span
                      v-if="spotlightUser.level !== null"
                      class="ml-1.5 text-[#4f8ff7]"
                    >
                      LV.{{ spotlightUser.level }}
                    </span>
                  </div>
                </div>
              </div>

              <!-- 滚轮高速滚动中的过渡展示 -->
              <div v-else class="flex items-center gap-3.5">
                <UserAvatar
                  :src="spotlightUser.avatar"
                  :name="spotlightUser.uname"
                  :uid="spotlightUser.uid"
                  size-class="w-16 h-16 text-xl spotlight-active"
                />
                <div class="text-left">
                  <div
                    class="text-lg font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5"
                  >
                    <span>{{ spotlightUser.uname }}</span>
                    <span
                      v-if="spotlightUser.isUpOwnerSelf"
                      class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#fb7299]/15 text-[#fb7299]"
                    >
                      UP
                    </span>
                  </div>
                  <div class="text-xs font-mono text-slate-400">
                    UID {{ spotlightUser.uid }}
                  </div>
                </div>
              </div>
            </template>

            <!-- 刚揭晓的中奖者特写（保留精致樱花粉圆角虚线空心长方形框） -->
            <template v-else-if="latestWinner">
              <div
                :key="latestWinner.user.uid"
                class="animate-winner-reveal flex flex-col items-center gap-3"
              >
                <span
                  class="inline-flex items-center gap-1 px-3 py-0.5 rounded-full text-[11px] font-bold bg-gradient-to-r from-[#fb7299] to-[#7c7cf6] text-white shadow-sm"
                >
                  <Crown class="w-3.5 h-3.5" />
                  <span>第 {{ latestWinner.rank }} 位中奖幸运儿诞生啦喵！</span>
                </span>
                <div
                  class="locked-rect-draw-static inline-flex items-center gap-4 px-7 py-3.5 max-w-full"
                >
                  <UserAvatar
                    :src="latestWinner.user.avatar"
                    :name="latestWinner.user.uname"
                    :uid="latestWinner.user.uid"
                    size-class="w-16 h-16 text-xl ring-4 ring-[#fb7299]/40"
                  />
                  <div class="text-left min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span
                        class="text-xl font-extrabold text-slate-800 dark:text-slate-100 truncate max-w-[240px]"
                      >
                        {{ latestWinner.user.uname }}
                      </span>
                      <span
                        v-if="latestWinner.user.isUpOwnerSelf"
                        class="px-1.5 py-0.5 rounded-md text-[10px] font-bold bg-[#fb7299]/15 text-[#fb7299]"
                      >
                        UP
                      </span>
                    </div>
                    <div class="text-xs font-mono text-slate-400">
                      UID {{ latestWinner.user.uid }}
                      <span
                        v-if="latestWinner.user.level !== null"
                        class="ml-1.5 text-[#4f8ff7]"
                      >
                        LV.{{ latestWinner.user.level }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </template>

            <!-- 刚完成一轮筛人的退场汇报 -->
            <template v-else-if="lastEliminatedBatch.length > 0">
              <div class="space-y-2.5 w-full">
                <div
                  class="text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  第 {{ eliminationRounds[0]?.round }} 轮已筛除
                  <strong class="text-rose-500">{{
                    lastEliminatedBatch.length
                  }}</strong>
                  人，池内剩余
                  <strong class="text-slate-800 dark:text-slate-100">{{
                    remainingPool.length
                  }}</strong>
                  人
                </div>
                <div class="flex items-center justify-center flex-wrap gap-1.5">
                  <div
                    v-for="u in lastEliminatedBatch.slice(0, 12)"
                    :key="u.uid"
                    class="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-100 dark:bg-white/8 text-[11px] text-slate-500 dark:text-slate-400"
                  >
                    <UserAvatar
                      :src="u.avatar"
                      :name="u.uname"
                      :uid="u.uid"
                      size-class="w-5 h-5 text-[9px] grayscale"
                    />
                    <span class="max-w-[84px] truncate">{{ u.uname }}</span>
                  </div>
                  <span
                    v-if="lastEliminatedBatch.length > 12"
                    class="text-[11px] text-slate-400"
                  >
                    +{{ lastEliminatedBatch.length - 12 }} 人
                  </span>
                </div>
              </div>
            </template>

            <!-- 初始待机态 -->
            <template v-else>
              <div
                class="w-12 h-12 rounded-2xl flex items-center justify-center mb-2.5"
                :class="
                  stageMode === 'cards'
                    ? 'bg-[#eeecff] dark:bg-indigo-500/20 text-[#7c7cf6]'
                    : 'bg-[#fdebf1] dark:bg-[#fb7299]/18 text-[#fb7299]'
                "
              >
                <Layers v-if="stageMode === 'cards'" class="w-6 h-6" />
                <Wand2 v-else class="w-6 h-6" />
              </div>
              <p class="text-sm font-bold text-slate-700 dark:text-slate-200">
                <template v-if="stageMode === 'cards'">
                  <template v-if="isAllDrawn">
                    全部中奖名额已揭晓，剩余卡背已自动翻回正面亮底牌喵~
                  </template>
                  <template v-else-if="cardActionMode === 'draw'">
                    当前为「选卡」模式，点击下方任意编号卡背直接抽中 1
                    位幸运儿喵~
                  </template>
                  <template v-else-if="cardActionMode === 'elim'">
                    当前为「筛卡」模式，点击下方任意编号卡背将其淘汰出池喵~
                  </template>
                  <template v-else>
                    洗牌完毕！请先选择下方「选卡」或「筛卡」，再点击编号卡片翻牌喵~
                  </template>
                </template>
                <template v-else>
                  候选池已就绪，随时可以开始筛人或抽选喵~
                </template>
              </p>
              <p class="text-xs text-slate-400 mt-1">
                全程使用浏览器密码学随机数 crypto.getRandomValues 公平无偏抽取
              </p>
            </template>
          </div>

          <!-- ========== 控制台分支 A：翻牌抽卡模式 ========== -->
          <template v-if="stageMode === 'cards'">
            <!-- 洗牌中：仅展示洗牌进度条，隐藏包括洗牌秒数在内的所有其他控件（不允许跳过） -->
            <div v-if="isShuffling" class="mt-5 bento-tile p-4 space-y-2.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <span
                  class="inline-flex items-center gap-2 font-bold text-[#5b5ce6] dark:text-indigo-300"
                >
                  <Shuffle class="w-4 h-4 animate-spin" />
                  <span>{{ shufflePhaseText || "正在洗牌打乱顺序..." }}</span>
                </span>
                <span
                  class="font-mono text-[11px] font-bold text-slate-500 dark:text-slate-300 tabular-nums"
                >
                  {{ Math.round(shuffleProgress) }}% · 剩
                  {{ shuffleRemainSec.toFixed(1) }}s
                </span>
              </div>
              <div
                class="w-full h-2.5 rounded-full bg-slate-200/85 dark:bg-slate-800 overflow-hidden"
              >
                <div
                  class="h-full rounded-full bg-gradient-to-r from-[#fb7299] via-[#7c7cf6] to-[#4f8ff7] transition-[width] duration-75"
                  :style="{ width: `${Math.min(100, shuffleProgress)}%` }"
                />
              </div>
            </div>

            <!-- 洗牌完成 & 仍有待抽名额：显示「再次洗牌」「选卡 / 筛卡」「洗牌秒数」 -->
            <div
              v-else-if="!isAllDrawn"
              class="mt-5 bento-tile p-4 space-y-3.5"
              :class="{ 'animate-gentle-shake': shakeCardControls }"
            >
              <div class="flex items-center justify-between gap-3 flex-wrap">
                <!-- 左侧两个操作选块：选卡 / 筛卡（剩余 <= 待抽时自动选卡并隐藏筛卡） -->
                <div class="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    :disabled="isAnimating"
                    @click="
                      cardActionMode = 'draw';
                      cardSelectHint = '';
                    "
                    class="px-4 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45"
                    :class="
                      cardActionMode === 'draw'
                        ? 'bg-gradient-to-r from-[#fb7299] to-[#f46b9a] border-[#fb7299] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] border-[#dce6f5] dark:border-[#2a3956] text-slate-600 dark:text-slate-300 hover:border-[#fb7299]'
                    "
                  >
                    <Crown class="w-3.5 h-3.5" />
                    <span>选卡（抽中）</span>
                  </button>

                  <transition name="card-action-fade">
                    <button
                      v-if="canEliminate"
                      type="button"
                      :disabled="isAnimating"
                      @click="
                        cardActionMode = 'elim';
                        cardSelectHint = '';
                      "
                      class="px-4 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer inline-flex items-center gap-1.5 disabled:opacity-45 whitespace-nowrap"
                      :class="
                        cardActionMode === 'elim'
                          ? 'bg-gradient-to-r from-orange-500 to-amber-500 border-orange-500 text-white shadow-sm'
                          : 'bg-white dark:bg-[#151d2e] border-[#dce6f5] dark:border-[#2a3956] text-slate-600 dark:text-slate-300 hover:border-orange-400'
                      "
                    >
                      <Scissors class="w-3.5 h-3.5" />
                      <span>筛卡（淘汰）</span>
                    </button>
                  </transition>
                </div>

                <!-- 右侧：再次洗牌按钮 -->
                <button
                  type="button"
                  :disabled="isAnimating || remainingPool.length <= 1"
                  @click="runCardShuffle({ flipFromFront: false })"
                  class="btn-sky text-xs px-4 py-2"
                >
                  <Shuffle class="w-3.5 h-3.5" />
                  <span>再次洗牌</span>
                </button>
              </div>

              <!-- 选卡 / 筛卡状态提示 -->
              <div
                v-if="cardSelectHint"
                class="px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 text-[11px] font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-1.5"
              >
                <MousePointerClick class="w-3.5 h-3.5 shrink-0" />
                <span>{{ cardSelectHint }}</span>
              </div>
              <div
                v-else-if="!canEliminate"
                class="px-3 py-2 rounded-xl bg-emerald-50/90 dark:bg-emerald-500/12 border border-emerald-200/80 dark:border-emerald-500/25 text-[11px] text-emerald-700 dark:text-emerald-300 font-medium"
              >
                剩余 {{ remainingPool.length }} 人已不大于待抽选名额（{{
                  remainingToDraw
                }}
                人），已自动切换为「选卡」模式并隐藏「筛卡」选项喵~
              </div>
              <div
                v-else-if="!cardActionMode"
                class="px-3 py-2 rounded-xl bg-[#f4f3ff]/90 dark:bg-indigo-500/12 border border-[#d6d4ff] dark:border-indigo-500/25 text-[11px] text-[#5b5ce6] dark:text-indigo-300 flex items-center gap-1.5"
              >
                <MousePointerClick class="w-3.5 h-3.5 shrink-0" />
                <span>
                  请先点击上方「选卡」或「筛卡」，再点击下方任意背面卡片翻开揭晓~
                </span>
              </div>

              <!-- 洗牌秒数设置（默认 7 秒） -->
              <div
                class="pt-2.5 border-t border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-2.5 flex-wrap text-xs"
              >
                <div class="flex items-center gap-2">
                  <Timer class="w-3.5 h-3.5 text-[#7c7cf6]" />
                  <span
                    class="font-semibold text-slate-600 dark:text-slate-300"
                  >
                    洗牌时长
                  </span>
                  <input
                    v-model.number="shuffleSeconds"
                    type="number"
                    min="1"
                    max="30"
                    step="1"
                    :disabled="isAnimating"
                    class="bento-input w-20 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-slate-500 dark:text-slate-400">
                    秒（默认 7 秒）
                  </span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button
                    v-for="sec in [3, 5, 7, 10]"
                    :key="sec"
                    type="button"
                    :disabled="isAnimating"
                    @click="shuffleSeconds = sec"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-40"
                    :class="
                      effectiveShuffleSeconds === sec
                        ? 'bg-[#7c7cf6] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] text-slate-600 dark:text-slate-300 hover:border-[#7c7cf6]'
                    "
                  >
                    {{ sec }} 秒
                  </button>
                </div>
              </div>
            </div>

            <!-- 抽卡模式全部抽完：底牌已自动翻回正面，提供复制/导出 -->
            <div
              v-else
              class="mt-5 flex items-center justify-center gap-3 flex-wrap"
            >
              <button
                type="button"
                @click="handleCopyWinners"
                class="btn-bili text-xs px-5 py-2.5"
              >
                <Check v-if="copiedNotice" class="w-4 h-4" />
                <Copy v-else class="w-4 h-4" />
                <span>{{
                  copiedNotice ? "已复制中奖名单喵~" : "一键复制中奖名单"
                }}</span>
              </button>
              <button
                type="button"
                @click="handleExportJson"
                class="btn-sky text-xs px-5 py-2.5"
              >
                <Download class="w-4 h-4" />
                <span>导出完整审计 JSON</span>
              </button>
            </div>
          </template>

          <!-- ========== 控制台分支 B：现有聚光灯模式 ========== -->
          <template v-else>
            <!-- 2. 可选自定义动效节奏（默认 / 每跳 N 下 / 每 T 秒） -->
            <div v-if="!isAllDrawn" class="mt-5 bento-tile p-3.5 space-y-2.5">
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <div class="flex items-center gap-2">
                  <Gauge class="w-4 h-4 text-[#fb7299]" />
                  <span
                    class="text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    抽选 / 筛人节奏
                  </span>
                  <span class="text-[11px] text-slate-400 hidden sm:inline">
                    （{{ pacingSummaryLabel }}）
                  </span>
                </div>

                <div
                  class="inline-flex items-center gap-1 p-1 rounded-xl bg-white/90 dark:bg-[#121a2a] border border-[#dce6f5] dark:border-[#293855]"
                >
                  <button
                    type="button"
                    :disabled="isAnimating"
                    @click="pacingMode = 'default'"
                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-45"
                    :class="
                      pacingMode === 'default'
                        ? 'bg-[#fb7299] text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    "
                  >
                    默认
                  </button>
                  <button
                    type="button"
                    :disabled="isAnimating"
                    @click="pacingMode = 'steps'"
                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-45"
                    :class="
                      pacingMode === 'steps'
                        ? 'bg-[#7c7cf6] text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    "
                  >
                    按次数
                  </button>
                  <button
                    type="button"
                    :disabled="isAnimating"
                    @click="pacingMode = 'seconds'"
                    class="px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer disabled:opacity-45"
                    :class="
                      pacingMode === 'seconds'
                        ? 'bg-[#4f8ff7] text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                    "
                  >
                    按时长
                  </button>
                </div>
              </div>

              <!-- 按次数子选项：每跳 N 下抽/筛 1 人 -->
              <div
                v-if="pacingMode === 'steps'"
                class="pt-2 border-t border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-2.5 flex-wrap text-xs"
              >
                <div class="flex items-center gap-2">
                  <span class="text-slate-500 dark:text-slate-400">每跳</span>
                  <input
                    v-model.number="pacingSteps"
                    type="number"
                    min="1"
                    max="120"
                    step="1"
                    :disabled="isAnimating"
                    class="bento-input w-20 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-slate-500 dark:text-slate-400">
                    下抽 / 筛 1 人
                  </span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button
                    v-for="preset in [6, 12, 20, 36]"
                    :key="preset"
                    type="button"
                    :disabled="isAnimating"
                    @click="pacingSteps = preset"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-40"
                    :class="
                      effectivePacingSteps === preset
                        ? 'bg-[#7c7cf6] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] text-slate-600 dark:text-slate-300 hover:border-[#7c7cf6]'
                    "
                  >
                    {{ preset }} 下
                  </button>
                </div>
              </div>

              <!-- 按时长子选项：每 T 秒抽/筛 1 人 -->
              <div
                v-else-if="pacingMode === 'seconds'"
                class="pt-2 border-t border-[#e3ecf9] dark:border-[#24314a] flex items-center justify-between gap-2.5 flex-wrap text-xs"
              >
                <div class="flex items-center gap-2">
                  <Timer class="w-3.5 h-3.5 text-[#4f8ff7]" />
                  <span class="text-slate-500 dark:text-slate-400">每</span>
                  <input
                    v-model.number="pacingSeconds"
                    type="number"
                    min="0.3"
                    max="15"
                    step="0.5"
                    :disabled="isAnimating"
                    class="bento-input w-20 py-1 text-center text-xs font-bold tabular-nums"
                  />
                  <span class="text-slate-500 dark:text-slate-400">
                    秒抽 / 筛 1 人
                  </span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <button
                    v-for="sec in [1, 2, 3, 5]"
                    :key="sec"
                    type="button"
                    :disabled="isAnimating"
                    @click="pacingSeconds = sec"
                    class="px-2.5 py-1 rounded-xl text-[11px] font-semibold transition-all cursor-pointer disabled:opacity-40"
                    :class="
                      effectivePacingSeconds === sec
                        ? 'bg-[#4f8ff7] text-white shadow-sm'
                        : 'bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] text-slate-600 dark:text-slate-300 hover:border-[#4f8ff7]'
                    "
                  >
                    {{ sec }} 秒
                  </button>
                </div>
              </div>
            </div>

            <!-- 3. 一步步「筛人」控制面板：剩余人数 <= 待抽选人数时自动置灰并以平滑动画隐藏 -->
            <transition name="elim-collapse">
              <div v-if="canEliminate" class="mt-5 bento-tile p-4 space-y-3">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2">
                    <Scissors class="w-4 h-4 text-[#7c7cf6]" />
                    <span
                      class="text-xs font-bold text-slate-700 dark:text-slate-200"
                    >
                      趣味淘汰 · 一步步筛人
                    </span>
                    <span class="text-[11px] text-slate-400">
                      （本轮最多可筛 {{ maxEliminateNow }} 人）
                    </span>
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap">
                    <button
                      v-for="preset in [1, 5, 10]"
                      :key="preset"
                      type="button"
                      :disabled="isAnimating || !canEliminate"
                      @click="setEliminateQuick(preset)"
                      class="px-2.5 py-1 rounded-xl text-[11px] font-medium bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] hover:border-[#7c7cf6] text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40"
                    >
                      筛 {{ preset }} 人
                    </button>
                    <button
                      type="button"
                      :disabled="
                        isAnimating || !canEliminate || maxEliminateNow < 2
                      "
                      @click="setEliminateQuick(Math.ceil(maxEliminateNow / 2))"
                      class="px-2.5 py-1 rounded-xl text-[11px] font-medium bg-white dark:bg-[#151d2e] border border-[#dce6f5] dark:border-[#2a3956] hover:border-[#7c7cf6] text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40"
                    >
                      筛一半
                    </button>
                    <button
                      type="button"
                      :disabled="isAnimating || !canEliminate"
                      @click="setEliminateQuick(maxEliminateNow)"
                      class="px-2.5 py-1 rounded-xl text-[11px] font-medium bg-[#eeecff] dark:bg-indigo-500/18 border border-[#d6d2ff] dark:border-indigo-400/30 text-[#5b5ce6] dark:text-indigo-300 cursor-pointer disabled:opacity-40"
                    >
                      筛至刚好剩 {{ remainingToDraw }} 人
                    </button>
                  </div>
                </div>

                <div class="flex items-center gap-2.5">
                  <input
                    v-model.number="eliminateInput"
                    type="number"
                    min="1"
                    :max="maxEliminateNow"
                    :disabled="isAnimating || !canEliminate"
                    class="bento-input w-28 py-2 text-xs text-center font-bold tabular-nums"
                  />
                  <span class="text-xs text-slate-500 dark:text-slate-400">
                    位候选人
                  </span>
                  <button
                    type="button"
                    :disabled="isAnimating || !canEliminate"
                    @click="handleEliminate"
                    class="btn-sky text-xs py-2 px-5 ml-auto"
                  >
                    <Scissors class="w-3.5 h-3.5" />
                    <span
                      >筛除
                      {{
                        Math.min(
                          maxEliminateNow,
                          Math.max(1, eliminateInput || 1),
                        )
                      }}
                      人</span
                    >
                  </button>
                </div>
              </div>
            </transition>

            <!-- 当剩余人数不大于抽选人数时的友好过渡提示 -->
            <div
              v-if="!canEliminate && !isAllDrawn"
              class="mt-4 px-4 py-2.5 rounded-2xl bg-emerald-50/90 dark:bg-emerald-500/12 border border-emerald-200/80 dark:border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 text-center font-medium"
            >
              剩余 {{ remainingPool.length }} 人已不大于待抽选名额（{{
                remainingToDraw
              }}
              人），筛人按钮已自动收起，可直接揭晓全部中奖者喵~
            </div>

            <!-- 3. 正式抽选动作按钮栏 -->
            <div class="mt-5 flex items-center justify-center gap-3 flex-wrap">
              <template v-if="!isAllDrawn">
                <button
                  type="button"
                  :disabled="isAnimating || remainingPool.length === 0"
                  @click="handleDrawOne"
                  class="btn-bili text-sm px-6 py-3"
                >
                  <Sparkles class="w-4 h-4" />
                  <span>
                    {{
                      remainingToDraw === 1
                        ? "揭晓最后 1 位幸运儿"
                        : "逐个抽选 · 抽 1 位"
                    }}
                  </span>
                </button>

                <button
                  v-if="remainingToDraw > 1"
                  type="button"
                  :disabled="isAnimating || remainingPool.length === 0"
                  @click="handleDrawAll"
                  class="btn-sky text-sm px-6 py-3"
                >
                  <Trophy class="w-4 h-4" />
                  <span>
                    {{
                      pacingMode === "default"
                        ? "一键全部抽出"
                        : "按节奏全部抽出"
                    }}（剩余 {{ remainingToDraw }} 位）
                  </span>
                </button>
              </template>

              <template v-else>
                <button
                  type="button"
                  @click="handleCopyWinners"
                  class="btn-bili text-xs px-5 py-2.5"
                >
                  <Check v-if="copiedNotice" class="w-4 h-4" />
                  <Copy v-else class="w-4 h-4" />
                  <span>{{
                    copiedNotice ? "已复制中奖名单喵~" : "一键复制中奖名单"
                  }}</span>
                </button>
                <button
                  type="button"
                  @click="handleExportJson"
                  class="btn-sky text-xs px-5 py-2.5"
                >
                  <Download class="w-4 h-4" />
                  <span>导出完整审计 JSON</span>
                </button>
              </template>
            </div>
          </template>
        </div>

        <!-- 4. 实时候选人头像墙 / 3D 翻牌抽卡墙 -->
        <div class="bento-card p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <Layers
                v-if="stageMode === 'cards'"
                class="w-4 h-4 text-[#7c7cf6]"
              />
              <Users v-else class="w-4 h-4 text-[#4f8ff7]" />
              <h3 class="text-sm font-bold text-slate-800 dark:text-slate-100">
                <template v-if="stageMode === 'cards'">
                  抽卡盲盒牌阵（剩余 {{ remainingPool.length }} 张{{
                    isAllDrawn ? " · 已亮底牌" : ""
                  }}）
                </template>
                <template v-else>
                  候选人头像阵（剩余 {{ remainingPool.length }} 人）
                </template>
              </h3>
            </div>

            <!-- 现有模式展开/收起按钮（部分展开最多 300 人；> 3000 人禁止完整展开） -->
            <div
              v-if="stageMode === 'default' && remainingPool.length > 72"
              class="flex items-center gap-2 flex-wrap text-xs"
            >
              <!-- 72 < 人数 <= 300：直接展开全部 / 收起前 72 -->
              <template v-if="remainingPool.length <= PARTIAL_EXPAND_MAX_POOL">
                <button
                  type="button"
                  @click="
                    avatarDisplayMode =
                      avatarDisplayMode === 'all' ? 'compact' : 'all'
                  "
                  class="text-[#4f8ff7] hover:underline cursor-pointer"
                >
                  {{
                    avatarDisplayMode === "all"
                      ? "收起为前 72 人（更流畅）"
                      : `展开全部 ${remainingPool.length} 人`
                  }}
                </button>
              </template>

              <!-- 300 < 人数 <= 3000：支持部分展开（前 300 人）或完整展开 -->
              <template v-else-if="canExpandAllAvatars">
                <button
                  v-if="avatarDisplayMode !== 'compact'"
                  type="button"
                  @click="avatarDisplayMode = 'compact'"
                  class="text-slate-500 dark:text-slate-400 hover:text-[#4f8ff7] hover:underline cursor-pointer"
                >
                  收起为前 72 人
                </button>
                <button
                  v-if="avatarDisplayMode !== 'partial'"
                  type="button"
                  @click="avatarDisplayMode = 'partial'"
                  class="text-[#4f8ff7] hover:underline cursor-pointer"
                >
                  部分展开（前 {{ PARTIAL_EXPAND_MAX_POOL }} 人）
                </button>
                <button
                  v-if="avatarDisplayMode !== 'all'"
                  type="button"
                  @click="avatarDisplayMode = 'all'"
                  class="text-[#7c7cf6] hover:underline cursor-pointer"
                >
                  展开全部 {{ remainingPool.length }} 人
                </button>
              </template>

              <!-- 人数 > 3000：禁止完整展开，仅支持部分展开至前 300 人 -->
              <template v-else>
                <button
                  type="button"
                  @click="
                    avatarDisplayMode =
                      avatarDisplayMode === 'partial' ? 'compact' : 'partial'
                  "
                  class="text-[#4f8ff7] hover:underline cursor-pointer"
                >
                  {{
                    avatarDisplayMode === "partial"
                      ? "收起为前 72 人"
                      : `部分展开（最多 ${PARTIAL_EXPAND_MAX_POOL} 人）`
                  }}
                </button>
                <span
                  class="text-[11px] text-slate-400 dark:text-slate-500"
                  :title="`剩余人数大于 ${EXPAND_ALL_MAX_POOL} 人，不允许完整展开列表`"
                >
                  （超 {{ EXPAND_ALL_MAX_POOL }} 人不可全展开）
                </span>
              </template>
            </div>

            <!-- 抽卡模式右上角快捷状态提示 -->
            <span
              v-else-if="stageMode === 'cards' && !isShuffling && !isAllDrawn"
              class="text-[11px] font-semibold"
              :class="
                cardActionMode === 'draw'
                  ? 'text-[#fb7299]'
                  : cardActionMode === 'elim'
                    ? 'text-orange-500'
                    : 'text-slate-400'
              "
            >
              {{
                cardActionMode === "draw"
                  ? "点击卡背 → 抽中 1 人"
                  : cardActionMode === "elim"
                    ? "点击卡背 → 筛除 1 人"
                    : "请先在上方选择「选卡」或「筛卡」"
              }}
            </span>
          </div>

          <div
            v-if="remainingPool.length === 0"
            class="py-8 text-center text-xs text-slate-400"
          >
            候选池已全部揭晓完毕喵~
          </div>

          <div
            v-else
            class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5"
          >
            <div
              v-for="(user, idx) in visibleCandidates"
              :key="user.uid"
              :ref="(el) => setCardEl(user.uid, el)"
              class="card-scene"
              :class="[
                stageMode === 'cards' &&
                isCardFaceDown(user.uid) &&
                !isShuffling &&
                !isAnimating &&
                cardActionMode
                  ? 'card-scene-pickable'
                  : '',
                isWaveShuffling
                  ? idx % 2 === 0
                    ? 'card-wave-even'
                    : 'card-wave-odd'
                  : '',
                leavingUids.has(user.uid) ? 'animate-elim-out' : '',
              ]"
            >
              <div
                class="card-flipper"
                :class="{
                  'is-facedown': isCardFaceDown(user.uid),
                }"
                :style="{ transitionDelay: getCardFlipDelay(idx) }"
                @click="
                  stageMode === 'cards' && isCardFaceDown(user.uid)
                    ? handlePickCard(user)
                    : undefined
                "
              >
                <!-- 卡面（正面）：候选人头像、昵称、等级与抽中/筛中虚线空心长方形框 -->
                <div
                  class="card-face-front rounded-2xl p-2 flex flex-col items-center text-center border transition-all duration-200 relative min-h-[96px] justify-center"
                  :class="[
                    leavingUids.has(user.uid)
                      ? 'bg-orange-50 dark:bg-orange-500/20 border-orange-400'
                      : lockedUids.has(user.uid) && lockedKind === 'draw'
                        ? 'scale-105 locked-card-draw z-10'
                        : lockedUids.has(user.uid) && lockedKind === 'elim'
                          ? 'scale-105 locked-card-elim z-10'
                          : spotlightUids.has(user.uid)
                            ? 'scale-105 bg-[#fdebf1] dark:bg-[#fb7299]/22 border-[#fb7299] shadow-md spotlight-active'
                            : 'bg-[#f6f9fe] dark:bg-[#1a2439]/80 border-[#e3ecf9] dark:border-[#293855]/80',
                  ]"
                >
                  <span
                    v-if="lockedUids.has(user.uid) && lockedKind !== 'none'"
                    class="absolute -top-2 right-1.5 px-1.5 py-[1px] leading-tight rounded-full text-[9px] font-extrabold text-white shadow-sm"
                    :class="
                      lockedKind === 'draw' ? 'bg-[#fb7299]' : 'bg-orange-500'
                    "
                  >
                    {{ lockedKind === "draw" ? "抽中" : "筛中" }}
                  </span>
                  <span
                    v-else-if="user.isUpOwnerSelf"
                    class="absolute top-1.5 right-1.5 px-1 rounded text-[8px] font-extrabold bg-[#fb7299]/15 text-[#fb7299]"
                  >
                    UP
                  </span>
                  <UserAvatar
                    :src="user.avatar"
                    :name="user.uname"
                    :uid="user.uid"
                    size-class="w-10 h-10 text-xs"
                  />
                  <span
                    class="mt-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate w-full"
                    :title="`${user.uname} (UID: ${user.uid})`"
                  >
                    {{ user.uname }}
                  </span>
                  <span
                    v-if="user.level !== null"
                    class="text-[9px] font-mono text-slate-400"
                  >
                    LV.{{ user.level }}
                  </span>
                </div>

                <!-- 卡背（背面）：精致星芒猫猫卡背 + 动态位置序号 #01/#02... -->
                <div
                  v-if="stageMode === 'cards'"
                  class="card-face-back flex flex-col items-center justify-center p-2 select-none transition-all duration-200"
                  :class="[
                    isShuffling ? 'card-shimmer-sweep cursor-wait' : '',
                    !isShuffling && !isAnimating && cardActionMode === 'draw'
                      ? 'cursor-pointer hover:border-[#fb7299] hover:shadow-[0_0_0_3px_rgba(251,114,153,0.25)]'
                      : !isShuffling &&
                          !isAnimating &&
                          cardActionMode === 'elim'
                        ? 'cursor-pointer hover:border-orange-400 hover:shadow-[0_0_0_3px_rgba(249,115,22,0.25)]'
                        : !isShuffling && !isAnimating
                          ? 'cursor-pointer opacity-90 hover:opacity-100'
                          : '',
                  ]"
                  :title="
                    isShuffling
                      ? '正在洗牌中...'
                      : cardActionMode === 'draw'
                        ? `点击翻开 ${getCardNumberLabel(idx)} 号卡（抽中）`
                        : cardActionMode === 'elim'
                          ? `点击翻开 ${getCardNumberLabel(idx)} 号卡（筛除）`
                          : '请先在上方选择「选卡」或「筛卡」'
                  "
                >
                  <div class="card-back-inner-frame" />
                  <Sparkles
                    class="w-4 h-4 mb-1 transition-colors"
                    :class="
                      cardActionMode === 'draw'
                        ? 'text-[#fb7299]'
                        : cardActionMode === 'elim'
                          ? 'text-orange-500'
                          : 'text-[#7c7cf6]/80'
                    "
                  />
                  <span
                    class="text-sm font-extrabold font-mono tracking-tight text-slate-700 dark:text-slate-100 tabular-nums"
                  >
                    {{ getCardNumberLabel(idx) }}
                  </span>
                  <span
                    class="text-[9px] mt-0.5 font-semibold tracking-wider uppercase opacity-70"
                    :class="
                      cardActionMode === 'draw'
                        ? 'text-[#fb7299]'
                        : cardActionMode === 'elim'
                          ? 'text-orange-500'
                          : 'text-slate-400 dark:text-slate-400'
                    "
                  >
                    {{
                      isShuffling
                        ? "洗牌中"
                        : cardActionMode === "draw"
                          ? "点我抽中"
                          : cardActionMode === "elim"
                            ? "点我筛除"
                            : "待选模式"
                    }}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- 5. 已筛除池（聚光灯 / 抽卡双模式均显示：紧凑小块展示头像 + 昵称，始终正面不随上方翻面） -->
        <div class="bento-card p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-2 flex-wrap">
            <div class="flex items-center gap-2">
              <Scissors class="w-4 h-4 text-orange-500" />
              <h3 class="text-sm font-bold text-slate-800 dark:text-slate-100">
                已筛除池（{{ eliminatedUsersList.length }} 人）
              </h3>
            </div>
          </div>

          <div
            v-if="eliminatedUsersList.length === 0"
            class="bento-tile py-6 px-4 text-center text-xs text-slate-400"
          >
            {{
              stageMode === "cards"
                ? "暂无已筛除用户，在「筛卡」模式下翻开的卡片会以正面小块收纳于此喵~"
                : "暂无已筛除用户，本场筛除的候选人会以小块收纳于此喵~"
            }}
          </div>

          <div
            v-else
            class="flex flex-wrap gap-2 max-h-72 overflow-y-auto pr-1"
          >
            <div
              v-for="user in eliminatedUsersList"
              :key="user.uid"
              class="animate-winner-reveal inline-flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-xl bg-[#f8fafd] dark:bg-[#1a2234]/85 border border-orange-200/80 dark:border-orange-500/25 max-w-[180px]"
              :title="`${user.uname} (UID: ${user.uid})`"
            >
              <UserAvatar
                :src="user.avatar"
                :name="user.uname"
                :uid="user.uid"
                size-class="w-6 h-6 text-[10px]"
              />
              <span
                class="text-[11px] font-medium text-slate-600 dark:text-slate-300 truncate"
              >
                {{ user.uname }}
              </span>
              <span
                v-if="user.isUpOwnerSelf"
                class="px-1 py-[1px] leading-tight rounded text-[8px] font-extrabold bg-[#fb7299]/15 text-[#fb7299] shrink-0"
              >
                UP
              </span>
            </div>
          </div>
        </div>
      </div>

      <!-- 右侧 4 栏：中奖荣耀台 + 淘汰历史 -->
      <div class="lg:col-span-4 space-y-5">
        <div class="bento-card p-5 space-y-3.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              <Trophy class="w-4 h-4 text-[#fb7299]" />
              <h3 class="text-sm font-bold text-slate-800 dark:text-slate-100">
                中奖荣耀台（{{ winners.length }} / {{ targetWinnerCount }}）
              </h3>
            </div>
            <button
              v-if="winners.length > 0"
              type="button"
              @click="handleCopyWinners"
              class="text-[11px] text-[#fb7299] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Check v-if="copiedNotice" class="w-3 h-3" />
              <Copy v-else class="w-3 h-3" />
              <span>{{ copiedNotice ? "已复制" : "复制" }}</span>
            </button>
          </div>

          <div
            v-if="winners.length === 0"
            class="bento-tile py-10 px-4 text-center text-xs text-slate-400 space-y-1.5"
          >
            <Crown class="w-7 h-7 mx-auto opacity-35" />
            <p>虚位以待，点击左侧按钮揭晓幸运儿~</p>
          </div>

          <div v-else class="space-y-2.5 max-h-[520px] overflow-y-auto pr-1">
            <div
              v-for="w in winners"
              :key="w.user.uid"
              class="animate-winner-reveal rounded-2xl p-3 bg-gradient-to-r from-[#fff4f8] to-[#f3f7ff] dark:from-[#261a30] dark:to-[#18233a] border border-[#f8cbd9] dark:border-[#fb7299]/35 flex items-center gap-3"
            >
              <div
                class="w-6 h-6 rounded-full bg-gradient-to-br from-[#fb7299] to-[#7c7cf6] text-white text-[11px] font-extrabold flex items-center justify-center shrink-0"
              >
                {{ w.rank }}
              </div>
              <UserAvatar
                :src="w.user.avatar"
                :name="w.user.uname"
                :uid="w.user.uid"
                size-class="w-10 h-10 text-xs"
              />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-1.5">
                  <span
                    class="text-xs font-bold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {{ w.user.uname }}
                  </span>
                  <span
                    v-if="w.user.isUpOwnerSelf"
                    class="px-1.5 py-[1px] leading-tight rounded text-[9px] font-extrabold bg-[#fb7299]/15 text-[#fb7299] shrink-0"
                  >
                    UP
                  </span>
                  <a
                    v-if="!isPlaceholderId(w.user.uid)"
                    :href="`https://space.bilibili.com/${w.user.uid}`"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="text-slate-400 hover:text-[#fb7299] shrink-0"
                    title="打开 B 站主页"
                  >
                    <ExternalLink class="w-3 h-3" />
                  </a>
                </div>
                <div class="text-[10px] font-mono text-slate-400">
                  UID {{ w.user.uid }}
                  <span
                    v-if="w.user.level !== null"
                    class="ml-1 text-[#4f8ff7]"
                  >
                    · LV.{{ w.user.level }}
                  </span>
                  <span
                    v-if="w.user.guardLevel > 0"
                    class="ml-1 text-amber-500 font-sans font-semibold"
                  >
                    · 大航海
                  </span>
                </div>
                <p
                  v-if="w.user.commentText"
                  class="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5"
                >
                  「{{ w.user.commentText }}」
                </p>
              </div>
            </div>
          </div>
        </div>

        <!-- 本场筛人记录折叠卡片 -->
        <div
          v-if="eliminationRounds.length > 0"
          class="bento-card p-5 space-y-3"
        >
          <button
            type="button"
            @click="showHistory = !showHistory"
            class="w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <span class="inline-flex items-center gap-2">
              <History class="w-4 h-4 text-[#7c7cf6]" />
              <span
                >筛人记录（共 {{ eliminationRounds.length }} 轮 /
                {{ totalEliminatedCount }} 人）</span
              >
            </span>
            <span class="text-[#4f8ff7] font-medium">
              {{ showHistory ? "收起" : "展开" }}
            </span>
          </button>

          <div
            v-if="showHistory"
            class="space-y-2 max-h-64 overflow-y-auto pr-1 text-[11px]"
          >
            <div
              v-for="r in eliminationRounds"
              :key="r.round"
              class="bento-tile p-2.5 space-y-1"
            >
              <div
                class="flex justify-between font-semibold text-slate-600 dark:text-slate-300"
              >
                <span
                  >第 {{ r.round }} 轮 · 筛除 {{ r.removed.length }} 人</span
                >
                <span class="text-slate-400">剩余 {{ r.remainingAfter }}</span>
              </div>
              <p class="text-slate-500 dark:text-slate-400 leading-relaxed">
                {{ r.removed.map((u) => u.uname).join("、") }}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

/**
 * ============================================================================
 * 纯前端安全签名调度器（ECDSA P-256 + 1 秒混淆时间戳 · 6 表 24 小时缓存联动）
 * ============================================================================
 */
import type {
  BiliAuthStatus,
  BiliUserItem,
  BridgeFailureDecision,
  BridgeFailureHandler,
  BridgeFailureInfo,
  BridgeLogHandler,
  CandidateProfile,
  CollectProgressEvent,
  CollectResponsePayload,
  FetchDimension,
  FilterConfig,
  LocalAuthConfig,
  MeowBiliBridge,
  UserRecentDynamicItem,
} from "../types/lottery";
import { BRIDGE_AUTH_SCHEME, signBridgeCall } from "./bridge-signer";
import {
  getCachedUserCard,
  getCachedUserDynamics,
  getCachedUserMedalsMap,
  getCachedUserRelationsMap,
  mergeCachedUserCardsBatch,
  mergeCachedUserMedalsBatch,
  saveCachedUserDynamics,
  saveCachedUserMedal,
  saveCachedUserRelation,
} from "./cache";
import { getFilterExemptionReason, isPureLotteryAccount } from "./opus";

export function getBiliBridge(): MeowBiliBridge | null {
  if (typeof window === "undefined") return null;
  return window.__MEOW_BILI_BRIDGE__ ?? null;
}

/** 由构建脚本自动从 public/meow-bili-bridge.user.js 的 @version 读取，绝不手写硬编码 */
export const LATEST_BRIDGE_VERSION: string =
  typeof __BRIDGE_LATEST_VERSION__ === "string"
    ? __BRIDGE_LATEST_VERSION__
    : "";

/** 前端正常运行所依赖的桥接能力清单（基于协议 + 能力协商，而非写死版本号） */
const REQUIRED_BRIDGE_CAPABILITIES: readonly string[] = [
  "checkAuthStatus",
  "collectDynamic",
  "collectVideo",
  "collectGlobal",
  "fetchUserCard",
  "fetchUserMedalWall",
  "fetchUserRecentDynamics",
  "checkCandidateFollowsUp",
];

/** 格式化最新版本号文案（如 "v1.2"，若未注入则回退 "最新版"） */
export function getLatestBridgeLabel(): string {
  return LATEST_BRIDGE_VERSION ? `v${LATEST_BRIDGE_VERSION}` : "最新版";
}

/** 轻量级数字版本号比较：a < b 返回 -1，相等返回 0，a > b 返回 1 */
export function compareVersions(a: string, b: string): number {
  const pa = String(a || "")
    .replace(/^v/i, "")
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const pb = String(b || "")
    .replace(/^v/i, "")
    .split(".")
    .map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va !== vb) return va > vb ? 1 : -1;
  }
  return 0;
}

/** 检测已安装桥接是否满足签名协议与全部必需能力（不再硬编码最低版本号） */
export function isBridgeV3Ready(bridge: MeowBiliBridge | null): boolean {
  if (
    !bridge ||
    !bridge.supportsSignedInvoke ||
    typeof bridge.invoke !== "function" ||
    bridge.authScheme !== BRIDGE_AUTH_SCHEME
  ) {
    return false;
  }
  if (Array.isArray(bridge.capabilities)) {
    return REQUIRED_BRIDGE_CAPABILITIES.every((cap) =>
      bridge.capabilities!.includes(cap),
    );
  }
  return true;
}

/** 判断是否存在可供用户选择更新的更高版本脚本（非阻断提示） */
export function isBridgeUpdateAvailable(
  bridge: MeowBiliBridge | null,
): boolean {
  if (!bridge || !LATEST_BRIDGE_VERSION || !bridge.version) return false;
  return compareVersions(bridge.version, LATEST_BRIDGE_VERSION) < 0;
}

export function ensureSignedBridgeReady(): MeowBiliBridge {
  const bridge = getBiliBridge();
  if (!bridge) {
    throw new Error(
      "尚未检测到配套安全桥接脚本，请先点击顶部「安装安全桥接」安装并刷新页面喵~",
    );
  }
  if (!isBridgeV3Ready(bridge)) {
    throw new Error(
      `当前油猴桥接脚本（v${bridge.version}）缺少最新签名或缓存能力，请点击顶部「升级安全桥接 ${getLatestBridgeLabel()}」并刷新页面~`,
    );
  }
  return bridge;
}

/** 统一经由 ECDSA P-256 + 1 秒混淆时间戳签名调用插件 */
async function invokeSignedBridge<T>(
  method: string,
  payload: Record<string, unknown>,
  callbacks?: {
    onProgress?: (ev: CollectProgressEvent) => void;
    isAborted?: () => boolean;
    onRequestFailure?: BridgeFailureHandler;
    onLog?: BridgeLogHandler;
  },
): Promise<T> {
  const bridge = ensureSignedBridgeReady();
  const envelope = await signBridgeCall(method, payload);
  return await bridge.invoke!<T>(envelope, callbacks);
}

function createFrontendAbortError(msg = "已取消本次拉取操作"): Error {
  const err = new Error(msg);
  err.name = "AbortError";
  return err;
}

async function sleepInterruptible(
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
  const end = Date.now() + Math.max(0, ms);
  while (Date.now() < end) {
    if (signal?.aborted) throw createFrontendAbortError();
    await sleep(Math.min(180, Math.max(20, end - Date.now())));
  }
  if (signal?.aborted) throw createFrontendAbortError();
}

async function sleepCountdownProgress(
  ms: number,
  params: {
    stage: CollectProgressEvent["stage"];
    signal?: AbortSignal;
    onProgress?: (ev: CollectProgressEvent) => void;
    buildMessage: (remainSec: number) => string;
  },
): Promise<void> {
  const end = Date.now() + Math.max(0, ms);
  let lastSec = -1;
  while (true) {
    if (params.signal?.aborted) throw createFrontendAbortError();
    const remain = end - Date.now();
    if (remain <= 0) break;
    const sec = Math.ceil(remain / 1000);
    if (sec !== lastSec) {
      lastSec = sec;
      params.onProgress?.({
        stage: params.stage,
        message: params.buildMessage(sec),
        current: 0,
      });
    }
    await sleep(Math.min(180, remain));
  }
  if (params.signal?.aborted) throw createFrontendAbortError();
}

function askFailureHandler(
  handler: BridgeFailureHandler,
  info: BridgeFailureInfo,
): Promise<BridgeFailureDecision> {
  return new Promise((resolve) => {
    let settled = false;
    handler(info, (decision) => {
      if (settled) return;
      settled = true;
      resolve(decision);
    });
  });
}

/**
 * 面向前端外层调用的统一兜底重试封装：
 * - v1.9+ 油猴脚本内部已自带自动重试 + 412 冷却 + onRequestFailure 决策；
 * - 若遇到未升级旧版脚本或签名通道偶发异常，外层依然兜底自动重试并交由 onRequestFailure 弹窗由用户决定（绝不静默忽略）。
 */
async function callBridgeTaskWithGuard<T>(params: {
  method: string;
  payload: Record<string, unknown>;
  stage: CollectProgressEvent["stage"];
  apiLabel: string;
  allowSkip?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<{
  data?: T;
  skipped: boolean;
  skipReason?: string;
  hit412: boolean;
}> {
  let hit412 = false;
  let outerRetry = 0;
  const wrappedFailure: BridgeFailureHandler | undefined =
    params.onRequestFailure
      ? (info, done) => {
          if (info.is412) hit412 = true;
          params.onRequestFailure!(info, done);
        }
      : undefined;

  while (true) {
    if (params.signal?.aborted) throw createFrontendAbortError();
    try {
      const res = await invokeSignedBridge<
        T & { skipped?: boolean; skipReason?: string }
      >(params.method, params.payload, {
        onProgress: params.onProgress,
        isAborted: () => Boolean(params.signal?.aborted),
        onRequestFailure: wrappedFailure,
        onLog: params.onLog,
      });
      if (res && typeof res === "object" && res.skipped === true) {
        return {
          skipped: true,
          skipReason: res.skipReason || `${params.apiLabel}已由用户跳过`,
          hit412,
        };
      }
      return { data: res, skipped: false, hit412 };
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") throw err;
      const msg =
        err instanceof Error ? err.message : String(err || "请求失败");
      const is412 = /\b412\b|-412/.test(msg);
      const isRateLimited = is412 || /\b429\b|-352|-509/.test(msg);
      if (is412) hit412 = true;

      if (outerRetry < 2) {
        outerRetry += 1;
        const waitMs = is412
          ? outerRetry === 1
            ? 15000
            : 35000
          : isRateLimited
            ? outerRetry === 1
              ? 3000
              : 8000
            : outerRetry === 1
              ? 1500
              : 3500;
        await sleepCountdownProgress(waitMs, {
          stage: params.stage,
          signal: params.signal,
          onProgress: params.onProgress,
          buildMessage: (sec) =>
            is412
              ? `触发 B 站 412 频控（${params.apiLabel}），等待 ${sec}s 后第 ${outerRetry}/2 次重试...`
              : `${params.apiLabel}失败，等待 ${sec}s 后第 ${outerRetry}/2 次重试...`,
        });
        continue;
      }

      if (params.onRequestFailure) {
        const decision = await askFailureHandler(params.onRequestFailure, {
          stage: params.stage,
          apiLabel: params.apiLabel,
          message: msg,
          isRateLimited,
          is412,
          autoRetryCount: outerRetry,
          allowSkip: params.allowSkip !== false,
        });
        if (decision === "retry") {
          outerRetry = 0;
          continue;
        }
        if (decision === "wait_retry") {
          outerRetry = 0;
          await sleepCountdownProgress(30000, {
            stage: params.stage,
            signal: params.signal,
            onProgress: params.onProgress,
            buildMessage: (sec) =>
              `正在冷却等待 ${sec}s 后重试「${params.apiLabel}」...`,
          });
          continue;
        }
        if (decision === "skip_continue" && params.allowSkip !== false) {
          return { skipped: true, skipReason: msg, hit412 };
        }
        throw createFrontendAbortError("用户已中止本次拉取操作");
      }

      throw err;
    }
  }
}

/** 检测浏览器登录态或手动填写的 Cookie 是否有效 */
export async function checkLocalBiliAuth(
  auth: LocalAuthConfig,
): Promise<BiliAuthStatus> {
  return await invokeSignedBridge<BiliAuthStatus>("checkAuthStatus", { auth });
}

/** 检测已安装桥接是否支持 UP 主本人 20 人/批关注快速通道 (v1.8+) */
export function supportsFastFollowerBatch(
  bridge: MeowBiliBridge | null,
): boolean {
  return Boolean(
    isBridgeV3Ready(bridge) &&
    Array.isArray(bridge?.capabilities) &&
    bridge!.capabilities!.includes("verifyFollowersBatch"),
  );
}

/** 检测已安装桥接是否支持 50 人/批用户等级极速通道 (v1.11+) */
export function supportsBatchUserLevels(
  bridge: MeowBiliBridge | null,
): boolean {
  return Boolean(
    isBridgeV3Ready(bridge) &&
    Array.isArray(bridge?.capabilities) &&
    bridge!.capabilities!.includes("fetchUserLevelsBatch"),
  );
}

/** 模式 1：动态抽选采集 */
export async function collectDynamicViaBridge(params: {
  opusId: string;
  dimensions: FetchDimension[];
  auth: LocalAuthConfig;
  knownCandidateUids?: string[];
  cachedMedalUids?: string[];
  cachedRelationUids?: string[];
  fastFollowerCheck?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<CollectResponsePayload> {
  return await invokeSignedBridge<CollectResponsePayload>(
    "collectDynamic",
    {
      opusId: params.opusId,
      dimensions: params.dimensions,
      auth: params.auth,
      knownCandidateUids: params.knownCandidateUids ?? [],
      cachedMedalUids: params.cachedMedalUids ?? [],
      cachedRelationUids: params.cachedRelationUids ?? [],
      fastFollowerCheck: Boolean(params.fastFollowerCheck),
    },
    {
      onProgress: params.onProgress,
      isAborted: () => Boolean(params.signal?.aborted),
      onRequestFailure: params.onRequestFailure,
      onLog: params.onLog,
    },
  );
}

/** 模式 2：视频抽选采集 */
export async function collectVideoViaBridge(params: {
  bvid?: string;
  aid?: string;
  linkedOpusId?: string;
  dimensions: FetchDimension[];
  auth: LocalAuthConfig;
  knownCandidateUids?: string[];
  cachedMedalUids?: string[];
  cachedRelationUids?: string[];
  fastFollowerCheck?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<CollectResponsePayload> {
  return await invokeSignedBridge<CollectResponsePayload>(
    "collectVideo",
    {
      bvid: params.bvid ?? "",
      aid: params.aid ?? "",
      linkedOpusId: params.linkedOpusId ?? "",
      dimensions: params.dimensions,
      auth: params.auth,
      knownCandidateUids: params.knownCandidateUids ?? [],
      cachedMedalUids: params.cachedMedalUids ?? [],
      cachedRelationUids: params.cachedRelationUids ?? [],
      fastFollowerCheck: Boolean(params.fastFollowerCheck),
    },
    {
      onProgress: params.onProgress,
      isAborted: () => Boolean(params.signal?.aborted),
      onRequestFailure: params.onRequestFailure,
      onLog: params.onLog,
    },
  );
}

/** 模式 3：全局抽选（自动以当前登录账号作为目标） */
export async function collectGlobalViaBridge(params: {
  dimensions: FetchDimension[];
  auth: LocalAuthConfig;
  knownCandidateUids?: string[];
  cachedMedalUids?: string[];
  cachedRelationUids?: string[];
  fastFollowerCheck?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<CollectResponsePayload> {
  return await invokeSignedBridge<CollectResponsePayload>(
    "collectGlobal",
    {
      dimensions: params.dimensions,
      auth: params.auth,
      knownCandidateUids: params.knownCandidateUids ?? [],
      cachedMedalUids: params.cachedMedalUids ?? [],
      cachedRelationUids: params.cachedRelationUids ?? [],
      fastFollowerCheck: Boolean(params.fastFollowerCheck),
    },
    {
      onProgress: params.onProgress,
      isAborted: () => Boolean(params.signal?.aborted),
      onRequestFailure: params.onRequestFailure,
      onLog: params.onLog,
    },
  );
}

/**
 * UP 主本人快速通道增量补验：
 * 当本次复用了旧缓存但新增了互动/身份候选人时，仅对尚未缓存关注结论的新增 UID
 * 按 20 人/批调用 verifyFollowersBatch，并写入本地 24 小时 userRelations 缓存。
 */
export async function syncOwnerFollowersFastIntoPayload(params: {
  payload: CollectResponsePayload;
  candidateUids: string[];
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<{ usedRelationCache: boolean; fetchedCount: number }> {
  const {
    payload,
    candidateUids,
    auth,
    ignoreCache = false,
    onProgress,
    signal,
    onRequestFailure,
    onLog,
  } = params;
  const upMid = String(payload.detail.upMid || "").trim();
  if (!upMid || !payload.detail.isCookieOwnerUp || candidateUids.length === 0) {
    return { usedRelationCache: false, fetchedCount: 0 };
  }

  const existingFollowers = payload.dimensions.followers?.users ?? [];
  const followerMap = new Map<string, BiliUserItem>(
    existingFollowers.map((u) => [u.uid, u]),
  );

  const uniqueCandidates = Array.from(
    new Set(
      candidateUids.filter((uid) => uid && uid !== upMid && /^\d+$/.test(uid)),
    ),
  );
  const cachedMap = ignoreCache
    ? new Map()
    : await getCachedUserRelationsMap(upMid, uniqueCandidates);

  let usedRelationCache = false;
  const uncachedUids: string[] = [];

  for (const uid of uniqueCandidates) {
    const hit = cachedMap.get(uid);
    if (hit) {
      usedRelationCache = true;
      if (hit.followed) {
        const prev = followerMap.get(uid);
        if (!prev) {
          followerMap.set(uid, {
            uid,
            uname: `UID_${uid}`,
            avatar: "",
            ...(hit.followTime ? { actionTime: hit.followTime } : {}),
          });
        } else if (!prev.actionTime && hit.followTime) {
          followerMap.set(uid, { ...prev, actionTime: hit.followTime });
        }
      }
      continue;
    }
    // 已在 followers 名单中且带有关注时间戳则无需重复查
    const inFollowers = followerMap.get(uid);
    if (inFollowers && inFollowers.actionTime) {
      continue;
    }
    uncachedUids.push(uid);
  }

  let fetchedCount = 0;
  const bridge = getBiliBridge();
  if (
    uncachedUids.length > 0 &&
    auth.mode !== "guest" &&
    supportsFastFollowerBatch(bridge)
  ) {
    const res = await invokeSignedBridge<{
      checkedRelations: Array<{
        uid: string;
        followed: boolean;
        followTime?: number;
      }>;
      truncated?: boolean;
      warning?: string;
    }>(
      "verifyFollowersBatch",
      {
        targetUpMid: upMid,
        candidateUids: uncachedUids,
        cachedRelationUids: [],
        auth,
      },
      {
        onProgress,
        isAborted: () => Boolean(signal?.aborted),
        onRequestFailure,
        onLog,
      },
    );
    const now = Date.now();
    const records = Array.isArray(res?.checkedRelations)
      ? res.checkedRelations
      : [];
    fetchedCount = records.length;
    for (const rel of records) {
      await saveCachedUserRelation({
        key: `${upMid}:${rel.uid}`,
        upMid,
        uid: rel.uid,
        followed: rel.followed,
        ...(rel.followTime ? { followTime: rel.followTime } : {}),
        fetchedAt: now,
      });
      if (rel.followed) {
        const prev = followerMap.get(rel.uid);
        followerMap.set(rel.uid, {
          uid: rel.uid,
          uname: prev?.uname || `UID_${rel.uid}`,
          avatar: prev?.avatar || "",
          ...(rel.followTime
            ? { actionTime: rel.followTime }
            : prev?.actionTime
              ? { actionTime: prev.actionTime }
              : {}),
        });
      }
    }
  }

  if (payload.dimensions.followers) {
    payload.dimensions.followers = {
      ...payload.dimensions.followers,
      users: Array.from(followerMap.values()),
    };
  } else if (followerMap.size > 0) {
    payload.dimensions.followers = {
      users: Array.from(followerMap.values()),
      fetchedAt: Date.now(),
      truncated: false,
    };
  }

  return { usedRelationCache, fetchedCount };
}

/** 非本人 UP 场景下补充核验候选人公开关注列表（带 24 小时正负结果缓存、自动重试与失败弹窗决策） */
export async function checkCandidateFollowsViaBridge(
  uid: string,
  targetUpMid: string,
  auth: LocalAuthConfig,
  ignoreCache = false,
  callbacks?: {
    onProgress?: (ev: CollectProgressEvent) => void;
    signal?: AbortSignal;
    onRequestFailure?: BridgeFailureHandler;
    onLog?: BridgeLogHandler;
  },
): Promise<{
  status: "followed" | "not_followed" | "private" | "unknown";
  followTime?: number;
  fromCache: boolean;
  skipped?: boolean;
}> {
  if (!ignoreCache) {
    const map = await getCachedUserRelationsMap(targetUpMid, [uid]);
    const hit = map.get(uid);
    if (hit) {
      return {
        status: hit.followed ? "followed" : "not_followed",
        followTime: hit.followTime,
        fromCache: true,
      };
    }
  }
  const guarded = await callBridgeTaskWithGuard<{
    status: "followed" | "not_followed" | "private" | "unknown";
    followTime?: number;
    following?: number;
  }>({
    method: "checkCandidateFollowsUp",
    payload: { uid, targetUpMid, auth },
    stage: "local-enrich",
    apiLabel: `核验候选人公开关注列表（UID ${uid}）`,
    allowSkip: true,
    onProgress: callbacks?.onProgress,
    signal: callbacks?.signal,
    onRequestFailure: callbacks?.onRequestFailure,
    onLog: callbacks?.onLog,
  });
  if (guarded.skipped || !guarded.data) {
    return { status: "unknown", fromCache: false, skipped: true };
  }
  const res = guarded.data;
  if (typeof res.following === "number" && Number.isFinite(res.following)) {
    await mergeCachedUserCardsBatch([{ uid, following: res.following }]);
  }
  if (res.status === "followed" || res.status === "not_followed") {
    await saveCachedUserRelation({
      key: `${targetUpMid}:${uid}`,
      upMid: targetUpMid,
      uid,
      followed: res.status === "followed",
      ...(res.followTime ? { followTime: res.followTime } : {}),
      fetchedAt: Date.now(),
    });
  }
  return { ...res, fromCache: false };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 利用 userMedals 正负缓存回填 payload.dimensions.fansClub，
 * 仅对从未查过灯牌的新增候选人按需增量补查 MedalWall，避免修改粉丝团等级/点亮开关后重复发请求！
 */
export async function syncMedalCacheIntoPayload(params: {
  payload: CollectResponsePayload;
  candidateUids: string[];
  needMedalCheck: boolean;
  requireLighted?: boolean;
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<{ usedMedalCache: boolean; skippedCount: number }> {
  const {
    payload,
    candidateUids,
    needMedalCheck,
    requireLighted = false,
    auth,
    ignoreCache = false,
    onProgress,
    signal,
    onRequestFailure,
    onLog,
  } = params;

  const upMid = payload.detail.upMid;
  if (!upMid || !needMedalCheck || candidateUids.length === 0) {
    return { usedMedalCache: false, skippedCount: 0 };
  }

  const existingClubUsers = payload.dimensions.fansClub?.users ?? [];
  const clubMap = new Map<string, BiliUserItem>();
  for (const u of existingClubUsers) {
    clubMap.set(u.uid, u);
  }

  const cachedMedals = ignoreCache
    ? new Map()
    : await getCachedUserMedalsMap(upMid, candidateUids);
  let usedMedalCache = false;
  const uncachedUids: string[] = [];

  for (const uid of candidateUids) {
    const cached = cachedMedals.get(uid);
    if (cached) {
      const lightingUnknownAndNeeded =
        requireLighted &&
        cached.hasMedal &&
        cached.guardLevel === 0 &&
        cached.medalLighted === null;
      if (!lightingUnknownAndNeeded) {
        usedMedalCache = true;
        if (cached.hasMedal) {
          const prev = clubMap.get(uid);
          const resolvedLighted =
            prev?.medalLighted === true ||
            cached.guardLevel > 0 ||
            cached.medalLighted === true
              ? true
              : cached.medalLighted === false
                ? false
                : prev?.medalLighted;
          clubMap.set(uid, {
            uid,
            uname: prev?.uname || `UID_${uid}`,
            avatar: prev?.avatar || "",
            medalLevel: Math.max(prev?.medalLevel ?? 0, cached.medalLevel),
            medalName: cached.medalName || prev?.medalName,
            ...(resolvedLighted !== undefined
              ? { medalLighted: resolvedLighted }
              : {}),
            guardLevel: Math.max(prev?.guardLevel ?? 0, cached.guardLevel),
          });
        }
        continue;
      }
    }

    // 若已在 fansClub 榜单里且已知精确等级（且不缺所需点亮状态），则无需补查
    const inClub = clubMap.get(uid);
    if (
      inClub &&
      (inClub.medalLevel ?? 0) > 0 &&
      (!requireLighted || inClub.medalLighted !== undefined)
    ) {
      continue;
    }
    uncachedUids.push(uid);
  }

  const bridge = getBiliBridge();
  let skippedCount = 0;
  if (
    uncachedUids.length > 0 &&
    auth.mode !== "guest" &&
    isBridgeV3Ready(bridge)
  ) {
    const batch = uncachedUids;
    let checked = 0;
    for (const uid of batch) {
      if (signal?.aborted) throw createFrontendAbortError();
      checked += 1;
      const guarded = await callBridgeTaskWithGuard<{
        uid: string;
        hasMedal: boolean;
        medalLevel: number;
        medalName: string;
        medalLighted: boolean;
        guardLevel: number;
        uname?: string;
        avatar?: string;
        extraMedals?: Array<{
          upMid: string;
          uid: string;
          hasMedal: boolean;
          medalLevel: number;
          medalName: string;
          medalLighted: boolean | null;
          guardLevel: number;
        }>;
      }>({
        method: "fetchUserMedalWall",
        payload: { uid, targetUpMid: upMid, auth },
        stage: "fansClub",
        apiLabel: `补查粉丝灯牌（UID ${uid}，第 ${checked}/${batch.length} 位）`,
        allowSkip: true,
        onProgress,
        signal,
        onRequestFailure,
        onLog,
      });
      if (guarded.skipped || !guarded.data) {
        skippedCount += 1;
      } else {
        const res = guarded.data;
        const nowTs = Date.now();
        // B 站 MedalWall 对已熄灭灯牌也会返回 is_light=1；
        // 若用户未出现在活跃点亮榜 fansClub 中且非大航海，则可判定为已熄灭状态
        const resolvedLighted =
          res.guardLevel > 0
            ? true
            : payload.dimensions.fansClub &&
                !payload.dimensions.fansClub.truncated
              ? false
              : false;
        await saveCachedUserMedal({
          key: `${upMid}:${uid}`,
          upMid,
          uid,
          hasMedal: res.hasMedal,
          medalLevel: res.medalLevel,
          medalName: res.medalName,
          medalLighted: res.hasMedal ? resolvedLighted : false,
          guardLevel: res.guardLevel,
          fetchedAt: nowTs,
        });
        if (Array.isArray(res.extraMedals) && res.extraMedals.length > 0) {
          await mergeCachedUserMedalsBatch(
            res.extraMedals.map((em) => ({
              key: `${em.upMid}:${em.uid}`,
              upMid: em.upMid,
              uid: em.uid,
              hasMedal: em.hasMedal,
              medalLevel: em.medalLevel,
              medalName: em.medalName,
              medalLighted: em.medalLighted,
              guardLevel: em.guardLevel,
              fetchedAt: nowTs,
            })),
          );
        }
        if (res.uname || res.avatar) {
          await mergeCachedUserCardsBatch([
            { uid, uname: res.uname, avatar: res.avatar },
          ]);
        }
        if (res.hasMedal) {
          const prev = clubMap.get(uid);
          clubMap.set(uid, {
            uid,
            uname:
              prev?.uname && !prev.uname.startsWith("UID_")
                ? prev.uname
                : res.uname || prev?.uname || `UID_${uid}`,
            avatar: prev?.avatar || res.avatar || "",
            medalLevel: Math.max(prev?.medalLevel ?? 0, res.medalLevel),
            medalName: res.medalName || prev?.medalName,
            medalLighted: Boolean(
              prev?.medalLighted || resolvedLighted || res.guardLevel > 0,
            ),
            guardLevel: Math.max(prev?.guardLevel ?? 0, res.guardLevel),
          });
        }
      }
      if (checked % 4 === 0 || checked === batch.length) {
        onProgress?.({
          stage: "fansClub",
          message: `正在增量补查粉丝灯牌（${checked}/${batch.length}）`,
          current: checked,
          total: batch.length,
        });
      }
      if (checked < batch.length) {
        await sleepInterruptible(220 + Math.floor(Math.random() * 120), signal);
      }
    }
  }

  if (payload.dimensions.fansClub) {
    payload.dimensions.fansClub = {
      ...payload.dimensions.fansClub,
      users: Array.from(clubMap.values()),
    };
  } else if (clubMap.size > 0) {
    payload.dimensions.fansClub = {
      users: Array.from(clubMap.values()),
      fetchedAt: Date.now(),
      truncated: false,
    };
  }

  return { usedMedalCache, skippedCount };
}

/** 判断候选人是否已因等级 / 关注数 / 粉丝数条件确定淘汰（用于跳过无意义的近 5 条动态扫描） */
function isAlreadyDisqualifiedByCardFilters(
  user: CandidateProfile,
  filters: FilterConfig,
): boolean {
  if (user.isUpOwnerSelf) return false;
  if (getFilterExemptionReason(user, filters)) return false;

  if (
    filters.enableMinLevel &&
    user.level !== null &&
    user.level < filters.minLevel
  ) {
    return true;
  }

  if (filters.enableFollowingLimit && user.following !== null) {
    if (
      filters.minFollowing !== null &&
      user.following < filters.minFollowing
    ) {
      return true;
    }
    if (
      filters.maxFollowing !== null &&
      user.following > filters.maxFollowing
    ) {
      return true;
    }
  }

  if (filters.enableFollowerLimit && user.follower !== null) {
    if (filters.minFollower !== null && user.follower < filters.minFollower) {
      return true;
    }
    if (filters.maxFollower !== null && user.follower > filters.maxFollower) {
      return true;
    }
  }

  return false;
}

/** 0 网络请求预估本次前置过滤需要联网扫描的名片与近 5 条动态人数（供大池子开始前弹出风险提示） */
export async function previewLocalEnrichPlan(params: {
  candidates: CandidateProfile[];
  filters: FilterConfig;
  auth?: LocalAuthConfig;
  ignoreCache?: boolean;
}): Promise<{
  uncachedCardCount: number;
  uncachedDynCount: number;
  cachedHitCount: number;
  estimatedSeconds: number;
  cardBatchMode: boolean;
}> {
  const { candidates, filters, auth, ignoreCache = false } = params;
  const needFollowingOrFollower =
    filters.enableFollowingLimit || filters.enableFollowerLimit;
  const needLevel = filters.enableMinLevel;
  const needCardCheck = needFollowingOrFollower || needLevel;
  const needDynamicsCheck = filters.excludePureLotteryReposts;
  const cardBatchMode = Boolean(
    needLevel &&
    !needFollowingOrFollower &&
    auth?.mode !== "guest" &&
    supportsBatchUserLevels(getBiliBridge()),
  );

  if (!needCardCheck && !needDynamicsCheck) {
    return {
      uncachedCardCount: 0,
      uncachedDynCount: 0,
      cachedHitCount: 0,
      estimatedSeconds: 0,
      cardBatchMode,
    };
  }

  let uncachedCardCount = 0;
  let uncachedDynCount = 0;
  let cachedHitCount = 0;

  for (const user of candidates) {
    if (user.isUpOwnerSelf) continue;
    if (getFilterExemptionReason(user, filters)) continue;

    let cachedCardSnapshot = null;
    if (needCardCheck) {
      const cachedCard = ignoreCache ? null : await getCachedUserCard(user.uid);
      cachedCardSnapshot = cachedCard;
      const levelNow =
        user.level !== null ? user.level : (cachedCard?.level ?? null);
      const followingNow = cachedCard?.following ?? user.following;
      const followerNow = cachedCard?.follower ?? user.follower;
      const missingLevel = needLevel && levelNow === null;
      const missingFollowStat =
        needFollowingOrFollower &&
        (followingNow === null || followerNow === null);
      if (missingLevel || missingFollowStat) {
        uncachedCardCount += 1;
      } else if (cachedCard) {
        cachedHitCount += 1;
      }
    }

    if (needDynamicsCheck) {
      // 若已知缓存名片就已不达标，动态也无需再扫
      const probeUser: CandidateProfile = cachedCardSnapshot
        ? {
            ...user,
            level: user.level ?? cachedCardSnapshot.level,
            following: cachedCardSnapshot.following ?? user.following,
            follower: cachedCardSnapshot.follower ?? user.follower,
          }
        : user;
      if (isAlreadyDisqualifiedByCardFilters(probeUser, filters)) {
        continue;
      }
      const cachedDyn = ignoreCache
        ? null
        : await getCachedUserDynamics(user.uid);
      if (cachedDyn) {
        cachedHitCount += 1;
      } else {
        uncachedDynCount += 1;
      }
    }
  }

  // 按批量等级（50 人/批）或免 Cookie 单查温和节流估算秒数
  const cardSec = cardBatchMode
    ? Math.ceil(uncachedCardCount / 50) * 0.55
    : uncachedCardCount * 0.55 + Math.floor(uncachedCardCount / 50) * 2.5;
  const dynSec =
    uncachedDynCount * 0.95 + Math.floor(uncachedDynCount / 30) * 3.5;

  return {
    uncachedCardCount,
    uncachedDynCount,
    cachedHitCount,
    estimatedSeconds: Math.ceil(cardSec + dynSec),
    cardBatchMode,
  };
}

/**
 * 按需补齐候选人的过滤字段（LV 等级 / 关注数 / 粉丝数 / 近 5 条动态）：
 * - 命中「过滤免去条件」或 UP 主本人直接跳过额外查询；
 * - 仅需等级时自动走 50 人/批极速通道，大幅降低请求数避免 -352；
 * - 完整名片查询走免 Cookie 游客态 + -352 自动换 buvid3 + 备用接口兜底；
 * - 已因等级/关注/粉丝条件淘汰的候选人自动免扫近 5 条动态，显著减轻 412 压力；
 * - 任何接口重试后仍失败绝不静默忽略，交由 onRequestFailure 弹窗报错误让用户决策继续或重试。
 */
export async function enrichCandidatesLocally(params: {
  candidates: CandidateProfile[];
  filters: FilterConfig;
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
  onRequestFailure?: BridgeFailureHandler;
  onLog?: BridgeLogHandler;
}): Promise<{
  enriched: CandidateProfile[];
  warnings: string[];
  usedLocalCache: boolean;
}> {
  const {
    candidates,
    filters,
    auth,
    ignoreCache = false,
    onProgress,
    signal,
    onRequestFailure,
    onLog,
  } = params;
  const warnings: string[] = [];

  const needFollowingOrFollower =
    filters.enableFollowingLimit || filters.enableFollowerLimit;
  const needLevel = filters.enableMinLevel;
  const needCardCheck = needFollowingOrFollower || needLevel;
  const needDynamicsCheck = filters.excludePureLotteryReposts;

  if (!needCardCheck && !needDynamicsCheck) {
    return { enriched: candidates, warnings, usedLocalCache: false };
  }

  const bridge = getBiliBridge();
  const cloned = candidates.map((c) => ({ ...c }));

  const cardQueue: CandidateProfile[] = [];
  const dynamicsQueue: CandidateProfile[] = [];
  const existingCardCacheMap = new Map<
    string,
    { following: number | null; follower: number | null }
  >();
  let usedLocalCache = false;
  let cardCacheHits = 0;
  let dynCacheHits = 0;
  let exemptSkipped = 0;

  for (const user of cloned) {
    // UP 主自己（用户主动勾选允许参与时）不经过过滤条件与免去规则，无需查询名片与动态
    if (user.isUpOwnerSelf) {
      exemptSkipped += 1;
      continue;
    }
    if (getFilterExemptionReason(user, filters)) {
      exemptSkipped += 1;
      continue;
    }

    if (needCardCheck) {
      const cachedCard = ignoreCache ? null : await getCachedUserCard(user.uid);
      if (cachedCard) {
        usedLocalCache = true;
        existingCardCacheMap.set(user.uid, {
          following: cachedCard.following,
          follower: cachedCard.follower,
        });
        if (user.level === null && cachedCard.level !== null) {
          user.level = cachedCard.level;
        }
        if (!user.avatar && cachedCard.avatar) user.avatar = cachedCard.avatar;
        if (cachedCard.following !== null)
          user.following = cachedCard.following;
        if (cachedCard.follower !== null) user.follower = cachedCard.follower;
      }

      const missingLevel = needLevel && user.level === null;
      const missingFollowStat =
        needFollowingOrFollower &&
        (user.following === null || user.follower === null);

      if (missingLevel || missingFollowStat) {
        cardQueue.push(user);
      } else if (cachedCard) {
        cardCacheHits += 1;
      }
    }

    if (needDynamicsCheck) {
      const cachedDyn = ignoreCache
        ? null
        : await getCachedUserDynamics(user.uid);
      if (cachedDyn) {
        usedLocalCache = true;
        dynCacheHits += 1;
        user.recentDynamics = cachedDyn.items;
        user.isAllLotteryRepost = isPureLotteryAccount(cachedDyn.items);
      } else {
        dynamicsQueue.push(user);
      }
    }
  }

  onLog?.({
    level: cardCacheHits + dynCacheHits > 0 ? "cache" : "info",
    tag: "过滤富化",
    message: `进入第二道过滤 ${cloned.length} 人（免去过滤跳过 ${exemptSkipped} 人）| 待查等级/名片 ${cardQueue.length} 人（缓存命中 ${cardCacheHits}）| 初始待扫动态 ${dynamicsQueue.length} 人（缓存命中 ${dynCacheHits}）`,
  });

  if (cardQueue.length + dynamicsQueue.length === 0) {
    return { enriched: cloned, warnings, usedLocalCache };
  }

  if (!isBridgeV3Ready(bridge)) {
    warnings.push(
      `有 ${cardQueue.length + dynamicsQueue.length} 项过滤数据（名片/近 5 条动态）未命中本地缓存，因尚未安装最新安全桥接脚本（${getLatestBridgeLabel()}），已跳过网络拉取。`,
    );
    return { enriched: cloned, warnings, usedLocalCache };
  }

  let skippedCardCount = 0;
  let skippedDynCount = 0;
  let cautiousMode = false;

  // 1A) 若仅需查等级（未启用关注数/粉丝数过滤）且支持 v1.11+ 批量等级接口，优先 50 人/批极速查询
  let remainingCardQueue: CandidateProfile[] = cardQueue;
  const canUseBatchLevel = Boolean(
    cardQueue.length > 0 &&
    needLevel &&
    !needFollowingOrFollower &&
    auth.mode !== "guest" &&
    supportsBatchUserLevels(bridge),
  );

  if (canUseBatchLevel) {
    onLog?.({
      level: "info",
      tag: "批量等级",
      message: `启用 50 人/批极速等级通道，开始查询 ${cardQueue.length} 人（预计 ${Math.ceil(cardQueue.length / 50)} 批）`,
    });
    const userByUid = new Map(cardQueue.map((u) => [u.uid, u]));
    const guardedBatch = await callBridgeTaskWithGuard<{
      items: Array<{
        uid: string;
        level: number | null;
        avatar?: string;
        uname?: string;
      }>;
      skippedUids?: string[];
      requiresGuestFallback?: boolean;
    }>({
      method: "fetchUserLevelsBatch",
      payload: { uids: cardQueue.map((u) => u.uid), auth },
      stage: "local-enrich",
      apiLabel: `批量查询用户等级（共 ${cardQueue.length} 人）`,
      allowSkip: true,
      onProgress,
      signal,
      onRequestFailure,
      onLog,
    });
    if (guardedBatch.hit412) cautiousMode = true;

    if (guardedBatch.skipped || !guardedBatch.data) {
      skippedCardCount += cardQueue.length;
      remainingCardQueue = [];
    } else {
      const resolvedUids = new Set<string>();
      const skippedSet = new Set<string>(guardedBatch.data.skippedUids ?? []);
      const batchCardDrafts: Array<{
        uid: string;
        level: number | null;
        following: number | null;
        follower: number | null;
        avatar: string;
        uname: string;
      }> = [];

      for (const item of guardedBatch.data.items ?? []) {
        const target = userByUid.get(item.uid);
        if (!target) continue;
        resolvedUids.add(item.uid);
        if (item.level !== null) target.level = item.level;
        if (!target.avatar && item.avatar) target.avatar = item.avatar;
        if ((!target.uname || target.uname.startsWith("UID_")) && item.uname) {
          target.uname = item.uname;
        }
        const prevFollow = existingCardCacheMap.get(item.uid);
        batchCardDrafts.push({
          uid: item.uid,
          level: item.level ?? target.level,
          following: prevFollow?.following ?? target.following ?? null,
          follower: prevFollow?.follower ?? target.follower ?? null,
          avatar: target.avatar,
          uname: target.uname,
        });
      }
      if (batchCardDrafts.length > 0) {
        await mergeCachedUserCardsBatch(batchCardDrafts);
      }

      skippedCardCount += skippedSet.size;

      // 仅对批量接口未返回且未被用户跳过的少量漏网 UID（或登录失效需降级游客态时）走单查补齐
      remainingCardQueue = cardQueue.filter(
        (u) => !resolvedUids.has(u.uid) && !skippedSet.has(u.uid),
      );
      onLog?.({
        level: "ok",
        tag: "批量等级",
        message: `批量查询完成：命中 ${resolvedUids.size}/${cardQueue.length} 人${remainingCardQueue.length > 0 ? `，剩余 ${remainingCardQueue.length} 人转免 Cookie 名片单查补齐` : ""}`,
      });
    }
  }

  // 1B) 免 Cookie 游客态单查完整名片（独立进度分母 cardDone / cardTotal，绝不与动态数量叠加混淆）
  if (remainingCardQueue.length > 0) {
    const cardTotal = remainingCardQueue.length;
    onLog?.({
      level: "info",
      tag: "名片查询",
      message: `开始免 Cookie 游客态逐个查询 ${cardTotal} 位用户名片与等级`,
    });
    for (let i = 0; i < cardTotal; i++) {
      if (signal?.aborted) throw createFrontendAbortError();
      const user = remainingCardQueue[i];
      const guarded = await callBridgeTaskWithGuard<{
        uid: string;
        level: number | null;
        following: number | null;
        follower: number | null;
        avatar?: string;
        uname?: string;
      }>({
        method: "fetchUserCard",
        payload: { uid: user.uid, auth },
        stage: "local-enrich",
        apiLabel: `查询用户名片（${user.uname} / UID ${user.uid}）`,
        allowSkip: true,
        onProgress,
        signal,
        onRequestFailure,
        onLog,
      });
      if (guarded.hit412) cautiousMode = true;

      if (guarded.skipped || !guarded.data) {
        skippedCardCount += 1;
      } else {
        const res = guarded.data;
        if (res.level !== null) user.level = res.level;
        if (!user.avatar && res.avatar) user.avatar = res.avatar;
        if ((!user.uname || user.uname.startsWith("UID_")) && res.uname) {
          user.uname = res.uname;
        }
        if (res.following !== null) user.following = res.following;
        if (res.follower !== null) user.follower = res.follower;
        await mergeCachedUserCardsBatch([
          {
            uid: res.uid,
            level: res.level ?? user.level,
            following: res.following,
            follower: res.follower,
            avatar: user.avatar,
            uname: user.uname,
          },
        ]);
      }

      const cardDone = i + 1;
      onProgress?.({
        stage: "local-enrich",
        message: `正在查询用户名片与等级（${cardDone}/${cardTotal}）`,
        current: cardDone,
        total: cardTotal,
      });

      if (i < cardTotal - 1) {
        const batchInterval = cautiousMode ? 30 : 50;
        if (cardDone % batchInterval === 0) {
          const restMs = cautiousMode ? 4500 : 2500;
          await sleepCountdownProgress(restMs, {
            stage: "local-enrich",
            signal,
            onProgress,
            buildMessage: (sec) =>
              `已连续查询 ${cardDone}/${cardTotal} 位用户名片，防风控短暂停顿 ${sec}s...`,
          });
        } else {
          const baseDelay = cautiousMode ? 650 : 320;
          await sleepInterruptible(
            baseDelay + Math.floor(Math.random() * 180),
            signal,
          );
        }
      }
    }
  }

  // 2) 短路优化：已因等级/关注数/粉丝数确定淘汰的候选人无需再联网扫描近 5 条动态，显著降低 412 风险
  const activeDynamicsQueue = dynamicsQueue.filter(
    (u) => !isAlreadyDisqualifiedByCardFilters(u, filters),
  );
  const shortCircuitedDynCount =
    dynamicsQueue.length - activeDynamicsQueue.length;
  if (shortCircuitedDynCount > 0) {
    onLog?.({
      level: "ok",
      tag: "短路优化",
      message: `已由等级/关注/粉丝条件提前筛掉 ${shortCircuitedDynCount} 人，免扫其近 5 条动态，实际待扫 ${activeDynamicsQueue.length} 人`,
    });
    onProgress?.({
      stage: "local-enrich",
      message: `已由等级/关注/粉丝条件提前筛掉 ${shortCircuitedDynCount} 人，免扫其近 5 条动态（剩余待扫 ${activeDynamicsQueue.length} 人）`,
      current: 0,
      total: activeDynamicsQueue.length || 1,
    });
  }

  // 3) 单线程温和节流拉取剩余有效候选人的近 5 条动态（独立进度分母 dynDone / dynTotal）
  if (activeDynamicsQueue.length > 0) {
    const dynTotal = activeDynamicsQueue.length;
    onLog?.({
      level: "info",
      tag: "动态扫描",
      message: `开始单线程温和扫描 ${dynTotal} 位候选人的近 5 条动态（每 30 人自动冷却停顿防 412）`,
    });
    for (let i = 0; i < dynTotal; i++) {
      if (signal?.aborted) throw createFrontendAbortError();
      const user = activeDynamicsQueue[i];
      const guarded = await callBridgeTaskWithGuard<{
        uid: string;
        items: UserRecentDynamicItem[];
      }>({
        method: "fetchUserRecentDynamics",
        payload: { uid: user.uid, auth },
        stage: "local-enrich",
        apiLabel: `扫描近 5 条动态（${user.uname} / UID ${user.uid}）`,
        allowSkip: true,
        onProgress,
        signal,
        onRequestFailure,
        onLog,
      });
      if (guarded.hit412) cautiousMode = true;

      if (guarded.skipped || !guarded.data) {
        skippedDynCount += 1;
      } else {
        const res = guarded.data;
        user.recentDynamics = res.items;
        user.isAllLotteryRepost = isPureLotteryAccount(res.items);
        await saveCachedUserDynamics({
          uid: user.uid,
          items: res.items,
          fetchedAt: Date.now(),
        });
      }

      const dynDone = i + 1;
      onProgress?.({
        stage: "local-enrich",
        message: `正在扫描用户近 5 条动态（${dynDone}/${dynTotal}${cautiousMode ? " · 412 降速保护中" : ""}）`,
        current: dynDone,
        total: dynTotal,
      });

      if (i < dynTotal - 1) {
        const batchInterval = cautiousMode ? 20 : 30;
        if (dynDone % batchInterval === 0) {
          const restMs = cautiousMode ? 5500 : 3500;
          await sleepCountdownProgress(restMs, {
            stage: "local-enrich",
            signal,
            onProgress,
            buildMessage: (sec) =>
              `已连续扫描 ${dynDone}/${dynTotal} 位用户动态，防 B 站 412 冷却停顿 ${sec}s...`,
          });
        } else {
          const baseDelay = cautiousMode ? 1100 : 560;
          await sleepInterruptible(
            baseDelay + Math.floor(Math.random() * 290),
            signal,
          );
        }
      }
    }
    onLog?.({
      level: "ok",
      tag: "动态扫描",
      message: `近 5 条动态扫描完成：已处理 ${dynTotal} 人（跳过 ${skippedDynCount} 人）`,
    });
  }

  if (skippedCardCount > 0) {
    warnings.push(
      `用户名片查询中有 ${skippedCardCount} 人因接口失败已由你选择跳过继续（为防误杀已默认保留）。`,
    );
  }
  if (skippedDynCount > 0) {
    warnings.push(
      `用户近 5 条动态扫描中有 ${skippedDynCount} 人因接口失败已由你选择跳过继续（为防误杀已默认保留）。`,
    );
  }

  return { enriched: cloned, warnings, usedLocalCache };
}

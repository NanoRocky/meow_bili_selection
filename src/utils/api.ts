/**
 * ============================================================================
 * 纯前端安全签名调度器（ECDSA P-256 + 1 秒混淆时间戳 · 6 表 1 小时缓存联动）
 * ============================================================================
 */
import type {
  BiliAuthStatus,
  BiliUserItem,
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
  saveCachedUserCard,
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
  },
): Promise<T> {
  const bridge = ensureSignedBridgeReady();
  const envelope = await signBridgeCall(method, payload);
  return await bridge.invoke!<T>(envelope, callbacks);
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
    },
  );
}

/**
 * UP 主本人快速通道增量补验：
 * 当本次复用了旧缓存但新增了互动/身份候选人时，仅对尚未缓存关注结论的新增 UID
 * 按 20 人/批调用 verifyFollowersBatch，并写入本地 1 小时 userRelations 缓存。
 */
export async function syncOwnerFollowersFastIntoPayload(params: {
  payload: CollectResponsePayload;
  candidateUids: string[];
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
}): Promise<{ usedRelationCache: boolean; fetchedCount: number }> {
  const {
    payload,
    candidateUids,
    auth,
    ignoreCache = false,
    onProgress,
    signal,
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

/** 非本人 UP 场景下补充核验候选人公开关注列表（带 1 小时正负结果与关注时间缓存） */
export async function checkCandidateFollowsViaBridge(
  uid: string,
  targetUpMid: string,
  auth: LocalAuthConfig,
  ignoreCache = false,
): Promise<{
  status: "followed" | "not_followed" | "private" | "unknown";
  followTime?: number;
  fromCache: boolean;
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
  const res = await invokeSignedBridge<{
    status: "followed" | "not_followed" | "private" | "unknown";
    followTime?: number;
  }>("checkCandidateFollowsUp", {
    uid,
    targetUpMid,
    auth,
  });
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
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
}): Promise<{ usedMedalCache: boolean }> {
  const {
    payload,
    candidateUids,
    needMedalCheck,
    auth,
    ignoreCache = false,
    onProgress,
    signal,
  } = params;

  const upMid = payload.detail.upMid;
  if (!upMid || !needMedalCheck || candidateUids.length === 0) {
    return { usedMedalCache: false };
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
      usedMedalCache = true;
      if (cached.hasMedal) {
        const prev = clubMap.get(uid);
        clubMap.set(uid, {
          uid,
          uname: prev?.uname || `UID_${uid}`,
          avatar: prev?.avatar || "",
          medalLevel: Math.max(prev?.medalLevel ?? 0, cached.medalLevel),
          medalName: cached.medalName || prev?.medalName,
          medalLighted: Boolean(
            prev?.medalLighted || cached.medalLighted || cached.guardLevel > 0,
          ),
          guardLevel: Math.max(prev?.guardLevel ?? 0, cached.guardLevel),
        });
      }
      continue;
    }

    // 若已在 fansClub 榜单里且已知精确等级与点亮状态，则无需补查
    const inClub = clubMap.get(uid);
    if (
      inClub &&
      (inClub.medalLevel ?? 0) > 0 &&
      inClub.medalLighted !== undefined
    ) {
      continue;
    }
    uncachedUids.push(uid);
  }

  const bridge = getBiliBridge();
  if (
    uncachedUids.length > 0 &&
    auth.mode !== "guest" &&
    isBridgeV3Ready(bridge)
  ) {
    const batch = uncachedUids.slice(0, 500);
    let checked = 0;
    for (const uid of batch) {
      if (signal?.aborted) break;
      checked += 1;
      try {
        const res = await invokeSignedBridge<{
          uid: string;
          hasMedal: boolean;
          medalLevel: number;
          medalName: string;
          medalLighted: boolean;
          guardLevel: number;
        }>("fetchUserMedalWall", {
          uid,
          targetUpMid: upMid,
          auth,
        });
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
          fetchedAt: Date.now(),
        });
        if (res.hasMedal) {
          const prev = clubMap.get(uid);
          clubMap.set(uid, {
            uid,
            uname: prev?.uname || `UID_${uid}`,
            avatar: prev?.avatar || "",
            medalLevel: Math.max(prev?.medalLevel ?? 0, res.medalLevel),
            medalName: res.medalName || prev?.medalName,
            medalLighted: Boolean(
              prev?.medalLighted || resolvedLighted || res.guardLevel > 0,
            ),
            guardLevel: Math.max(prev?.guardLevel ?? 0, res.guardLevel),
          });
        }
      } catch {
        // 单人查询异常忽略
      }
      if (checked % 4 === 0 || checked === batch.length) {
        onProgress?.({
          stage: "fansClub",
          message: `正在增量补查粉丝灯牌（${checked}/${batch.length}）`,
          current: checked,
          total: batch.length,
        });
      }
      await sleep(170 + Math.floor(Math.random() * 110));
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

  return { usedMedalCache };
}

/**
 * 按需补齐候选人的过滤字段（LV 等级 / 关注数 / 粉丝数 / 近 5 条动态）：
 * - 命中「过滤免去条件」的候选人直接跳过额外查询；
 * - 仅开启账号等级过滤时，若缓存/评论已提供 level !== null，直接跳过名片接口；
 * - 完整名片与近 5 条动态均 1 小时缓存，重复调整任意门槛 0 请求秒过。
 */
export async function enrichCandidatesLocally(params: {
  candidates: CandidateProfile[];
  filters: FilterConfig;
  auth: LocalAuthConfig;
  ignoreCache?: boolean;
  onProgress?: (ev: CollectProgressEvent) => void;
  signal?: AbortSignal;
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
  let usedLocalCache = false;

  for (const user of cloned) {
    // UP 主自己（用户主动勾选允许参与时）不经过过滤条件与免去规则，无需查询名片与动态
    if (user.isUpOwnerSelf) {
      continue;
    }
    if (getFilterExemptionReason(user, filters)) {
      continue;
    }

    if (needCardCheck) {
      const cachedCard = ignoreCache ? null : await getCachedUserCard(user.uid);
      if (cachedCard) {
        usedLocalCache = true;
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
      }
    }

    if (needDynamicsCheck) {
      const cachedDyn = ignoreCache
        ? null
        : await getCachedUserDynamics(user.uid);
      if (cachedDyn) {
        usedLocalCache = true;
        user.recentDynamics = cachedDyn.items;
        user.isAllLotteryRepost = isPureLotteryAccount(cachedDyn.items);
      } else {
        dynamicsQueue.push(user);
      }
    }
  }

  const totalTasks = cardQueue.length + dynamicsQueue.length;
  if (totalTasks === 0) {
    return { enriched: cloned, warnings, usedLocalCache };
  }

  if (!isBridgeV3Ready(bridge)) {
    warnings.push(
      `有 ${totalTasks} 项过滤数据（名片/近 5 条动态）未命中本地缓存，因尚未安装最新安全桥接脚本（${getLatestBridgeLabel()}），已跳过网络拉取。`,
    );
    return { enriched: cloned, warnings, usedLocalCache };
  }

  let finished = 0;
  let failedCardCount = 0;
  let failedDynCount = 0;

  const runWorkerPool = async <T>(
    items: T[],
    concurrency: number,
    worker: (item: T) => Promise<void>,
  ) => {
    let cursor = 0;
    const runners = Array.from(
      { length: Math.min(concurrency, items.length) },
      async () => {
        while (cursor < items.length) {
          if (signal?.aborted) return;
          const idx = cursor++;
          await worker(items[idx]);
          await sleep(220 + Math.floor(Math.random() * 140));
        }
      },
    );
    await Promise.all(runners);
  };

  if (cardQueue.length > 0) {
    await runWorkerPool(cardQueue, 2, async (user) => {
      try {
        const res = await invokeSignedBridge<{
          uid: string;
          level: number | null;
          following: number | null;
          follower: number | null;
          avatar?: string;
          uname?: string;
        }>("fetchUserCard", { uid: user.uid, auth });
        if (res.level !== null) user.level = res.level;
        if (!user.avatar && res.avatar) user.avatar = res.avatar;
        if ((!user.uname || user.uname.startsWith("UID_")) && res.uname) {
          user.uname = res.uname;
        }
        user.following = res.following;
        user.follower = res.follower;
        await saveCachedUserCard({
          ...res,
          level: res.level ?? user.level,
          fetchedAt: Date.now(),
        });
      } catch {
        failedCardCount += 1;
      } finally {
        finished += 1;
        onProgress?.({
          stage: "local-enrich",
          message: `正在查询用户名片与等级（${finished}/${totalTasks}）`,
          current: finished,
          total: totalTasks,
        });
      }
    });
  }

  if (dynamicsQueue.length > 0) {
    await runWorkerPool(dynamicsQueue, 2, async (user) => {
      try {
        const res = await invokeSignedBridge<{
          uid: string;
          items: UserRecentDynamicItem[];
        }>("fetchUserRecentDynamics", { uid: user.uid, auth });
        user.recentDynamics = res.items;
        user.isAllLotteryRepost = isPureLotteryAccount(res.items);
        await saveCachedUserDynamics({
          uid: user.uid,
          items: res.items,
          fetchedAt: Date.now(),
        });
      } catch {
        failedDynCount += 1;
      } finally {
        finished += 1;
        onProgress?.({
          stage: "local-enrich",
          message: `正在扫描用户近 5 条动态（${finished}/${totalTasks}）`,
          current: finished,
          total: totalTasks,
        });
      }
    });
  }

  if (failedCardCount > 0) {
    warnings.push(
      `用户名片查询有 ${failedCardCount} 人因网络或频控未能拉取，为防误杀已默认保留。`,
    );
  }
  if (failedDynCount > 0) {
    warnings.push(
      `用户近 5 条动态扫描有 ${failedDynCount} 人未能拉取（可能触发临时风控），为防误杀已默认保留。`,
    );
  }

  return { enriched: cloned, warnings, usedLocalCache };
}

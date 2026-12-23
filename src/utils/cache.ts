/**
 * ============================================================================
 * 本地 IndexedDB 24 小时规范化缓存中心 (v2 · 6 表协同)
 * ============================================================================
 * 【精确缓存策略（全部统一 24 小时有效）】
 * 1. dynamics     ：按稿件键（dynamic:xxx / video:BVxxx / global:uid）存目标详情与互动维度
 *                   （comments / danmaku / reposts / likes）及合并副本；
 * 2. upPools      ：按 upMid 全局共享存储 UP 主身份维度（guards / fansClub / followers），
 *                   同 UP 主切换不同动态/视频/全局模式时 0 请求直接复用；
 * 3. userMedals   ：按 `${upMid}:${uid}` 存储单人灯牌正负结论（有几级+是否点亮 / 明确没有灯牌），
 *                   调整粉丝团等级或点亮开关、新增互动维度时绝不重复请求 MedalWall；
 * 4. userRelations：按 `${upMid}:${uid}` 存储单人关注核验正负结论（已关注 / 未关注）；
 * 5. userCards & userDynamics：按 uid 跨全站共享存储 LV 等级、关注数、粉丝数、头像与近 5 条动态。
 */
import type {
  CachedUserCard,
  CachedUserDynamics,
  CachedUserMedal,
  CachedUserRelation,
  CollectResponsePayload,
  DimensionResult,
  DynamicMeta,
  FetchDimension,
} from "../types/lottery";

export const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 严格 24 小时有效期

const DB_NAME = "meow_bili_selection_cache_v1";
const DB_VERSION = 3;
const STORE_DYNAMICS = "dynamics";
const STORE_UP_POOLS = "upPools";
const STORE_USER_MEDALS = "userMedals";
const STORE_USER_RELATIONS = "userRelations";
const STORE_USER_CARDS = "userCards";
const STORE_USER_DYNAMICS = "userDynamics";

/** 属于 UP 主维度、可在同一 UP 主的动态 / 视频 / 全局模式间跨目标共享的维度 */
export const UP_SHARED_DIMS: readonly FetchDimension[] = [
  "guards",
  "fansClub",
  "followers",
];

export interface CachedDynamicRecord {
  opusId: string;
  detail: DynamicMeta;
  detailFetchedAt: number;
  dimensions: Partial<Record<FetchDimension, DimensionResult>>;
  warnings: string[];
}

export interface CachedUpPoolRecord {
  upMid: string;
  isCookieOwnerUp: boolean;
  dimensions: Partial<Record<FetchDimension, DimensionResult>>;
  updatedAt: number;
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openCacheDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (ev) => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DYNAMICS)) {
        db.createObjectStore(STORE_DYNAMICS, { keyPath: "opusId" });
      }
      if (!db.objectStoreNames.contains(STORE_UP_POOLS)) {
        db.createObjectStore(STORE_UP_POOLS, { keyPath: "upMid" });
      }
      if (!db.objectStoreNames.contains(STORE_USER_MEDALS)) {
        db.createObjectStore(STORE_USER_MEDALS, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_USER_RELATIONS)) {
        db.createObjectStore(STORE_USER_RELATIONS, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORE_USER_CARDS)) {
        db.createObjectStore(STORE_USER_CARDS, { keyPath: "uid" });
      }
      if (!db.objectStoreNames.contains(STORE_USER_DYNAMICS)) {
        db.createObjectStore(STORE_USER_DYNAMICS, { keyPath: "uid" });
      }
      // v3 升级：自动清理旧版因接口解析缺陷可能写入的空点赞/转发/灯牌缓存
      if (ev.oldVersion > 0 && ev.oldVersion < 3 && req.transaction) {
        for (const s of [
          STORE_DYNAMICS,
          STORE_UP_POOLS,
          STORE_USER_MEDALS,
          STORE_USER_RELATIONS,
        ]) {
          if (db.objectStoreNames.contains(s)) {
            req.transaction.objectStore(s).clear();
          }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error || new Error("IndexedDB 打开失败"));
    };
  });
  return dbPromise;
}

function idbGet<T>(storeName: string, key: string): Promise<T | null> {
  return openCacheDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
        req.onerror = () => reject(req.error);
      }),
  );
}

function idbPut<T>(storeName: string, value: T): Promise<void> {
  return openCacheDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        tx.objectStore(storeName).put(value);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

function idbPutBatch<T>(storeName: string, values: T[]): Promise<void> {
  if (values.length === 0) return Promise.resolve();
  return openCacheDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readwrite");
        const store = tx.objectStore(storeName);
        for (const v of values) {
          store.put(v);
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      }),
  );
}

function idbGetMany<T>(
  storeName: string,
  keys: string[],
): Promise<Map<string, T>> {
  if (keys.length === 0) return Promise.resolve(new Map());
  return openCacheDb().then(
    (db) =>
      new Promise((resolve, reject) => {
        const tx = db.transaction(storeName, "readonly");
        const store = tx.objectStore(storeName);
        const result = new Map<string, T>();
        let remaining = keys.length;
        for (const k of keys) {
          const req = store.get(k);
          req.onsuccess = () => {
            if (req.result !== undefined) {
              result.set(k, req.result as T);
            }
            remaining -= 1;
            if (remaining === 0) resolve(result);
          };
          req.onerror = () => reject(req.error);
        }
      }),
  );
}

function isFresh(fetchedAt: number, now = Date.now()): boolean {
  return now - fetchedAt < CACHE_TTL_MS;
}

/** 读取指定 UP 主的共享身份维度缓存（舰长 / 粉丝团 / 粉丝列表，24 小时有效） */
export async function getCachedUpPool(
  upMid: string,
): Promise<CachedUpPoolRecord | null> {
  if (!upMid) return null;
  try {
    const rec = await idbGet<CachedUpPoolRecord>(STORE_UP_POOLS, upMid);
    if (!rec) return null;
    const now = Date.now();
    const freshDims: Partial<Record<FetchDimension, DimensionResult>> = {};
    let hasAny = false;
    for (const dim of UP_SHARED_DIMS) {
      const v = rec.dimensions[dim];
      if (v && isFresh(v.fetchedAt, now)) {
        freshDims[dim] = v;
        hasAny = true;
      }
    }
    if (!hasAny) return null;
    return { ...rec, dimensions: freshDims };
  } catch {
    return null;
  }
}

/** 读取指定目标（动态/视频/全局）的本地缓存，自动融合同 UP 主的共享身份缓存 */
export async function getCachedDynamic(
  opusId: string,
): Promise<CachedDynamicRecord | null> {
  try {
    const rec = await idbGet<CachedDynamicRecord>(STORE_DYNAMICS, opusId);
    if (!rec) return null;
    const now = Date.now();
    if (!isFresh(rec.detailFetchedAt, now)) return null;

    const freshDims: Partial<Record<FetchDimension, DimensionResult>> = {};
    for (const [k, v] of Object.entries(rec.dimensions) as Array<
      [FetchDimension, DimensionResult | undefined]
    >) {
      if (v && isFresh(v.fetchedAt, now)) {
        freshDims[k] = v;
      }
    }

    // 融合同 UP 主共享的舰长 / 粉丝团 / 粉丝列表缓存（完整池优先于候选人子集，否则取时间戳更新的一份）
    if (rec.detail?.upMid) {
      const upPool = await getCachedUpPool(rec.detail.upMid);
      if (upPool) {
        for (const dim of UP_SHARED_DIMS) {
          const sharedDim = upPool.dimensions[dim];
          const localDim = freshDims[dim];
          const sharedReplacesPartial = Boolean(
            sharedDim &&
            !sharedDim.partialCandidateScoped &&
            localDim?.partialCandidateScoped,
          );
          if (
            sharedDim &&
            (!localDim ||
              sharedReplacesPartial ||
              sharedDim.fetchedAt > localDim.fetchedAt)
          ) {
            freshDims[dim] = sharedDim;
          }
        }
      }
    }

    return {
      ...rec,
      dimensions: freshDims,
    };
  } catch {
    return null;
  }
}

/** 计算当前所选维度中，哪些在本地缓存里缺失、仅为候选人子集（不满足全量需求）或已过 24 小时 */
export function findMissingDimensions(
  cached: CachedDynamicRecord | null,
  requiredDims: FetchDimension[],
  options?: { allowPartialFollowers?: boolean },
): FetchDimension[] {
  if (!cached) return [...requiredDims];
  const allowPartialFollowers = Boolean(options?.allowPartialFollowers);
  return requiredDims.filter((dim) => {
    const entry = cached.dimensions[dim];
    if (!entry) return true;
    if (
      dim === "followers" &&
      entry.partialCandidateScoped &&
      !allowPartialFollowers
    ) {
      return true;
    }
    return false;
  });
}

/**
 * 将新采集的结果增量合并（或全量覆盖）写入本地 24 小时缓存：
 * - 同步写入 dynamics（目标维度）、upPools（UP 共享身份池）、
 *   userMedals（所有已知与补查到的灯牌正负结论）与 userRelations（关注正负结论）。
 */
export async function mergeCachedDynamic(
  incoming: CollectResponsePayload,
  replace = false,
): Promise<CachedDynamicRecord> {
  const existing = replace ? null : await getCachedDynamic(incoming.opusId);
  const mergedDims: Partial<Record<FetchDimension, DimensionResult>> = {
    ...(existing?.dimensions ?? {}),
    ...incoming.dimensions,
  };
  // 防止快速通道候选人子集 followers 覆盖已有的完整 followers 池（若两侧皆为子集则并集保留已核验成员）
  const prevFollowers = existing?.dimensions.followers;
  const nextFollowers = incoming.dimensions.followers;
  if (prevFollowers && nextFollowers?.partialCandidateScoped) {
    const unionMap = new Map(prevFollowers.users.map((u) => [u.uid, u]));
    for (const u of nextFollowers.users) {
      const old = unionMap.get(u.uid);
      unionMap.set(u.uid, {
        ...old,
        ...u,
        uname:
          u.uname && !u.uname.startsWith("UID_")
            ? u.uname
            : old?.uname || u.uname,
        avatar: u.avatar || old?.avatar || "",
        actionTime: u.actionTime ?? old?.actionTime,
      });
    }
    mergedDims.followers = prevFollowers.partialCandidateScoped
      ? {
          ...nextFollowers,
          users: Array.from(unionMap.values()),
        }
      : {
          ...prevFollowers,
          users: Array.from(unionMap.values()),
        };
  }
  const warningSet = new Set<string>([
    ...(existing?.warnings ?? []),
    ...incoming.warnings,
  ]);
  const next: CachedDynamicRecord = {
    opusId: incoming.opusId,
    detail: incoming.detail,
    detailFetchedAt: incoming.fetchedAt,
    dimensions: mergedDims,
    warnings: Array.from(warningSet),
  };

  try {
    await idbPut(STORE_DYNAMICS, next);

    // 1. 同步更新 UP 主共享身份池（guards / fansClub / followers）
    const upMid = incoming.detail.upMid;
    if (upMid) {
      const existingUp = replace ? null : await getCachedUpPool(upMid);
      const nextUpDims: Partial<Record<FetchDimension, DimensionResult>> = {
        ...(existingUp?.dimensions ?? {}),
      };
      let upChanged = false;
      for (const dim of UP_SHARED_DIMS) {
        const incomingDim = incoming.dimensions[dim];
        if (incomingDim && !incomingDim.partialCandidateScoped) {
          nextUpDims[dim] = incomingDim;
          upChanged = true;
        }
      }
      if (upChanged) {
        await idbPut<CachedUpPoolRecord>(STORE_UP_POOLS, {
          upMid,
          isCookieOwnerUp: Boolean(
            incoming.detail.isCookieOwnerUp || existingUp?.isCookieOwnerUp,
          ),
          dimensions: nextUpDims,
          updatedAt: Date.now(),
        });
      }

      // 2. 将所有粉丝团、舰长、评论勋章、MedalWall 正负结果以及跨 UP 顺带勋章智能合并落盘到 userMedals（24 小时有效）
      const now = Date.now();
      const medalMap = new Map<string, CachedUserMedal>();

      const upsertMedalDraft = (draft: {
        targetUpMid: string;
        uid: string;
        hasMedal: boolean;
        medalLevel: number;
        medalName: string;
        medalLighted: boolean | null;
        guardLevel: number;
        authoritative?: boolean;
      }) => {
        if (!draft.targetUpMid || !draft.uid) return;
        const key = `${draft.targetUpMid}:${draft.uid}`;
        const prev = medalMap.get(key);
        if (!draft.hasMedal && draft.authoritative) {
          medalMap.set(key, {
            key,
            upMid: draft.targetUpMid,
            uid: draft.uid,
            hasMedal: false,
            medalLevel: 0,
            medalName: "",
            medalLighted: false,
            guardLevel: 0,
            fetchedAt: now,
          });
          return;
        }
        const guardLevel = Math.max(prev?.guardLevel ?? 0, draft.guardLevel);
        const medalLevel = Math.max(prev?.medalLevel ?? 0, draft.medalLevel);
        const resolvedLighted: boolean | null =
          guardLevel > 0
            ? true
            : draft.medalLighted !== null
              ? draft.medalLighted
              : (prev?.medalLighted ?? null);
        medalMap.set(key, {
          key,
          upMid: draft.targetUpMid,
          uid: draft.uid,
          hasMedal: Boolean(draft.hasMedal || prev?.hasMedal),
          medalLevel,
          medalName: draft.medalName || prev?.medalName || "",
          medalLighted: resolvedLighted,
          guardLevel,
          fetchedAt: now,
        });
      };

      for (const dim of ["comments", "fansClub", "guards"] as const) {
        for (const u of incoming.dimensions[dim]?.users ?? []) {
          const hasClub =
            dim === "fansClub" ||
            dim === "guards" ||
            (u.medalLevel ?? 0) > 0 ||
            (u.guardLevel ?? 0) > 0;
          if (!hasClub) continue;
          const guardLevel = u.guardLevel ?? 0;
          const medalLighted: boolean | null =
            guardLevel > 0
              ? true
              : u.medalLighted === true
                ? true
                : u.medalLighted === false
                  ? false
                  : null;
          upsertMedalDraft({
            targetUpMid: upMid,
            uid: u.uid,
            hasMedal: true,
            medalLevel: u.medalLevel ?? 0,
            medalName: u.medalName || "",
            medalLighted,
            guardLevel,
          });
        }
      }

      for (const m of incoming.checkedMedals ?? []) {
        upsertMedalDraft({
          targetUpMid: upMid,
          uid: m.uid,
          hasMedal: m.hasMedal,
          medalLevel: m.medalLevel,
          medalName: m.medalName,
          medalLighted: m.medalLighted,
          guardLevel: m.guardLevel,
          authoritative: true,
        });
      }

      for (const em of incoming.extraMedals ?? []) {
        upsertMedalDraft({
          targetUpMid: em.upMid,
          uid: em.uid,
          hasMedal: em.hasMedal,
          medalLevel: em.medalLevel,
          medalName: em.medalName,
          medalLighted: em.medalLighted,
          guardLevel: em.guardLevel,
        });
      }

      if (medalMap.size > 0) {
        // 避免评论区/跨 UP 勋章的 medalLighted=null 覆盖本地已核验好的精确点亮态（true/false）
        const existingMedals = await idbGetMany<CachedUserMedal>(
          STORE_USER_MEDALS,
          Array.from(medalMap.keys()),
        );
        const toWrite: CachedUserMedal[] = [];
        for (const [k, nextRec] of medalMap.entries()) {
          const old = existingMedals.get(k);
          if (
            old &&
            isFresh(old.fetchedAt, now) &&
            nextRec.hasMedal &&
            nextRec.medalLighted === null &&
            old.hasMedal &&
            old.medalLighted !== null
          ) {
            toWrite.push({
              ...nextRec,
              medalLevel: Math.max(old.medalLevel, nextRec.medalLevel),
              guardLevel: Math.max(old.guardLevel, nextRec.guardLevel),
              medalName: nextRec.medalName || old.medalName,
              medalLighted: old.medalLighted,
            });
          } else {
            toWrite.push(nextRec);
          }
        }
        await idbPutBatch(STORE_USER_MEDALS, toWrite);
      }

      // 3. 将粉丝列表与精准核验的正负关注结果（含关注时间戳 mtime）批量落盘到 userRelations
      const relMap = new Map<string, CachedUserRelation>();
      for (const u of incoming.dimensions.followers?.users ?? []) {
        relMap.set(u.uid, {
          key: `${upMid}:${u.uid}`,
          upMid,
          uid: u.uid,
          followed: true,
          ...(u.actionTime ? { followTime: u.actionTime } : {}),
          fetchedAt: now,
        });
      }
      for (const r of incoming.checkedRelations ?? []) {
        relMap.set(r.uid, {
          key: `${upMid}:${r.uid}`,
          upMid,
          uid: r.uid,
          followed: r.followed,
          ...(r.followTime ? { followTime: r.followTime } : {}),
          fetchedAt: now,
        });
      }
      if (relMap.size > 0) {
        await idbPutBatch(STORE_USER_RELATIONS, Array.from(relMap.values()));
      }
    }

    // 4. 将评论区免费附带的账号 LV 等级与 bonusUserCards（如全局模式 UP 名片）智能合并沉淀到 userCards
    const cardDraftMap = new Map<
      string,
      {
        uid: string;
        level: number | null;
        following: number | null;
        follower: number | null;
        avatar?: string;
        uname?: string;
      }
    >();

    for (const u of incoming.dimensions.comments?.users ?? []) {
      if (typeof u.level === "number") {
        cardDraftMap.set(u.uid, {
          uid: u.uid,
          level: u.level,
          following: null,
          follower: null,
          avatar: u.avatar,
          uname: u.uname,
        });
      }
    }

    for (const bc of incoming.bonusUserCards ?? []) {
      if (!bc.uid) continue;
      const prev = cardDraftMap.get(bc.uid);
      cardDraftMap.set(bc.uid, {
        uid: bc.uid,
        level: bc.level !== null ? bc.level : (prev?.level ?? null),
        following:
          bc.following !== null ? bc.following : (prev?.following ?? null),
        follower: bc.follower !== null ? bc.follower : (prev?.follower ?? null),
        avatar: bc.avatar || prev?.avatar || "",
        uname: bc.uname || prev?.uname || "",
      });
    }

    if (cardDraftMap.size > 0) {
      await mergeCachedUserCardsBatch(Array.from(cardDraftMap.values()));
    }
  } catch {
    // 隐私模式 IndexedDB 不可用时静默降级为纯内存
  }
  return next;
}

/** 批量读取指定 UP 主下，一批 UID 的灯牌正负缓存（仅返回 24 小时内有效记录） */
export async function getCachedUserMedalsMap(
  upMid: string,
  uids: string[],
): Promise<Map<string, CachedUserMedal>> {
  const out = new Map<string, CachedUserMedal>();
  if (!upMid || uids.length === 0) return out;
  try {
    const keys = uids.map((uid) => `${upMid}:${uid}`);
    const raw = await idbGetMany<CachedUserMedal>(STORE_USER_MEDALS, keys);
    const now = Date.now();
    for (const rec of raw.values()) {
      if (isFresh(rec.fetchedAt, now)) {
        out.set(rec.uid, rec);
      }
    }
  } catch {
    // 忽略异常
  }
  return out;
}

/** 批量读取指定 UP 主下，一批 UID 的关注正负缓存（仅返回 24 小时内有效记录） */
export async function getCachedUserRelationsMap(
  upMid: string,
  uids: string[],
): Promise<Map<string, CachedUserRelation>> {
  const out = new Map<string, CachedUserRelation>();
  if (!upMid || uids.length === 0) return out;
  try {
    const keys = uids.map((uid) => `${upMid}:${uid}`);
    const raw = await idbGetMany<CachedUserRelation>(
      STORE_USER_RELATIONS,
      keys,
    );
    const now = Date.now();
    for (const rec of raw.values()) {
      if (isFresh(rec.fetchedAt, now)) {
        out.set(rec.uid, rec);
      }
    }
  } catch {
    // 忽略异常
  }
  return out;
}

/** 写入单条关注核验缓存（正负均缓存 24 小时） */
export async function saveCachedUserRelation(
  rec: CachedUserRelation,
): Promise<void> {
  try {
    await idbPut(STORE_USER_RELATIONS, rec);
  } catch {
    // 忽略存储受限
  }
}

/** 写入单条用户灯牌缓存（正负均缓存 24 小时） */
export async function saveCachedUserMedal(rec: CachedUserMedal): Promise<void> {
  try {
    await idbPut(STORE_USER_MEDALS, rec);
  } catch {
    // 忽略存储受限
  }
}

/** 批量智能合并跨 UP 主顺带勋章（不覆盖已有精确点亮状态） */
export async function mergeCachedUserMedalsBatch(
  medals: CachedUserMedal[],
): Promise<void> {
  if (medals.length === 0) return;
  try {
    const now = Date.now();
    const existing = await idbGetMany<CachedUserMedal>(
      STORE_USER_MEDALS,
      medals.map((m) => m.key),
    );
    const toWrite: CachedUserMedal[] = [];
    for (const nextRec of medals) {
      const old = existing.get(nextRec.key);
      if (
        old &&
        isFresh(old.fetchedAt, now) &&
        nextRec.hasMedal &&
        nextRec.medalLighted === null &&
        old.hasMedal &&
        old.medalLighted !== null
      ) {
        toWrite.push({
          ...nextRec,
          medalLevel: Math.max(old.medalLevel, nextRec.medalLevel),
          guardLevel: Math.max(old.guardLevel, nextRec.guardLevel),
          medalName: nextRec.medalName || old.medalName,
          medalLighted: old.medalLighted,
        });
      } else {
        toWrite.push(nextRec);
      }
    }
    await idbPutBatch(STORE_USER_MEDALS, toWrite);
  } catch {
    // 忽略存储受限
  }
}

/** 批量智能合并部分/完整用户名片字段（永不以 null 覆盖已缓存的 level/following/follower） */
export async function mergeCachedUserCardsBatch(
  drafts: Array<{
    uid: string;
    level?: number | null;
    following?: number | null;
    follower?: number | null;
    avatar?: string;
    uname?: string;
  }>,
): Promise<void> {
  if (drafts.length === 0) return;
  try {
    const now = Date.now();
    const existing = await idbGetMany<CachedUserCard>(
      STORE_USER_CARDS,
      drafts.map((d) => d.uid),
    );
    const toWrite: CachedUserCard[] = [];
    for (const d of drafts) {
      if (!d.uid) continue;
      const old = existing.get(d.uid);
      const oldFresh = old && isFresh(old.fetchedAt, now) ? old : null;
      toWrite.push({
        uid: d.uid,
        level:
          d.level !== undefined && d.level !== null
            ? d.level
            : (oldFresh?.level ?? null),
        following:
          d.following !== undefined && d.following !== null
            ? d.following
            : (oldFresh?.following ?? null),
        follower:
          d.follower !== undefined && d.follower !== null
            ? d.follower
            : (oldFresh?.follower ?? null),
        avatar: d.avatar || oldFresh?.avatar || "",
        uname: d.uname || oldFresh?.uname || "",
        fetchedAt: now,
      });
    }
    if (toWrite.length > 0) {
      await idbPutBatch(STORE_USER_CARDS, toWrite);
    }
  } catch {
    // 忽略存储受限
  }
}

/** 计算缓存剩余有效分钟数 */
export function getCacheRemainingMinutes(fetchedAt: number): number {
  const remainMs = Math.max(0, CACHE_TTL_MS - (Date.now() - fetchedAt));
  return Math.ceil(remainMs / 60_000);
}

/** 格式化缓存剩余有效期（≥ 60 分钟按「X 小时 Y 分钟」展示） */
export function formatCacheRemaining(fetchedAt: number): string {
  const totalMinutes = getCacheRemainingMinutes(fetchedAt);
  if (totalMinutes >= 60) {
    const hours = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    return mins > 0 ? `${hours} 小时 ${mins} 分钟` : `${hours} 小时`;
  }
  return `${totalMinutes} 分钟`;
}

/** 读取缓存的用户名片（24 小时有效） */
export async function getCachedUserCard(
  uid: string,
): Promise<CachedUserCard | null> {
  try {
    const rec = await idbGet<CachedUserCard>(STORE_USER_CARDS, uid);
    if (!rec || !isFresh(rec.fetchedAt)) return null;
    return rec;
  } catch {
    return null;
  }
}

export async function saveCachedUserCard(card: CachedUserCard): Promise<void> {
  try {
    await idbPut(STORE_USER_CARDS, card);
  } catch {
    // 忽略存储受限
  }
}

/** 读取缓存的用户近 5 条动态（24 小时有效） */
export async function getCachedUserDynamics(
  uid: string,
): Promise<CachedUserDynamics | null> {
  try {
    const rec = await idbGet<CachedUserDynamics>(STORE_USER_DYNAMICS, uid);
    if (!rec || !isFresh(rec.fetchedAt)) return null;
    return rec;
  } catch {
    return null;
  }
}

export async function saveCachedUserDynamics(
  rec: CachedUserDynamics,
): Promise<void> {
  try {
    await idbPut(STORE_USER_DYNAMICS, rec);
  } catch {
    // 忽略存储受限
  }
}

/** 清空全站全部 6 张本地缓存表 */
export async function clearAllLocalCache(): Promise<void> {
  try {
    const db = await openCacheDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(
        [
          STORE_DYNAMICS,
          STORE_UP_POOLS,
          STORE_USER_MEDALS,
          STORE_USER_RELATIONS,
          STORE_USER_CARDS,
          STORE_USER_DYNAMICS,
        ],
        "readwrite",
      );
      tx.objectStore(STORE_DYNAMICS).clear();
      tx.objectStore(STORE_UP_POOLS).clear();
      tx.objectStore(STORE_USER_MEDALS).clear();
      tx.objectStore(STORE_USER_RELATIONS).clear();
      tx.objectStore(STORE_USER_CARDS).clear();
      tx.objectStore(STORE_USER_DYNAMICS).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // 忽略清理异常
  }
}

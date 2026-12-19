/**
 * ============================================================================
 * 纯本地算法引擎：三模式目标解析（动态/视频/全局）、动态人数计算、纯转发抽奖判定、
 * 免去过滤、密码学公平洗牌与多模式演示数据
 * ============================================================================
 */
import type {
  BiliUserItem,
  CandidateProfile,
  CollectResponsePayload,
  ExemptedEntry,
  FetchDimension,
  FilterConfig,
  FilteredOutEntry,
  LotterySourceMode,
  RequirementSelection,
  UserRecentDynamicItem,
  WinnerCountRule,
} from "../types/lottery";

export interface ParsedVideoTarget {
  bvid?: string;
  aid?: string;
  cacheKey: string;
  displayLabel: string;
}

/** 将可选等级/门槛规范为正整数（空值、0 或非法值统一视为不限 null） */
export function normalizePositiveInt(
  value: number | null | undefined,
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const floored = Math.floor(value);
  return floored >= 1 ? floored : null;
}

/** 从纯数字 ID 或完整 B 站 Opus / 动态 URL 中提取 15~22 位动态 ID */
export function extractOpusId(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^\d{15,22}$/.test(trimmed)) {
    return trimmed;
  }

  try {
    const withScheme = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = parsed.hostname.toLowerCase();
    if (host !== "bilibili.com" && !host.endsWith(".bilibili.com")) {
      return null;
    }
    const pathMatch = parsed.pathname.match(
      /(?:^\/opus\/|^\/dynamic\/|^\/)(\d{15,22})(?:\/|$)/i,
    );
    if (pathMatch) {
      return pathMatch[1];
    }
  } catch {
    // 尝试兜底正则
  }

  const fallbackMatch = trimmed.match(/\/(?:opus|dynamic)\/(\d{15,22})/i);
  return fallbackMatch ? fallbackMatch[1] : null;
}

/** 从 BV 号、av 号或完整 B 站视频链接中提取视频目标标识 */
export function extractVideoTarget(rawInput: string): ParsedVideoTarget | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // 1. 优先匹配 BV 号（区分大小写，BV1 + 9 位 Base58 字符，共 12 位）
  const bvMatch = trimmed.match(/\b(BV1[0-9A-Za-z]{9})\b/);
  if (bvMatch) {
    const bvid = bvMatch[1];
    return {
      bvid,
      cacheKey: `video:${bvid}`,
      displayLabel: bvid,
    };
  }

  // 2. 匹配 av 号（如 av1xxxx1 或 /video/av1xxxx1）
  const avMatch = trimmed.match(/(?:^|\/|\b)av(\d{1,12})\b/i);
  if (avMatch) {
    const aid = avMatch[1];
    return {
      aid,
      cacheKey: `video:av${aid}`,
      displayLabel: `av${aid}`,
    };
  }

  return null;
}

/** 从纯数字 UID 或 B 站 UP 主个人空间链接中提取 UID */
export function extractUpUid(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^\d{1,15}$/.test(trimmed)) {
    return trimmed;
  }

  const uidPrefix = trimmed.match(/^uid[:：\s]*(\d{1,15})$/i);
  if (uidPrefix) {
    return uidPrefix[1];
  }

  try {
    const withScheme = /^https?:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
    const parsed = new URL(withScheme);
    const host = parsed.hostname.toLowerCase();
    if (host === "space.bilibili.com" || host === "m.bilibili.com") {
      const m = parsed.pathname.match(/(?:^\/space\/|^\/)(\d{1,15})(?:\/|$)/);
      if (m) return m[1];
    }
  } catch {
    // 尝试兜底正则
  }

  const spaceMatch = trimmed.match(/space\.bilibili\.com\/(\d{1,15})/i);
  return spaceMatch ? spaceMatch[1] : null;
}

/** 计算最终抽选人数（支持固定人数与按有效池人数动态比例调整，如每 200 人 +1 -> 1000 人抽 5 人） */
export function computeWinnerCount(
  validPoolSize: number,
  rule: WinnerCountRule,
): number {
  if (validPoolSize <= 0) return 0;

  if (rule.mode === "fixed") {
    const desired = Math.max(1, Math.floor(rule.fixedCount || 1));
    return Math.min(validPoolSize, desired);
  }

  const step = Math.max(1, Math.floor(rule.ratioStep || 200));
  const add = Math.max(1, Math.floor(rule.ratioAdd || 1));
  const minVal = Math.max(1, Math.floor(rule.ratioMin || 1));
  const maxVal = Math.max(0, Math.floor(rule.ratioMax || 0));

  let computed = Math.floor(validPoolSize / step) * add;
  if (computed < minVal) computed = minVal;
  if (maxVal > 0 && computed > maxVal) computed = maxVal;
  return Math.min(validPoolSize, computed);
}

/** 转发抽奖高频特征词（严格覆盖 B 站官抽、自发动态转发抽奖话术） */
const LOTTERY_KEYWORDS_RE =
  /抽奖|互动抽奖|转发抽奖|关注.*转发|转发.*关注|抽[一二三四五六七八九十\d]+[位名个人份套]|送出|福利|欧皇|中奖|开奖|拉低中奖率|分母|重在参与|转抽|抽个|蹭欧气|许愿/i;

/** 判断单条动态是否为“转发他人抽奖动态”（用户自己原创发的抽奖动态，以及转发自己发的动态均直接排除） */
export function isLotteryRepostDynamic(item: UserRecentDynamicItem): boolean {
  if (!item.isForward || item.isSelfForward) return false;
  if (item.hasOfficialLottery) return true;
  const combined = `${item.text} ${item.origText}`;
  return LOTTERY_KEYWORDS_RE.test(combined);
}

/** 判断用户最近最多 5 条动态是否全部为转发抽奖（无公开动态时不误杀） */
export function isPureLotteryAccount(items: UserRecentDynamicItem[]): boolean {
  const recent = items.slice(0, 5);
  if (recent.length === 0) return false;
  return recent.every((d) => isLotteryRepostDynamic(d));
}

/** 判断是否启用了至少一项本机过滤规则 */
export function hasActiveLocalFilters(filters: FilterConfig): boolean {
  return Boolean(
    filters.excludePureLotteryReposts ||
    filters.enableMinLevel ||
    filters.enableFollowingLimit ||
    filters.enableFollowerLimit,
  );
}

/** 根据当前抽选模式，将已选参与要求转为有效维度数组（勾选舰长时自动忽略粉丝团） */
export function getRequiredDimensions(
  req: RequirementSelection,
  mode: LotterySourceMode = "dynamic",
): FetchDimension[] {
  const dims: FetchDimension[] = [];
  if (mode === "dynamic") {
    if (req.comments) dims.push("comments");
    if (req.reposts) dims.push("reposts");
    if (req.likes) dims.push("likes");
    if (req.followers) dims.push("followers");
  } else if (mode === "video") {
    if (req.comments) dims.push("comments");
    if (req.danmaku) dims.push("danmaku");
    if (req.reposts) dims.push("reposts");
    if (req.likes) dims.push("likes");
    if (req.followers) dims.push("followers");
  } else {
    // 全局抽选：仅支持 舰长 / 粉丝团 / 粉丝（关注 UP 主）
    if (req.followers) dims.push("followers");
  }

  if (req.guards) {
    dims.push("guards");
  } else if (req.fansClub) {
    dims.push("fansClub");
  }
  return dims;
}

/** 计算过滤免去条件额外需要采集的身份维度（仅在启用过滤规则时生效；勾选舰长时自动忽略粉丝团） */
export function getExemptionDimensions(
  filters: FilterConfig,
): FetchDimension[] {
  if (!hasActiveLocalFilters(filters)) return [];
  if (filters.exemptGuards) return ["guards"];
  if (filters.exemptFansClub) return ["fansClub"];
  return [];
}

/** 计算本次任务需要拉取/缓存的全部维度（参与要求 ∪ 过滤免去维度） */
export function getAllNeededDimensions(
  req: RequirementSelection,
  filters: FilterConfig,
  mode: LotterySourceMode = "dynamic",
): FetchDimension[] {
  const set = new Set<FetchDimension>([
    ...getRequiredDimensions(req, mode),
    ...getExemptionDimensions(filters),
  ]);
  return Array.from(set);
}

/** 判断候选人是否命中「过滤免去条件」，命中则返回可读的豁免说明（粉丝团灯牌无论熄灭与否均有效） */
export function getFilterExemptionReason(
  user: CandidateProfile,
  filters: FilterConfig,
): string | null {
  if (!hasActiveLocalFilters(filters)) return null;

  if (filters.exemptGuards) {
    if (user.guardLevel > 0) {
      const title =
        user.guardLevel === 1
          ? "总督"
          : user.guardLevel === 2
            ? "提督"
            : "舰长";
      return `大航海${title}免去过滤`;
    }
    return null;
  }

  if (filters.exemptFansClub) {
    const minLv = normalizePositiveInt(filters.exemptFansClubMinLevel);
    const hasClub = Boolean(
      user.inFansClub || user.medalLevel > 0 || user.guardLevel > 0,
    );
    const isLighted = Boolean(
      user.medalLighted === true || user.guardLevel > 0,
    );
    if (filters.exemptFansClubRequireLighted && !isLighted) {
      return null;
    }
    const litPrefix = filters.exemptFansClubRequireLighted ? "已点亮" : "";
    if (minLv === null) {
      if (hasClub) {
        return user.medalLevel > 0
          ? `${litPrefix}粉丝团 LV.${user.medalLevel} 免去过滤`
          : `${litPrefix}粉丝团成员免去过滤`;
      }
    } else if (user.medalLevel >= minLv) {
      return `${litPrefix}粉丝团 LV.${user.medalLevel} ≥ ${minLv} 免去过滤`;
    }
  }

  return null;
}

/**
 * 密码学安全无偏随机整数 [0, maxExclusive)
 * 采用拒绝采样消除模运算偏差，确保每位候选人中奖概率严格相等
 */
export function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const range = 0x100000000;
  const limit = range - (range % maxExclusive);
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return val % maxExclusive;
}

/** 密码学安全 Fisher-Yates 洗牌并返回前 count 个不重复条目 */
export function secureSample<T>(list: readonly T[], count: number): T[] {
  const copy = [...list];
  const n = copy.length;
  const target = Math.min(Math.max(0, count), n);
  for (let i = 0; i < target; i++) {
    const j = i + secureRandomInt(n - i);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy.slice(0, target);
}

/** 将多维度拉取结果按“多选交集”规则合并成候选人清单（支持粉丝团最低等级/点亮状态、关注满 N 天与 UP 主本人直通规则） */
export function buildIntersectionPool(
  payload: CollectResponsePayload,
  requiredDims: FetchDimension[],
  options?: {
    fansClubMinLevel?: number | null;
    fansClubRequireLighted?: boolean;
    followersMinDays?: number | null;
    /** 默认 false（忽略 UP 主自己）；勾选 true 后若符合除关注外的参与要求则直通入池 */
    includeUpOwner?: boolean;
  },
): CandidateProfile[] {
  if (requiredDims.length === 0) return [];

  const upMid = String(payload.detail.upMid || "").trim();
  const includeUpOwner = Boolean(options?.includeUpOwner);

  // 预先为所有已拉取维度构建 O(1) 查询表，避免大数据量合并时出现 O(N²) 扫描
  const allDimsOrder: readonly FetchDimension[] = [
    "comments",
    "danmaku",
    "guards",
    "fansClub",
    "reposts",
    "likes",
    "followers",
  ];
  const allDimMaps = new Map<FetchDimension, Map<string, BiliUserItem>>();
  for (const dim of allDimsOrder) {
    const m = new Map<string, BiliUserItem>();
    const list = payload.dimensions[dim]?.users ?? [];
    for (const u of list) {
      m.set(u.uid, u);
    }
    allDimMaps.set(dim, m);
  }

  // 若同时拉取了评论或舰长，利用自带的 fans_detail / guard 信息增强粉丝团与舰长集合
  const requiredDimSet = new Set(requiredDims);
  const uidMaps = new Map<FetchDimension, Map<string, BiliUserItem>>();
  for (const dim of requiredDims) {
    uidMaps.set(dim, new Map(allDimMaps.get(dim) ?? []));
  }

  const commentUsers = payload.dimensions.comments?.users ?? [];
  const guardUsers = payload.dimensions.guards?.users ?? [];

  if (uidMaps.has("fansClub")) {
    const clubMap = uidMaps.get("fansClub")!;
    for (const u of commentUsers) {
      if ((u.medalLevel ?? 0) > 0 && !clubMap.has(u.uid)) {
        clubMap.set(u.uid, u);
      }
    }
    for (const u of guardUsers) {
      if (!clubMap.has(u.uid)) {
        clubMap.set(u.uid, u);
      }
    }
  }
  if (uidMaps.has("guards")) {
    const guardMap = uidMaps.get("guards")!;
    for (const u of commentUsers) {
      if ((u.guardLevel ?? 0) > 0 && !guardMap.has(u.uid)) {
        guardMap.set(u.uid, u);
      }
    }
  }

  const minFansClubLevel = normalizePositiveInt(options?.fansClubMinLevel);
  const minFollowDays = normalizePositiveInt(options?.followersMinDays);
  const nowSec = Math.floor(Date.now() / 1000);
  const merged: CandidateProfile[] = [];

  /** 从全部可用维度中汇总某位候选人的基础画像 */
  const collectUserFields = (uid: string) => {
    let uname = "";
    let avatar = "";
    let level: number | null = null;
    let guardLevel = 0;
    let medalLevel = 0;
    let medalName = "";
    let medalLighted: boolean | undefined = undefined;
    let commentText = "";
    const badges: FetchDimension[] = [];

    for (const dim of allDimsOrder) {
      const entry = uidMaps.get(dim)?.get(uid) ?? allDimMaps.get(dim)?.get(uid);
      if (!entry) continue;
      if (requiredDimSet.has(dim)) badges.push(dim);
      if (!uname || uname.startsWith("UID_")) uname = entry.uname;
      if (!avatar && entry.avatar) avatar = entry.avatar;
      if (level === null && typeof entry.level === "number")
        level = entry.level;
      if ((entry.guardLevel ?? 0) > 0 && guardLevel === 0) {
        guardLevel = entry.guardLevel ?? 0;
      }
      if ((entry.medalLevel ?? 0) > medalLevel) {
        medalLevel = entry.medalLevel ?? 0;
        medalName = entry.medalName || medalName;
      }
      if (entry.medalLighted === true) {
        medalLighted = true;
      } else if (entry.medalLighted === false && medalLighted === undefined) {
        medalLighted = false;
      }
      if (!commentText && entry.commentText) commentText = entry.commentText;
    }

    if (guardLevel > 0) {
      medalLighted = true;
    }

    const inFansClub = Boolean(
      allDimMaps.get("fansClub")?.has(uid) || medalLevel > 0 || guardLevel > 0,
    );

    const followerEntry =
      uidMaps.get("followers")?.get(uid) ??
      allDimMaps.get("followers")?.get(uid);
    const followTime =
      typeof followerEntry?.actionTime === "number" &&
      followerEntry.actionTime > 0
        ? followerEntry.actionTime
        : null;

    return {
      uname,
      avatar,
      level,
      guardLevel,
      medalLevel,
      medalName,
      medalLighted,
      commentText,
      badges,
      inFansClub,
      followTime,
    };
  };

  // 以人数最少的维度作为种子求交集，提升效率
  const sortedDims = [...requiredDims].sort(
    (a, b) => (uidMaps.get(a)?.size ?? 0) - (uidMaps.get(b)?.size ?? 0),
  );
  const seedDim = sortedDims[0];
  const seedMap = uidMaps.get(seedDim);

  if (seedMap) {
    for (const uid of seedMap.keys()) {
      // UP 主本人由下方专属分支统一处理（默认忽略；勾选时忽略关注且直通）
      if (upMid && uid === upMid) continue;

      let matchedAll = true;
      for (let i = 1; i < sortedDims.length; i++) {
        if (!uidMaps.get(sortedDims[i])?.has(uid)) {
          matchedAll = false;
          break;
        }
      }
      if (!matchedAll) continue;

      const fields = collectUserFields(uid);

      // 若抽选要求勾选了「关注 UP 主」并设置了关注满 N 天，按 mtime 时间戳校验
      if (requiredDimSet.has("followers") && minFollowDays !== null) {
        if (
          !fields.followTime ||
          nowSec - fields.followTime < minFollowDays * 86400
        ) {
          continue;
        }
      }

      // 若抽选要求勾选了「粉丝团」并设置了最低等级或要求灯牌点亮，执行对应校验
      if (requiredDimSet.has("fansClub")) {
        if (minFansClubLevel !== null && fields.medalLevel < minFansClubLevel) {
          continue;
        }
        if (options?.fansClubRequireLighted && fields.medalLighted !== true) {
          continue;
        }
      }

      merged.push({
        uid,
        uname: fields.uname || `UID_${uid}`,
        avatar: fields.avatar,
        level: fields.level,
        following: null,
        follower: null,
        guardLevel: fields.guardLevel,
        medalLevel: fields.medalLevel,
        medalName: fields.medalName,
        inFansClub: fields.inFansClub,
        medalLighted: fields.medalLighted,
        followTime: fields.followTime,
        commentText: fields.commentText,
        badges: fields.badges,
      });
    }
  }

  // 若用户勾选了「允许 UP 主自己参与抽选」：忽略关注（自己不能关注自己），仅校验其余已选参与要求
  if (includeUpOwner && upMid) {
    const ownerRequiredDims = requiredDims.filter((d) => d !== "followers");
    const ownerMatchedNonFollowDims = ownerRequiredDims.every((dim) =>
      uidMaps.get(dim)?.has(upMid),
    );
    if (ownerMatchedNonFollowDims) {
      const fields = collectUserFields(upMid);
      let meetsOwnerMedal = true;
      if (requiredDimSet.has("fansClub")) {
        if (minFansClubLevel !== null && fields.medalLevel < minFansClubLevel) {
          meetsOwnerMedal = false;
        }
        if (options?.fansClubRequireLighted && fields.medalLighted !== true) {
          meetsOwnerMedal = false;
        }
      }
      if (meetsOwnerMedal) {
        merged.unshift({
          uid: upMid,
          uname: fields.uname || payload.detail.upName || `UID_${upMid}`,
          avatar: fields.avatar || payload.detail.upAvatar || "",
          level: fields.level,
          following: null,
          follower: null,
          guardLevel: fields.guardLevel,
          medalLevel: fields.medalLevel,
          medalName: fields.medalName,
          inFansClub: fields.inFansClub,
          medalLighted: fields.medalLighted,
          followTime: null,
          commentText: fields.commentText,
          badges: fields.badges,
          isUpOwnerSelf: true,
        });
      }
    }
  }

  return merged;
}

/** 在本地执行过滤条件与免去条件，拆分“通过池”、“免去保护名单”与“被筛掉清单（附详细理由）” */
export function applyLocalFilters(
  candidates: CandidateProfile[],
  filters: FilterConfig,
): {
  passed: CandidateProfile[];
  filteredOut: FilteredOutEntry[];
  exempted: ExemptedEntry[];
} {
  const passed: CandidateProfile[] = [];
  const filteredOut: FilteredOutEntry[] = [];
  const exempted: ExemptedEntry[] = [];

  for (const user of candidates) {
    // UP 主自己（用户主动勾选允许参与时）不经过过滤条件与免去规则，直接入池
    if (user.isUpOwnerSelf) {
      passed.push(user);
      continue;
    }

    // 优先检查过滤免去条件（舰长 / 粉丝团及等级 >= N）：命中即直接保留
    const exemptReason = getFilterExemptionReason(user, filters);
    if (exemptReason) {
      const keptUser: CandidateProfile = { ...user, exemptReason };
      passed.push(keptUser);
      exempted.push({ user: keptUser, reason: exemptReason });
      continue;
    }

    const reasons: string[] = [];

    if (filters.enableMinLevel && user.level !== null) {
      if (user.level < filters.minLevel) {
        reasons.push(`等级 LV.${user.level} < LV.${filters.minLevel}`);
      }
    }

    if (filters.enableFollowingLimit && user.following !== null) {
      if (
        filters.minFollowing !== null &&
        user.following < filters.minFollowing
      ) {
        reasons.push(`关注数 ${user.following} < ${filters.minFollowing}`);
      }
      if (
        filters.maxFollowing !== null &&
        user.following > filters.maxFollowing
      ) {
        reasons.push(`关注数 ${user.following} > ${filters.maxFollowing}`);
      }
    }

    if (filters.enableFollowerLimit && user.follower !== null) {
      if (filters.minFollower !== null && user.follower < filters.minFollower) {
        reasons.push(`粉丝数 ${user.follower} < ${filters.minFollower}`);
      }
      if (filters.maxFollower !== null && user.follower > filters.maxFollower) {
        reasons.push(`粉丝数 ${user.follower} > ${filters.maxFollower}`);
      }
    }

    if (filters.excludePureLotteryReposts && user.isAllLotteryRepost === true) {
      reasons.push("近 5 条动态全为转发抽奖");
    }

    if (reasons.length > 0) {
      filteredOut.push({ user, reasons });
    } else {
      passed.push(user);
    }
  }

  return { passed, filteredOut, exempted };
}

/** 生成一组高仿真本地演示数据（适配动态 / 视频 / 全局三种抽选模式，共 120 位模拟参与者） */
export function buildDemoDataset(
  mode: LotterySourceMode = "dynamic",
  targetId?: string,
): {
  payload: CollectResponsePayload;
  candidates: CandidateProfile[];
} {
  const safeTargetId =
    targetId ||
    (mode === "video"
      ? "BV1xxxxxxxxx"
      : mode === "global"
        ? "1xxxx1"
        : "1xxxxxx1");

  const normalNames = [
    "奶糖布丁喵",
    "星野光咲",
    "芝士脆波波",
    "雾岛听雨",
    "橘子汽水冰",
    "蓝莓松饼君",
    "夜空观测员",
    "软绵绵云朵",
    "薄荷苏打猫",
    "白桃乌龙茶",
    "雪见大福团",
    "焦糖玛奇朵",
    "月光咖啡馆",
    "樱花麻薯酱",
    "海盐冰淇淋",
    "草莓大福喵",
    "青柠气泡水",
    "奶油小方包",
    "抹茶千层卷",
    "栗子蒙布朗",
    "幸运锦鲤喵",
    "星尘流浪记",
    "风铃草之夏",
    "可可豆脆脆",
    "蜜瓜奶昔猫",
    "落日橘子海",
    "极光旅人",
    "云端折纸鹤",
    "琥珀糖霜",
    "琉璃月下猫",
    "冰美式不加糖",
    "松果收藏家",
    "柚子蜂蜜茶",
    "晚风吹麦浪",
    "银河投递员",
    "奶盖波霸喵",
    "小熊软糖铺",
    "云朵棉花糖",
    "霜降白露君",
    "柠檬汽水糖",
    "繁星放映厅",
    "半糖芋泥波",
    "猫耳耳机娘",
    "初雪红豆汤",
    "暖阳橘猫酱",
    "深海鲸落蓝",
    "朝露青提冰",
    "焦糖可丽饼",
    "月见团子君",
    "折耳布偶喵",
    "夏日花火祭",
    "微风拂竹林",
    "芝士厚蛋烧",
    "椰青冰拿铁",
    "青苹果乐园",
    "甜筒脆皮猫",
    "星轨记录仪",
    "薄雾晨光里",
    "草莓奶冻卷",
    "枫叶书签酱",
    "晴空纸飞机",
    "肉桂苹果派",
    "白昼流星雨",
    "桃气气泡饮",
    "蓝风铃小筑",
    "黑糖珍珠喵",
    "云端织梦师",
    "晚樱花瓣雨",
    "海风明信片",
    "可露丽甜点",
    "星河漫游者",
    "桂花酒酿圆",
    "奶油泡芙君",
    "银杏落叶季",
    "冰镇西瓜汁",
    "月色小夜曲",
    "焦糖吐司猫",
    "蓝莓芝士塔",
    "萤火夏夜风",
    "椰丝小方糕",
    "晴天娃娃酱",
    "茉莉奶绿冰",
    "星屑拾荒者",
    "红丝绒蛋糕",
    "山茶花开时",
    "橘猫晒太阳",
    "苏打水泡泡",
    "云间白鹭飞",
    "香草冰淇淋",
    "秋日栗子糕",
    "暮色温柔猫",
    "抹茶红豆冰",
    "彩虹糖果屋",
    "松露巧克力",
    "海盐芝士卷",
    "微醺梅子酒",
    "星光小火车",
    "冬日热可可",
    "糯米糍团子",
    "铃兰花语喵",
    "清风徐来君",
    "蜂蜜厚多士",
  ];

  const filterDemoNames = [
    "纯转发抽奖机器人01",
    "欧皇分母号233",
    "抽奖专业户99",
    "天天转发抽大奖",
    "万年中奖绝缘体",
    "狂关薅羊毛小号02",
    "纯转抽奖分母君",
    "全自动转发机器",
    "每天一转求欧气",
    "小透明一号",
    "新注册小号07",
    "纯抽奖打卡机",
    "分母专业户08",
    "转发抽奖专用号",
    "蹲奖小分队11",
    "抽奖必中许愿号",
    "薅羊毛冲冲冲",
    "零互动小透明",
  ];

  const allNames = [...normalNames, ...filterDemoNames];
  const normalCount = normalNames.length;
  const now = Date.now();
  const nowSec = Math.floor(now / 1000);

  // 演示免去条件账号索引：2 位舰长 + 4 位粉丝团成员（同时触发默认过滤规则，便于展示「免去保留」效果）
  const exemptDemoSet = new Set([10, 11, 20, 25, 30, 35]);

  const candidates: CandidateProfile[] = allNames.map((uname, idx) => {
    const uid = `1xxxxx${String(idx + 1).padStart(3, "0")}`;
    const isFilterBot = idx >= normalCount;
    const isExemptDemo = exemptDemoSet.has(idx);

    // 12 位大航海：2 位总督 + 3 位提督 + 7 位舰长
    const guardLevel = idx < 2 ? 1 : idx < 5 ? 2 : idx < 12 ? 3 : 0;

    // 共 60 位拥有粉丝牌（12 位大航海 + 48 位普通粉丝团，等级覆盖 LV.2 ~ LV.30）
    const medalLevel =
      guardLevel === 1
        ? 28 + (idx % 3)
        : guardLevel === 2
          ? 22 + (idx % 5)
          : guardLevel === 3
            ? 16 + (idx % 6)
            : idx < 60
              ? 2 + ((idx * 5) % 21)
              : 0;

    // 账号等级：纯抽奖/小号偏低（LV.1~2），常规用户 LV.3~6
    const level = isFilterBot
      ? (idx % 2) + 1
      : isExemptDemo
        ? 2
        : 3 + (idx % 4);

    // 关注数 / 粉丝数：纯抽奖/狂关号触发上下限，常规用户健康分布
    const following = isFilterBot
      ? 1850 + (idx - normalCount) * 75
      : 35 + ((idx * 29) % 480);
    const follower = isFilterBot ? idx % 3 : 10 + ((idx * 47) % 1280);

    // 模拟多样化的关注时长（2 天 ~ 450 天），方便体验 ≥7 / ≥30 / ≥90 / ≥365 天筛选
    let demoFollowDays: number;
    if (guardLevel === 1) {
      demoFollowDays = 380 + idx * 35;
    } else if (guardLevel === 2) {
      demoFollowDays = 260 + idx * 24;
    } else if (guardLevel === 3) {
      demoFollowDays = 130 + idx * 14;
    } else if (isFilterBot) {
      demoFollowDays = 2 + ((idx * 3) % 12);
    } else if (idx % 9 === 0) {
      demoFollowDays = 370 + (idx % 80);
    } else if (idx % 4 === 0) {
      demoFollowDays = 95 + ((idx * 13) % 180);
    } else if (idx % 3 === 0) {
      demoFollowDays = 32 + ((idx * 7) % 58);
    } else {
      demoFollowDays = 4 + ((idx * 11) % 34);
    }
    const followTime = nowSec - demoFollowDays * 86400;

    // 大航海默认点亮；普通粉丝团约 2/3 点亮、1/3 熄灭（含部分免去演示账号），便于直观对比点亮开关
    const medalLighted =
      guardLevel > 0
        ? true
        : medalLevel > 0
          ? idx % 3 !== 0 && idx !== 25 && idx !== 35
          : undefined;

    return {
      uid,
      uname,
      avatar: "",
      level,
      following,
      follower,
      guardLevel,
      medalLevel,
      medalName: medalLevel > 0 ? "酪灰喵" : "",
      inFansClub: medalLevel > 0 || guardLevel > 0,
      medalLighted,
      followTime,
      commentText: isFilterBot
        ? "拉低中奖率冲冲冲！"
        : mode === "video"
          ? "视频太用心了！弹幕打卡 + 评论蹭欧气喵~"
          : "好耶！祝 UP 主越来越好，来蹭蹭欧气喵~",
      badges:
        mode === "global"
          ? ["followers"]
          : mode === "video"
            ? ["comments", "danmaku", "reposts", "likes", "followers"]
            : ["comments", "reposts", "likes", "followers"],
      isAllLotteryRepost: isFilterBot || isExemptDemo,
    };
  });

  const userItems: BiliUserItem[] = candidates.map((c) => ({
    uid: c.uid,
    uname: c.uname,
    avatar: c.avatar,
    level: c.level ?? undefined,
    guardLevel: c.guardLevel,
    medalLevel: c.medalLevel,
    medalName: c.medalName,
    medalLighted: c.medalLighted,
    actionTime: c.followTime ?? undefined,
    commentText: c.commentText,
  }));

  const modeTitle =
    mode === "video"
      ? "【演示视频】百万像素猫猫特效制作全流程（视频评论/弹幕/转发/点赞抽奖）"
      : mode === "global"
        ? "全局抽选 · 演示粉丝池（针对全站大航海 / 粉丝团 / 关注粉丝直接开抽）"
        : "【猫猫互动福利】感谢大家一直以来的陪伴！关注 + 转发本条动态，揪几位幸运小伙伴送出神秘周边礼盒喵~";

  const cacheKey =
    mode === "video"
      ? `video:${safeTargetId}`
      : mode === "global"
        ? `global:${safeTargetId}`
        : `dynamic:${safeTargetId}`;

  const demoUpMid = mode === "global" ? safeTargetId : "1xxxx1";
  const ownerSelfItem: BiliUserItem = {
    uid: demoUpMid,
    uname: "酪灰（UP 主本人）",
    avatar: "",
    level: 6,
    guardLevel: 0,
    medalLevel: 0,
    medalName: "",
    commentText: "谢谢大家支持！UP 主自己也来凑个热闹喵~",
  };
  const interactionItemsWithOwner: BiliUserItem[] = [
    ownerSelfItem,
    ...userItems,
  ];

  const payload: CollectResponsePayload = {
    opusId: cacheKey,
    fetchedAt: now,
    detail: {
      sourceType: mode,
      targetKey: cacheKey,
      opusId: mode === "dynamic" ? safeTargetId : cacheKey,
      bvid: mode === "video" ? safeTargetId : undefined,
      upMid: demoUpMid,
      upName:
        mode === "video"
          ? "酪灰 · 演示视频"
          : mode === "global"
            ? "酪灰 · 全局粉丝池"
            : "酪灰 · 演示动态",
      upAvatar: "",
      roomId: null,
      commentOid: safeTargetId,
      commentType: mode === "video" ? 1 : 11,
      textSnippet: modeTitle,
      publishTime: nowSec - 86400,
      stats: {
        commentCount: interactionItemsWithOwner.length,
        forwardCount: interactionItemsWithOwner.length,
        likeCount: interactionItemsWithOwner.length + 36,
        danmakuCount:
          mode === "video" ? interactionItemsWithOwner.length : undefined,
        followerCount: mode === "global" ? 12800 : undefined,
      },
      isCookieOwnerUp: true,
    },
    dimensions: {
      comments: {
        users: interactionItemsWithOwner,
        fetchedAt: now,
        truncated: false,
      },
      danmaku: {
        users: interactionItemsWithOwner,
        fetchedAt: now,
        truncated: false,
      },
      reposts: {
        users: interactionItemsWithOwner,
        fetchedAt: now,
        truncated: false,
      },
      likes: {
        users: interactionItemsWithOwner,
        fetchedAt: now,
        truncated: false,
      },
      followers: { users: userItems, fetchedAt: now, truncated: false },
      guards: {
        users: userItems.filter((u) => (u.guardLevel ?? 0) > 0),
        fetchedAt: now,
        truncated: false,
      },
      fansClub: {
        users: userItems.filter(
          (u) => (u.medalLevel ?? 0) > 0 || (u.guardLevel ?? 0) > 0,
        ),
        fetchedAt: now,
        truncated: false,
      },
    },
    warnings: [
      `当前为本地演示模式（${mode === "video" ? "视频抽选" : mode === "global" ? "全局抽选" : "动态抽选"} · ${candidates.length} 位模拟参与者，含总督/提督/舰长、点亮与熄灭粉丝团、不同关注时长及待过滤账号）。`,
    ],
  };

  return { payload, candidates };
}

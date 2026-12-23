/**
 * ============================================================================
 * 猫猫 B 站动态抽奖助手 · 前端核心领域模型与安全签名桥接类型定义
 * ============================================================================
 */
import type { SignedBridgeEnvelope } from "../utils/bridge-signer";

/** 抽选来源模式：动态抽选 / 视频抽选 / 全局抽选（按 UP 主身份圈） */
export type LotterySourceMode = "dynamic" | "video" | "global";

export type FetchDimension =
  | "comments"
  | "danmaku"
  | "reposts"
  | "likes"
  | "followers"
  | "guards"
  | "fansClub";

/** 本机直连鉴权模式：浏览器无感登录态 / 手动粘贴 Cookie / 无 Cookie 游客 */
export type LocalAuthMode = "browser" | "manual" | "guest";

export interface LocalAuthConfig {
  mode: LocalAuthMode;
  manualCookie?: string;
}

/** 本机检测到的 B 站账号公开状态（绝不暴露原始 Cookie 字段） */
export interface BiliAuthStatus {
  isLogin: boolean;
  uid: string;
  uname: string;
  face: string;
  level: number;
}

export interface DynamicMeta {
  /** 抽选目标来源类型（缺省兼容历史缓存视为 dynamic） */
  sourceType?: LotterySourceMode;
  /** 本地缓存与展示统一键（dynamic:xxx / video:BVxxx / global:uid） */
  targetKey?: string;
  opusId: string;
  bvid?: string;
  aid?: string;
  linkedDynamicId?: string;
  upMid: string;
  upName: string;
  upAvatar: string;
  roomId: number | null;
  commentOid: string;
  commentType: number;
  textSnippet: string;
  publishTime: number | null;
  stats: {
    commentCount: number;
    forwardCount: number;
    likeCount: number;
    danmakuCount?: number;
    followerCount?: number;
  };
  isCookieOwnerUp: boolean;
}

export interface BiliUserItem {
  uid: string;
  uname: string;
  avatar: string;
  level?: number;
  guardLevel?: number;
  medalLevel?: number;
  medalName?: string;
  /** 粉丝团灯牌是否处于点亮状态（true=已点亮，false=已熄灭，undefined=接口未提供） */
  medalLighted?: boolean;
  commentText?: string;
  actionTime?: number;
}

export interface DimensionResult {
  users: BiliUserItem[];
  fetchedAt: number;
  truncated: boolean;
  totalReported?: number;
  warning?: string;
  /** 标记该维度仅针对当次候选人子集增量核验（例如快速通道关注核验），不覆盖全量 UP 主共享池 */
  partialCandidateScoped?: boolean;
}

/** 单个候选人在指定 UP 主处的灯牌查询结论（同时缓存“有几级+是否点亮”与“明确没有灯牌”） */
export interface CachedUserMedal {
  key: string; // `${upMid}:${uid}`
  upMid: string;
  uid: string;
  hasMedal: boolean;
  medalLevel: number;
  medalName: string;
  /** true=已点亮，false=已熄灭，null=已知拥有该等级灯牌但尚未核验是否点亮（如评论区 fans_detail / 跨 UP 勋章墙） */
  medalLighted: boolean | null;
  guardLevel: number;
  fetchedAt: number;
}

/** 单个候选人对指定 UP 主的关注核验结论（同时缓存“已关注 + 关注时间戳”与“未关注”） */
export interface CachedUserRelation {
  key: string; // `${upMid}:${uid}`
  upMid: string;
  uid: string;
  followed: boolean;
  /** 关注时间（Unix 秒级时间戳 mtime，用于「关注满 N 天」判断） */
  followTime?: number;
  fetchedAt: number;
}

export interface CollectResponsePayload {
  /** 缓存主键（dynamic:<opusId> / video:<bvid> / global:<upMid>） */
  opusId: string;
  fetchedAt: number;
  detail: DynamicMeta;
  dimensions: Partial<Record<FetchDimension, DimensionResult>>;
  warnings: string[];
  /** 本次 MedalWall 补查得到的灯牌正负记录（含明确没有灯牌的用户，写入本地 24 小时缓存） */
  checkedMedals?: Array<{
    uid: string;
    hasMedal: boolean;
    medalLevel: number;
    medalName: string;
    medalLighted: boolean | null;
    guardLevel: number;
  }>;
  /** 顺带从 MedalWall 响应中提取到的该用户在其他 UP 主处的全部粉丝勋章，一并写入 24 小时缓存不浪费 */
  extraMedals?: Array<{
    upMid: string;
    uid: string;
    hasMedal: boolean;
    medalLevel: number;
    medalName: string;
    medalLighted: boolean | null;
    guardLevel: number;
  }>;
  /** 本次 acc/relation 精准核验得到的关注正负记录（含明确未关注的用户，写入本地 24 小时缓存） */
  checkedRelations?: Array<{
    uid: string;
    followed: boolean;
    followTime?: number;
  }>;
  /** 拉取主流程中顺带获取到的用户名片/等级/关注数，统一沉淀到 24 小时 userCards 缓存 */
  bonusUserCards?: Array<{
    uid: string;
    level: number | null;
    following: number | null;
    follower: number | null;
    avatar?: string;
    uname?: string;
  }>;
  /** 本次顺带免费缓存命中的可读摘要（供运行调试日志展示） */
  bonusCachedNotes?: string[];
}

export interface CollectProgressEvent {
  stage: FetchDimension | "detail" | "done" | "local-enrich";
  message: string;
  current: number;
  total?: number;
}

/** 本机油猴脚本抓取的用户基础名片（24 小时缓存） */
export interface CachedUserCard {
  uid: string;
  level: number | null;
  following: number | null;
  follower: number | null;
  avatar?: string;
  uname?: string;
  fetchedAt: number;
}

/** 单条用户近期动态摘要 */
export interface UserRecentDynamicItem {
  id: string;
  type: string;
  isForward: boolean;
  /** 是否为转发本人自己发布的动态（不计入转发他人抽奖） */
  isSelfForward?: boolean;
  text: string;
  origText: string;
  hasOfficialLottery: boolean;
}

/** 本机油猴脚本抓取的用户近 5 条动态（24 小时缓存） */
export interface CachedUserDynamics {
  uid: string;
  items: UserRecentDynamicItem[];
  fetchedAt: number;
}

/** 融合各维度与本机富化后的统一候选人对象 */
export interface CandidateProfile {
  uid: string;
  uname: string;
  avatar: string;
  level: number | null;
  following: number | null;
  follower: number | null;
  guardLevel: number;
  medalLevel: number;
  medalName: string;
  /** 是否属于该 UP 主的粉丝团成员 */
  inFansClub?: boolean;
  /** 粉丝团灯牌是否处于点亮状态（true=已点亮，false=已熄灭，undefined=未返回） */
  medalLighted?: boolean;
  /** 关注该 UP 主的时间（Unix 秒级时间戳 mtime，若未知为 null/undefined） */
  followTime?: number | null;
  commentText: string;
  /** 命中的互动/身份标签 */
  badges: FetchDimension[];
  recentDynamics?: UserRecentDynamicItem[];
  /** 是否被本机判定为近 5 条全为转发抽奖 */
  isAllLotteryRepost?: boolean;
  /** 若命中过滤免去条件（舰长/粉丝团），记录豁免说明 */
  exemptReason?: string;
  /** 是否为目标内容的 UP 主本人（用户主动勾选允许参与时标记，不经过过滤条件与免去规则） */
  isUpOwnerSelf?: boolean;
}

/** 抽选人数模式 */
export type WinnerCountMode = "fixed" | "ratio";

export interface WinnerCountRule {
  mode: WinnerCountMode;
  /** 固定人数模式下的中奖人数 */
  fixedCount: number;
  /** 动态比例模式：每有 ratioStep 人，抽选人数 + ratioAdd */
  ratioStep: number;
  ratioAdd: number;
  /** 动态比例模式保底最少人数 */
  ratioMin: number;
  /** 动态比例模式最多上限（0 表示不设上限） */
  ratioMax: number;
}

/** 参与要求勾选（多选交集） */
export interface RequirementSelection {
  followers: boolean;
  /** 关注 UP 主最短天数门槛（null 或 <= 0 表示不限，正整数表示要求已关注满 N 天） */
  followersMinDays: number | null;
  comments: boolean;
  danmaku: boolean;
  reposts: boolean;
  likes: boolean;
  guards: boolean;
  fansClub: boolean;
  /** 粉丝团最低等级要求（null 或 <= 0 表示无限制，正整数表示要求等级 >= 此值） */
  fansClubMinLevel: number | null;
  /** 粉丝团抽选是否要求灯牌处于点亮状态（false 表示无论点亮或熄灭均算） */
  fansClubRequireLighted: boolean;
  /** 是否允许 UP 主自己参与抽选（默认 false = 忽略 UP 主自己；勾选后不忽略，忽略关注要求且跳过过滤与免去规则） */
  includeUpOwner: boolean;
}

/** 过滤条件配置（本机执行） */
export interface FilterConfig {
  /** 近 5 条动态不全为转发抽奖 */
  excludePureLotteryReposts: boolean;
  /** 账号等级最低限制 */
  enableMinLevel: boolean;
  minLevel: number;
  /** 已关注 UP 主数量区间限制（防纯关注抽奖机或空号） */
  enableFollowingLimit: boolean;
  minFollowing: number | null;
  maxFollowing: number | null;
  /** 粉丝数限制 */
  enableFollowerLimit: boolean;
  minFollower: number | null;
  maxFollower: number | null;
  /** 过滤免去条件：是该 UP 主的舰长则直接保留 */
  exemptGuards: boolean;
  /** 过滤免去条件：拥有该 UP 主的粉丝团则直接保留 */
  exemptFansClub: boolean;
  /** 过滤免去条件的粉丝团最低等级（null 或 <= 0 表示不限等级，正整数表示等级 >= 此值） */
  exemptFansClubMinLevel: number | null;
  /** 过滤免去条件的粉丝团是否要求灯牌处于点亮状态（false 表示无论点亮或熄灭均保留） */
  exemptFansClubRequireLighted: boolean;
}

/** 被过滤条件筛掉的用户记录（用于弹窗确认） */
export interface FilteredOutEntry {
  user: CandidateProfile;
  reasons: string[];
}

/** 命中过滤免去条件直接保留的用户记录 */
export interface ExemptedEntry {
  user: CandidateProfile;
  reason: string;
}

/** 正式抽选阶段的淘汰轮次记录 */
export interface EliminationRound {
  round: number;
  removed: CandidateProfile[];
  remainingAfter: number;
  timestamp: number;
}

/** 抽选出的中奖者记录 */
export interface WinnerRecord {
  rank: number;
  user: CandidateProfile;
  drawnAt: number;
}

/** 接口请求在自动重试后仍失败时，交由用户决策的处理动作 */
export type BridgeFailureDecision =
  "retry" | "wait_retry" | "skip_continue" | "abort";

/** 报告给前端弹窗展示的接口失败详情 */
export interface BridgeFailureInfo {
  stage: CollectProgressEvent["stage"];
  apiLabel: string;
  message: string;
  httpStatus?: number;
  biliCode?: number;
  isRateLimited: boolean;
  is412: boolean;
  autoRetryCount: number;
  allowSkip: boolean;
}

/** 跨沙箱安全回调形式（避免隔离上下文 Promise 兼容问题） */
export type BridgeFailureHandler = (
  info: BridgeFailureInfo,
  resolve: (decision: BridgeFailureDecision) => void,
) => void;

/** 运行调试日志级别 */
export type BridgeLogLevel = "info" | "api" | "cache" | "warn" | "error" | "ok";

/** 单条运行调试日志事件 */
export interface BridgeLogEvent {
  level: BridgeLogLevel;
  tag: string;
  message: string;
  ts?: number;
}

export type BridgeLogHandler = (ev: BridgeLogEvent) => void;

/** 油猴安全桥接脚本注入到 window 的唯一非对称签名调用入口 */
export interface MeowBiliBridge {
  version: string;
  allowedHost?: string;
  authScheme?: string;
  supportsSignedInvoke?: boolean;
  capabilities?: readonly string[];
  invoke?: <T = unknown>(
    signedEnvelope: SignedBridgeEnvelope,
    callbacks?: {
      onProgress?: (ev: CollectProgressEvent) => void;
      isAborted?: () => boolean;
      onRequestFailure?: BridgeFailureHandler;
      onLog?: BridgeLogHandler;
    },
  ) => Promise<T>;
}

declare global {
  interface Window {
    __MEOW_BILI_BRIDGE__?: MeowBiliBridge;
  }
}

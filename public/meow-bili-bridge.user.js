// ==UserScript==
// @name         猫猫小破站抽选助手 · 安全签名桥接脚本
// @namespace    https://biliselection.nanorocky.top/
// @version      1.15
// @description  严格绑定 biliselection.nanorocky.top，采用 ECDSA P-256 非对称验签 + 1 秒混淆时间戳 + 一次性 Nonce 防重放保护；全量直连 B 站接口（支持动态 / 视频 / 全局抽选与无感浏览器登录态），零后端、Cookie 永不外传
// @author       NanoRocky
// @license      AGPL-3.0-only
// @homepageURL  https://biliselection.nanorocky.top/
// @supportURL   https://github.com/NanoRocky/meow_bili_selection/issues
// @icon         data:image/png;base64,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
// @downloadURL  https://github.com/NanoRocky/meow_bili_selection/raw/main/public/meow-bili-bridge.user.js
// @downloadURL  https://greasyfork.org/zh-CN/scripts/611761
// @updateURL    https://github.com/NanoRocky/meow_bili_selection/raw/main/public/meow-bili-bridge.user.js
// @updateURL    https://greasyfork.org/zh-CN/scripts/611761
// @match        https://biliselection.nanorocky.top/*
// @connect      api.bilibili.com
// @connect      api.live.bilibili.com
// @connect      api.vc.bilibili.com
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

(function () {
  "use strict";

  // 运行时直接从油猴管理器注入的 GM_info.script.version 读取顶部 @version，避免硬编码重复维护
  const gmInfoObj =
    typeof GM_info !== "undefined"
      ? GM_info
      : typeof globalThis !== "undefined"
        ? globalThis.GM_info
        : undefined;
  const BRIDGE_VERSION =
    typeof gmInfoObj?.script?.version === "string" &&
      gmInfoObj.script.version.trim()
      ? gmInfoObj.script.version.trim()
      : "0.0.0";
  const ALLOWED_PROD_ORIGIN = "https://biliselection.nanorocky.top";
  const AUTH_SCHEME = "ECDSA-P256-TS1S-V3";
  const SIGNATURE_TTL_MS = 1000;
  const SIGNATURE_FUTURE_TOLERANCE_MS = 100;
  const NONCE_RETENTION_MS = 5000;

  // 插件侧仅内嵌 ECDSA P-256 公钥 (SPKI Base64)，只能验签无法签发
  const PUBLIC_KEY_SPKI_B64 =
    "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEwWcTevHEnkxCfV2kkaMKC20ORpgXdna0AHHIeNUFb7z90zq0ihdrzGr2KkeKyy5FvNgulLzLQwvQIi6RKQmO+w==";

  const MIXIN_KEY_ENC_TAB = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49,
    33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13, 37, 48, 7, 16, 24, 55, 40,
    61, 26, 17, 0, 1, 60, 51, 30, 4, 22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11,
    36, 20, 34, 44, 52,
  ];
  const FAST_RELATION_BATCH_SIZE = 20;
  const BATCH_LEVEL_SIZE = 50;

  // B 站真实 PC Web 端页面位点编号（SPM web_location）与特性开关，使请求特征对齐真实浏览器
  const WEB_LOCATION_OPUS = "333.1369";
  const WEB_LOCATION_VIDEO = "333.788";
  const WEB_LOCATION_SPACE = "333.1387";
  const WEB_LOCATION_MSGFEED = "333.40164";
  const DYNAMIC_DETAIL_FEATURES =
    "itemOpusStyle,opusBigCover,onlyfansVote,endFooterHidden,decorationCard,onlyfansAssetsV2,ugcDelete,onlyfansQaCard,editable,opusPrivateVisible,avatarAutoTheme";
  const SPACE_FEED_FEATURES =
    "itemOpusStyle,listOnlyfans,opusBigCover,onlyfansVote,forwardListHidden,decorationCard,commentsNewVersion,onlyfansAssetsV2,ugcDelete,onlyfansQaCard,avatarAutoTheme";

  function isAllowedOrigin(origin) {
    if (origin === ALLOWED_PROD_ORIGIN) return true;
    try {
      const u = new URL(origin);
      if (
        u.protocol === "http:" &&
        (u.hostname === "localhost" || u.hostname === "127.0.0.1")
      ) {
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  // 启动阶段即严格校验域绑定与防 iframe 嵌入，非授权站点直接静默退出
  const targetWin = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
  if (!isAllowedOrigin(window.location.origin) || window.top !== window.self) {
    return;
  }

  // ==========================================================================
  // 一、ECDSA P-256 非对称验签 + 1 秒混淆时间戳解码 + 一次性 Nonce 防重放
  // ==========================================================================
  let cachedVerifyKeyPromise = null;
  const seenNonces = new Map();

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function bytesToHex(bytes) {
    let s = "";
    for (let i = 0; i < bytes.length; i++) {
      s += bytes[i].toString(16).padStart(2, "0");
    }
    return s;
  }

  async function sha256Bytes(text) {
    const data = new TextEncoder().encode(text);
    const digest = await crypto.subtle.digest("SHA-256", data);
    return new Uint8Array(digest);
  }

  function parseBase36BigInt(str) {
    let acc = 0n;
    const lower = str.toLowerCase();
    for (let i = 0; i < lower.length; i++) {
      const code = lower.charCodeAt(i);
      let digit = -1;
      if (code >= 48 && code <= 57) digit = code - 48;
      else if (code >= 97 && code <= 122) digit = code - 87;
      if (digit < 0 || digit >= 36) return null;
      acc = acc * 36n + BigInt(digit);
    }
    return acc;
  }

  async function getVerifyKey() {
    if (cachedVerifyKeyPromise) return cachedVerifyKeyPromise;
    cachedVerifyKeyPromise = crypto.subtle.importKey(
      "spki",
      base64ToBytes(PUBLIC_KEY_SPKI_B64),
      { name: "ECDSA", namedCurve: "P-256" },
      false,
      ["verify"],
    );
    return cachedVerifyKeyPromise;
  }

  function pruneExpiredNonces(now) {
    for (const [k, exp] of seenNonces.entries()) {
      if (exp <= now) seenNonces.delete(k);
    }
  }

  /** 解码并校验 1 秒有效期的混淆时间戳 */
  async function decodeAndVerifyObfuscatedTimestamp(
    tsObf,
    salt,
    nonce,
    origin,
  ) {
    if (typeof tsObf !== "string" || !/^[0-9a-z]{8,14}\.[0-9a-f]{2}$/.test(tsObf)) {
      throw new Error("安全校验失败：时间戳格式非法");
    }
    const [obfPart, chkPart] = tsObf.split(".");
    const obfVal = parseBase36BigInt(obfPart);
    if (obfVal === null) {
      throw new Error("安全校验失败：时间戳解码失败");
    }

    const maskDigest = await sha256Bytes(
      `meow-ts-v3|${salt}|${nonce}|${origin}`,
    );
    let mask48 = 0n;
    for (let i = 0; i < 6; i++) {
      mask48 = (mask48 << 8n) | BigInt(maskDigest[i]);
    }
    const tsBig = (obfVal ^ mask48) & 0xffffffffffffn;
    const expectedChk = Number(((tsBig >> 8n) ^ (mask48 & 0xffn)) & 0xffn)
      .toString(16)
      .padStart(2, "0");

    if (expectedChk !== chkPart) {
      throw new Error("安全校验失败：时间戳混淆校验不匹配");
    }

    const tsMs = Number(tsBig);
    const now = Date.now();
    const delta = now - tsMs;
    if (delta < -SIGNATURE_FUTURE_TOLERANCE_MS || delta > SIGNATURE_TTL_MS) {
      throw new Error(
        `安全校验失败：调用签名已超过 1 秒有效期（偏差 ${delta}ms），已拒绝执行`,
      );
    }
    return tsMs;
  }

  /** 严格校验每一次前端签发的 RPC 调用信封 */
  async function verifySignedEnvelope(envelope) {
    if (window.top !== window.self) {
      throw new Error("安全校验失败：禁止在 iframe 中调用桥接插件");
    }
    const currentOrigin = window.location.origin;
    if (!isAllowedOrigin(currentOrigin)) {
      throw new Error(`安全校验失败：未授权来源 ${currentOrigin}`);
    }
    if (!envelope || typeof envelope !== "object") {
      throw new Error("安全校验失败：缺少签名调用信封");
    }
    if (envelope.v !== 3 || envelope.scheme !== AUTH_SCHEME) {
      throw new Error("安全校验失败：签名协议版本不匹配");
    }
    if (envelope.origin !== currentOrigin) {
      throw new Error("安全校验失败：签名绑定域与当前页面域不一致");
    }
    if (
      typeof envelope.method !== "string" ||
      typeof envelope.salt !== "string" ||
      !/^[0-9a-f]{16}$/.test(envelope.salt) ||
      typeof envelope.nonce !== "string" ||
      !/^[0-9a-f]{32}$/.test(envelope.nonce) ||
      typeof envelope.payloadJson !== "string" ||
      typeof envelope.payloadHash !== "string" ||
      typeof envelope.sig !== "string"
    ) {
      throw new Error("安全校验失败：签名参数格式非法");
    }

    const now = Date.now();
    pruneExpiredNonces(now);
    if (seenNonces.has(envelope.nonce)) {
      throw new Error("安全校验失败：检测到重复签名重放攻击，已拦截");
    }

    // 1. 校验 1 秒混淆时间戳
    await decodeAndVerifyObfuscatedTimestamp(
      envelope.tsObf,
      envelope.salt,
      envelope.nonce,
      envelope.origin,
    );

    // 2. 校验载荷完整摘要
    const computedHash = bytesToHex(await sha256Bytes(envelope.payloadJson));
    if (computedHash !== envelope.payloadHash) {
      throw new Error("安全校验失败：调用参数摘要被篡改");
    }

    // 3. ECDSA P-256 非对称验签
    const canonical = [
      "MEOW_BILI_V3",
      envelope.method,
      envelope.origin,
      envelope.tsObf,
      envelope.salt,
      envelope.nonce,
      envelope.payloadHash,
    ].join("|");

    const verifyKey = await getVerifyKey();
    const sigBytes = base64ToBytes(envelope.sig);
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      verifyKey,
      sigBytes,
      new TextEncoder().encode(canonical),
    );
    if (!valid) {
      throw new Error("安全校验失败：非对称数字签名无效，已拦截未授权调用");
    }

    // 4. 记录一次性 Nonce 防止 1 秒窗口内重放
    seenNonces.set(envelope.nonce, now + NONCE_RETENTION_MS);

    try {
      return JSON.parse(envelope.payloadJson);
    } catch {
      throw new Error("调用载荷 JSON 解析失败");
    }
  }

  // ==========================================================================
  // 二、纯 JS MD5 & B 站 WBI 签名与底层安全网络请求
  // ==========================================================================
  function md5Hex(input) {
    const utf8 = unescape(encodeURIComponent(input));
    const words = [];
    for (let i = 0; i < utf8.length; i++) {
      words[i >> 2] =
        (words[i >> 2] || 0) | (utf8.charCodeAt(i) << ((i % 4) * 8));
    }
    const bitLen = utf8.length * 8;
    words[bitLen >> 5] = (words[bitLen >> 5] || 0) | (0x80 << (bitLen % 32));
    words[(((bitLen + 64) >>> 9) << 4) + 14] = bitLen;

    const add = (x, y) => {
      const lsw = (x & 0xffff) + (y & 0xffff);
      const msw = (x >> 16) + (y >> 16) + (lsw >> 16);
      return (msw << 16) | (lsw & 0xffff);
    };
    const rol = (num, cnt) => (num << cnt) | (num >>> (32 - cnt));
    const cmn = (q, a, b, x, s, t) => add(rol(add(add(a, q), add(x, t)), s), b);
    const ff = (a, b, c, d, x, s, t) => cmn((b & c) | (~b & d), a, b, x, s, t);
    const gg = (a, b, c, d, x, s, t) => cmn((b & d) | (c & ~d), a, b, x, s, t);
    const hh = (a, b, c, d, x, s, t) => cmn(b ^ c ^ d, a, b, x, s, t);
    const ii = (a, b, c, d, x, s, t) => cmn(c ^ (b | ~d), a, b, x, s, t);

    let a = 1732584193;
    let b = -271733879;
    let c = -1732584194;
    let d = 271733878;

    for (let i = 0; i < words.length; i += 16) {
      const oa = a;
      const ob = b;
      const oc = c;
      const od = d;
      const w = (idx) => words[i + idx] || 0;

      a = ff(a, b, c, d, w(0), 7, -680876936);
      d = ff(d, a, b, c, w(1), 12, -389564586);
      c = ff(c, d, a, b, w(2), 17, 606105819);
      b = ff(b, c, d, a, w(3), 22, -1044525330);
      a = ff(a, b, c, d, w(4), 7, -176418897);
      d = ff(d, a, b, c, w(5), 12, 1200080426);
      c = ff(c, d, a, b, w(6), 17, -1473231341);
      b = ff(b, c, d, a, w(7), 22, -45705983);
      a = ff(a, b, c, d, w(8), 7, 1770035416);
      d = ff(d, a, b, c, w(9), 12, -1958414417);
      c = ff(c, d, a, b, w(10), 17, -42063);
      b = ff(b, c, d, a, w(11), 22, -1990404162);
      a = ff(a, b, c, d, w(12), 7, 1804603682);
      d = ff(d, a, b, c, w(13), 12, -40341101);
      c = ff(c, d, a, b, w(14), 17, -1502002290);
      b = ff(b, c, d, a, w(15), 22, 1236535329);

      a = gg(a, b, c, d, w(1), 5, -165796510);
      d = gg(d, a, b, c, w(6), 9, -1069501632);
      c = gg(c, d, a, b, w(11), 14, 643717713);
      b = gg(b, c, d, a, w(0), 20, -373897302);
      a = gg(a, b, c, d, w(5), 5, -701558691);
      d = gg(d, a, b, c, w(10), 9, 38016083);
      c = gg(c, d, a, b, w(15), 14, -660478335);
      b = gg(b, c, d, a, w(4), 20, -405537848);
      a = gg(a, b, c, d, w(9), 5, 568446438);
      d = gg(d, a, b, c, w(14), 9, -1019803690);
      c = gg(c, d, a, b, w(3), 14, -187363961);
      b = gg(b, c, d, a, w(8), 20, 1163531501);
      a = gg(a, b, c, d, w(13), 5, -1444681467);
      d = gg(d, a, b, c, w(2), 9, -51403784);
      c = gg(c, d, a, b, w(7), 14, 1735328473);
      b = gg(b, c, d, a, w(12), 20, -1926607734);

      a = hh(a, b, c, d, w(5), 4, -378558);
      d = hh(d, a, b, c, w(8), 11, -2022574463);
      c = hh(c, d, a, b, w(11), 16, 1839030562);
      b = hh(b, c, d, a, w(14), 23, -35309556);
      a = hh(a, b, c, d, w(1), 4, -1530992060);
      d = hh(d, a, b, c, w(4), 11, 1272893353);
      c = hh(c, d, a, b, w(7), 16, -155497632);
      b = hh(b, c, d, a, w(10), 23, -1094730640);
      a = hh(a, b, c, d, w(13), 4, 681279174);
      d = hh(d, a, b, c, w(0), 11, -358537222);
      c = hh(c, d, a, b, w(3), 16, -722521979);
      b = hh(b, c, d, a, w(6), 23, 76029189);
      a = hh(a, b, c, d, w(9), 4, -640364487);
      d = hh(d, a, b, c, w(12), 11, -421815835);
      c = hh(c, d, a, b, w(15), 16, 530742520);
      b = hh(b, c, d, a, w(2), 23, -995338651);

      a = ii(a, b, c, d, w(0), 6, -198630844);
      d = ii(d, a, b, c, w(7), 10, 1126891415);
      c = ii(c, d, a, b, w(14), 15, -1416354905);
      b = ii(b, c, d, a, w(5), 21, -57434055);
      a = ii(a, b, c, d, w(12), 6, 1700485571);
      d = ii(d, a, b, c, w(3), 10, -1894986606);
      c = ii(c, d, a, b, w(10), 15, -1051523);
      b = ii(b, c, d, a, w(1), 21, -2054922799);
      a = ii(a, b, c, d, w(8), 6, 1873313359);
      d = ii(d, a, b, c, w(15), 10, -30611744);
      c = ii(c, d, a, b, w(6), 15, -1560198380);
      b = ii(b, c, d, a, w(13), 21, 1309151649);
      a = ii(a, b, c, d, w(4), 6, -145523070);
      d = ii(d, a, b, c, w(11), 10, -1120210379);
      c = ii(c, d, a, b, w(2), 15, 718787259);
      b = ii(b, c, d, a, w(9), 21, -343485551);

      a = add(a, oa);
      b = add(b, ob);
      c = add(c, oc);
      d = add(d, od);
    }

    const hexTab = "0123456789abcdef";
    const toHex = (n) => {
      let s = "";
      for (let i = 0; i < 4; i++) {
        s += hexTab[(n >> (i * 8 + 4)) & 0x0f] + hexTab[(n >> (i * 8)) & 0x0f];
      }
      return s;
    };
    return toHex(a) + toHex(b) + toHex(c) + toHex(d);
  }

  let cachedWbi = null;
  let cachedBuvid3 = "";

  function normalizeAvatarUrl(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("//")) return `https:${trimmed}`;
    if (trimmed.startsWith("http://")) {
      return `https://${trimmed.slice("http://".length)}`;
    }
    return trimmed;
  }

  function sanitizeCookieInput(raw) {
    return String(raw || "")
      .replace(/^cookie:\s*/i, "")
      .replace(/[\r\n]+/g, " ")
      .trim();
  }

  function normalizeAuth(auth) {
    if (!auth || typeof auth !== "object") {
      return { mode: "guest", manualCookie: "" };
    }
    if (auth.mode === "browser") {
      return { mode: "browser", manualCookie: "" };
    }
    if (auth.mode === "manual") {
      const cleaned = sanitizeCookieInput(auth.manualCookie);
      if (cleaned) return { mode: "manual", manualCookie: cleaned };
    }
    return { mode: "guest", manualCookie: "" };
  }

  function createAbortError(message = "已取消本次拉取操作") {
    const err = new Error(message);
    err.name = "AbortError";
    return err;
  }

  let activeInvokeCallbacks = null;
  let last412NoticeAt = 0;

  function sleepWithJitter(baseMs) {
    // 近期若触发过 412 频控，在 10 分钟内自动放慢基础请求间隔以防二次风控
    const cooldownBoost =
      last412NoticeAt > 0 && Date.now() - last412NoticeAt < 10 * 60_000
        ? Math.round(baseMs * 0.8)
        : 0;
    const jitter = Math.floor(Math.random() * 140);
    return new Promise((resolve) =>
      setTimeout(resolve, baseMs + cooldownBoost + jitter),
    );
  }

  /** 可实时响应取消的等待函数 */
  async function sleepInterruptibleMs(totalMs, isAborted) {
    const endAt = Date.now() + Math.max(0, totalMs);
    while (Date.now() < endAt) {
      if (typeof isAborted === "function" && isAborted()) {
        throw createAbortError();
      }
      await new Promise((r) =>
        setTimeout(r, Math.min(200, Math.max(20, endAt - Date.now()))),
      );
    }
    if (typeof isAborted === "function" && isAborted()) {
      throw createAbortError();
    }
  }

  /** 带每秒倒计时进度提示的可中断冷却等待 */
  async function sleepWithCountdown(
    totalMs,
    { stage = "detail", isAborted, onProgress, buildMessage },
  ) {
    const endAt = Date.now() + Math.max(0, totalMs);
    let lastWholeSec = -1;
    while (true) {
      if (typeof isAborted === "function" && isAborted()) {
        throw createAbortError();
      }
      const remainMs = endAt - Date.now();
      if (remainMs <= 0) break;
      const wholeSec = Math.ceil(remainMs / 1000);
      if (wholeSec !== lastWholeSec) {
        lastWholeSec = wholeSec;
        onProgress?.({
          stage,
          message: buildMessage(wholeSec),
          current: 0,
        });
      }
      await new Promise((r) => setTimeout(r, Math.min(200, remainMs)));
    }
    if (typeof isAborted === "function" && isAborted()) {
      throw createAbortError();
    }
  }

  function inferApiLabelFromUrl(url) {
    if (url.includes("/detail/forward")) return "拉取转发列表";
    if (url.includes("/detail/reaction")) return "拉取点赞/转发互动列表";
    if (url.includes("/web-dynamic/v1/detail")) return "获取动态详情";
    if (url.includes("/web-dynamic/v1/feed/space")) return "扫描用户近 5 条动态";
    if (url.includes("/x/v2/reply/wbi/main")) return "拉取评论列表";
    if (url.includes("/x/web-interface/view")) return "获取视频信息";
    if (url.includes("/x/v2/dm/search")) return "拉取视频弹幕";
    if (url.includes("/x/msgfeed/like_detail")) return "拉取视频点赞详情";
    if (url.includes("/x/msgfeed/like")) return "检索视频收到的赞";
    if (url.includes("/guardTab/topListNew")) return "拉取大航海舰长榜";
    if (url.includes("/getFansMembersRank")) return "拉取粉丝团成员榜";
    if (url.includes("/MedalWall")) return "查询用户粉丝勋章";
    if (url.includes("/x/relation/interrelations")) return "批量核验关注状态";
    if (url.includes("/x/space/wbi/acc/relation")) return "核验精准关注关系";
    if (url.includes("/x/relation/fans")) return "拉取 UP 主粉丝列表";
    if (url.includes("/x/relation/followings")) return "核验候选人公开关注列表";
    if (url.includes("/account/v1/user/cards")) return "批量查询用户等级";
    if (url.includes("/x/web-interface/card")) return "查询用户名片与等级";
    if (url.includes("/x/space/wbi/acc/info")) return "查询用户空间等级信息";
    if (url.includes("/x/relation/stat")) return "查询用户关注与粉丝数";
    if (url.includes("/x/web-interface/nav")) return "校验登录态与 WBI 密钥";
    if (url.includes("getRoomInfoOld") || url.includes("Master/info"))
      return "查询直播间信息";
    return "请求 B 站接口";
  }

  function askUserOnRequestFailure(onRequestFailure, info) {
    return new Promise((resolve) => {
      try {
        let settled = false;
        const done = (decision) => {
          if (settled) return;
          settled = true;
          resolve(
            decision === "retry" ||
              decision === "wait_retry" ||
              decision === "skip_continue" ||
              decision === "abort"
              ? decision
              : "abort",
          );
        };
        const ret = onRequestFailure(info, done);
        if (ret && typeof ret.then === "function") {
          ret.then(done, () => done("abort"));
        }
      } catch {
        resolve("abort");
      }
    });
  }

  function emitBridgeLog(callbacks, level, tag, message) {
    const fn = callbacks?.onLog || activeInvokeCallbacks?.onLog;
    if (typeof fn !== "function") return;
    try {
      fn({ level, tag, message, ts: Date.now() });
    } catch {
      // 忽略页面日志回调异常，绝不干扰主采集链路
    }
  }

  /** 将 B 站接口 URL 脱敏整理为简短易读摘要（隐藏 WBI 签名串与冗长参数） */
  function formatShortApiUrl(rawUrl) {
    try {
      const u = new URL(rawUrl);
      const brief = [];
      for (const k of ["id", "bvid", "aid", "mid", "host_mid", "vmid", "target_id", "oid", "pn", "page", "ruid", "roomid", "web_location"]) {
        const v = u.searchParams.get(k);
        if (v !== null && v !== "") brief.push(`${k}=${v}`);
      }
      const fids = u.searchParams.get("fids");
      if (fids) brief.push(`fids=${fids.split(",").length}人`);
      const uids = u.searchParams.get("uids");
      if (uids) brief.push(`uids=${uids.split(",").length}人`);
      return brief.length > 0 ? `${u.pathname}?${brief.join("&")}` : u.pathname;
    } catch {
      return String(rawUrl || "").slice(0, 80);
    }
  }

  /** 单次原始 GM HTTP JSON 请求（附带安全看门狗超时、onabort 与取消中断保护，绝不永久挂起） */
  async function rawGmGetJson(url, options = {}) {
    const auth = normalizeAuth(options.auth);
    const referer = options.referer || "https://www.bilibili.com/";
    let origin = options.origin;
    if (!origin) {
      try {
        origin = new URL(referer).origin;
      } catch {
        origin = "https://www.bilibili.com";
      }
    }
    const useGuestBuvid = options.useGuestBuvid !== false;
    const isAborted = options.isAborted;
    const cbs = options.callbacks;
    const authTag = auth.mode === "guest" ? "无Cookie" : "带Cookie";
    const shortPath = formatShortApiUrl(url);
    const startedAt = Date.now();

    if (typeof isAborted === "function" && isAborted()) {
      throw createAbortError();
    }

    let anonymous = true;
    let cookieAttr;

    if (auth.mode === "browser") {
      anonymous = false;
    } else if (auth.mode === "manual") {
      anonymous = true;
      if (useGuestBuvid && !/\bbuvid3=/i.test(auth.manualCookie)) {
        const b3 = await ensureGuestBuvid3();
        cookieAttr = b3
          ? `${auth.manualCookie}; buvid3=${b3}`
          : auth.manualCookie;
      } else {
        cookieAttr = auth.manualCookie;
      }
    } else {
      anonymous = true;
      if (useGuestBuvid) {
        const b3 = await ensureGuestBuvid3();
        if (b3) cookieAttr = `buvid3=${b3}`;
      }
    }

    const effectiveTimeout =
      typeof options.timeout === "number" && options.timeout > 0
        ? options.timeout
        : 18000;

    return new Promise((resolve, reject) => {
      let settled = false;
      let reqHandle = null;
      let watchdogTimer = null;
      let abortPollTimer = null;

      const finish = (fn, val) => {
        if (settled) return;
        settled = true;
        try {
          if (watchdogTimer && typeof clearTimeout === "function") {
            clearTimeout(watchdogTimer);
          }
          watchdogTimer = null;
          if (abortPollTimer && typeof clearInterval === "function") {
            clearInterval(abortPollTimer);
          }
          abortPollTimer = null;
        } catch {
          // 忽略定时器清理异常，确保 Promise 必定 settle
        }
        fn(val);
      };

      const reqDetails = {
        method: "GET",
        url,
        anonymous,
        timeout: effectiveTimeout,
        headers: {
          Referer: referer,
          Origin: origin,
          Accept: "application/json, text/plain, */*",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
        },
        onload: (res) => {
          const costMs = Date.now() - startedAt;
          if (res.status < 200 || res.status >= 300) {
            emitBridgeLog(
              cbs,
              res.status === 412 ? "warn" : "error",
              "API",
              `[${authTag}] ${shortPath} -> HTTP ${res.status} (${costMs}ms)`,
            );
            const err = new Error(
              res.status === 412
                ? "B 站触发频控拦截 (HTTP 412 Precondition Failed)"
                : `B 站接口返回 HTTP ${res.status}`,
            );
            err.httpStatus = res.status;
            finish(reject, err);
            return;
          }
          try {
            const parsed = JSON.parse(res.responseText);
            const code = typeof parsed?.code === "number" ? parsed.code : 0;
            emitBridgeLog(
              cbs,
              code === 0 ? "api" : "warn",
              "API",
              `[${authTag}] ${shortPath} -> HTTP ${res.status} code=${code}${code !== 0 && (parsed?.message || parsed?.msg) ? ` (${parsed.message || parsed.msg})` : ""} (${costMs}ms)`,
            );
            finish(resolve, parsed);
          } catch {
            emitBridgeLog(
              cbs,
              "error",
              "API",
              `[${authTag}] ${shortPath} -> JSON 解析失败 HTTP ${res.status} (${costMs}ms)`,
            );
            const err = new Error(`解析 B 站 JSON 失败 (HTTP ${res.status})`);
            err.httpStatus = res.status;
            finish(reject, err);
          }
        },
        onerror: () => {
          emitBridgeLog(
            cbs,
            "error",
            "API",
            `[${authTag}] ${shortPath} -> 网络异常 (${Date.now() - startedAt}ms)`,
          );
          const err = new Error("请求 B 站接口网络异常");
          err.httpStatus = 0;
          finish(reject, err);
        },
        ontimeout: () => {
          emitBridgeLog(
            cbs,
            "warn",
            "API",
            `[${authTag}] ${shortPath} -> 请求超时 (${Date.now() - startedAt}ms)`,
          );
          const err = new Error("请求 B 站接口超时");
          err.httpStatus = 0;
          finish(reject, err);
        },
        onabort: () => {
          if (typeof isAborted === "function" && isAborted()) {
            finish(reject, createAbortError());
            return;
          }
          const err = new Error("请求 B 站接口被中止");
          err.httpStatus = 0;
          finish(reject, err);
        },
      };
      if (cookieAttr) reqDetails.cookie = cookieAttr;

      // JS 侧安全看门狗：防止部分油猴引擎在异常断连或 412 挂起时不触发 ontimeout
      if (typeof setTimeout === "function") {
        watchdogTimer = setTimeout(() => {
          try {
            reqHandle?.abort?.();
          } catch {
            // 忽略中止异常
          }
          const err = new Error("请求 B 站接口超时（安全看门狗触发）");
          err.httpStatus = 0;
          finish(reject, err);
        }, effectiveTimeout + 3500);
      }

      if (typeof isAborted === "function" && typeof setInterval === "function") {
        abortPollTimer = setInterval(() => {
          if (isAborted()) {
            try {
              reqHandle?.abort?.();
            } catch {
              // 忽略中止异常
            }
            finish(reject, createAbortError());
          }
        }, 250);
      }

      try {
        reqHandle = GM_xmlhttpRequest(reqDetails);
      } catch (err) {
        finish(
          reject,
          err instanceof Error ? err : new Error(String(err || "请求初始化失败")),
        );
      }
    });
  }

  /**
   * 全接口统一重试与错误决策引擎：
   * 1. 失败先自动退避重试最多 2 次（HTTP 412 / -412 自动冷却 15s -> 35s；-352/-509/429 等 3s -> 8s；普通错误 1.5s -> 3.5s）；
   * 2. 自动重试后仍失败时，绝不静默忽略：挂起并回调 onRequestFailure 弹窗报错误，允许用户选择「立即重试 / 冷却 30s 重试 / 跳过此项继续 / 中止」。
   */
  async function executeRequestWithRetry(doAttempt, options = {}) {
    const cbs = options.callbacks || activeInvokeCallbacks || {};
    const onProgress = cbs.onProgress;
    const isAborted = cbs.isAborted;
    const onRequestFailure = options.silentHelper ? null : cbs.onRequestFailure;
    const stage = options.stage || "detail";
    const apiLabel = options.apiLabel || "请求 B 站接口";
    const allowSkip = options.allowSkip !== false;
    const expectedCodes = Array.isArray(options.expectedCodes)
      ? options.expectedCodes
      : [0];
    const maxAutoRetries =
      typeof options.maxAutoRetries === "number"
        ? options.maxAutoRetries
        : options.silentHelper
          ? 1
          : 2;

    let autoRetry = 0;
    let forceRefreshWbi = false;

    while (true) {
      if (typeof isAborted === "function" && isAborted()) {
        throw createAbortError();
      }

      let failureMsg = "";
      let httpStatus;
      let biliCode;

      try {
        const json = await doAttempt(forceRefreshWbi);
        forceRefreshWbi = false;
        const code = typeof json?.code === "number" ? json.code : 0;
        if (expectedCodes.includes(code)) {
          return json;
        }
        biliCode = code;
        failureMsg = `${apiLabel}返回异常 (code=${code}): ${json?.message || json?.msg || "接口异常"}`;
      } catch (err) {
        if (err?.name === "AbortError") throw err;
        httpStatus =
          typeof err?.httpStatus === "number" ? err.httpStatus : undefined;
        failureMsg = err instanceof Error ? err.message : String(err || "请求失败");
      }

      const is412 = httpStatus === 412 || biliCode === -412;
      const isRateLimited =
        is412 || httpStatus === 429 || biliCode === -352 || biliCode === -509;
      if (is412) {
        last412NoticeAt = Date.now();
      }
      if (biliCode === -352 || is412) {
        forceRefreshWbi = true;
      }

      // 阶段 1：自动退避 / 412 冷却重试
      if (autoRetry < maxAutoRetries) {
        autoRetry += 1;
        const waitMs = is412
          ? autoRetry === 1
            ? 15000
            : 35000
          : isRateLimited
            ? autoRetry === 1
              ? 3000
              : 8000
            : autoRetry === 1
              ? 1500
              : 3500;
        emitBridgeLog(
          cbs,
          "warn",
          "自动重试",
          `${apiLabel}失败（${failureMsg}），等待 ${Math.round(waitMs / 1000)}s 后第 ${autoRetry}/${maxAutoRetries} 次自动重试`,
        );

        if (waitMs >= 3000 && onProgress) {
          await sleepWithCountdown(waitMs, {
            stage,
            isAborted,
            onProgress,
            buildMessage: (sec) =>
              is412
                ? `触发 B 站 412 频控（${apiLabel}），冷却等待 ${sec}s 后自动第 ${autoRetry}/${maxAutoRetries} 次重试...`
                : `${apiLabel}请求受限或失败，等待 ${sec}s 后自动第 ${autoRetry}/${maxAutoRetries} 次重试...`,
          });
        } else {
          onProgress?.({
            stage,
            message: `${apiLabel}请求失败，正在自动第 ${autoRetry}/${maxAutoRetries} 次重试...`,
            current: 0,
          });
          await sleepInterruptibleMs(waitMs, isAborted);
        }
        continue;
      }

      // 阶段 2：自动重试仍失败 -> 弹窗报告错误并交由用户决策（绝不静默忽略）
      if (typeof onRequestFailure === "function") {
        const decision = await askUserOnRequestFailure(onRequestFailure, {
          stage,
          apiLabel,
          message: failureMsg,
          httpStatus,
          biliCode,
          isRateLimited,
          is412,
          autoRetryCount: maxAutoRetries,
          allowSkip,
        });

        if (decision === "retry") {
          autoRetry = 0;
          onProgress?.({
            stage,
            message: `正在重试：${apiLabel}...`,
            current: 0,
          });
          continue;
        }
        if (decision === "wait_retry") {
          autoRetry = 0;
          await sleepWithCountdown(30000, {
            stage,
            isAborted,
            onProgress,
            buildMessage: (sec) =>
              `正在冷却等待 ${sec}s 后重试「${apiLabel}」...`,
          });
          continue;
        }
        if (decision === "skip_continue" && allowSkip) {
          return {
            __meowSkipped: true,
            code: typeof biliCode === "number" ? biliCode : -1,
            httpStatus,
            message: failureMsg,
          };
        }
        throw createAbortError("用户已中止本次拉取操作");
      }

      const finalErr = new Error(failureMsg);
      finalErr.httpStatus = httpStatus;
      finalErr.biliCode = biliCode;
      finalErr.is412 = is412;
      throw finalErr;
    }
  }

  async function gmGetJson(url, options = {}) {
    const apiLabel = options.apiLabel || inferApiLabelFromUrl(url);
    const cbs = options.callbacks || activeInvokeCallbacks || {};
    return await executeRequestWithRetry(
      () =>
        rawGmGetJson(url, {
          ...options,
          callbacks: cbs,
          isAborted: cbs.isAborted,
        }),
      { ...options, callbacks: cbs, apiLabel },
    );
  }

  async function ensureGuestBuvid3(forceRefresh = false) {
    if (!forceRefresh && cachedBuvid3) return cachedBuvid3;
    try {
      const res = await rawGmGetJson(
        "https://api.bilibili.com/x/frontend/finger/spi",
        { auth: { mode: "guest" }, useGuestBuvid: false, timeout: 8000 },
      );
      const b3 = res?.data?.b_3;
      if (typeof b3 === "string" && b3) {
        cachedBuvid3 = b3;
        return cachedBuvid3;
      }
    } catch {
      // 游客 buvid3 获取失败不影响主流程
    }
    return cachedBuvid3 || "";
  }

  async function ensureWbiMixinKey(_auth, forceRefresh = false, callbacks) {
    const now = Date.now();
    if (!forceRefresh && cachedWbi && now - cachedWbi.fetchedAt < 30 * 60_000) {
      return cachedWbi.mixinKey;
    }
    // 实测 /x/web-interface/nav 在无 Cookie 游客态即可完整返回 32 位 WBI 密钥，无需消耗登录态额度
    const nav = await gmGetJson(
      "https://api.bilibili.com/x/web-interface/nav",
      {
        auth: { mode: "guest" },
        callbacks,
        apiLabel: "获取 WBI 签名密钥",
        allowSkip: false,
        expectedCodes: [0, -101],
      },
    );
    const imgUrl = nav?.data?.wbi_img?.img_url || "";
    const subUrl = nav?.data?.wbi_img?.sub_url || "";
    const cut = (u) => {
      const f = u.slice(u.lastIndexOf("/") + 1);
      const d = f.indexOf(".");
      return d > 0 ? f.slice(0, d) : f;
    };
    const orig = cut(imgUrl) + cut(subUrl);
    let mixed = "";
    for (const idx of MIXIN_KEY_ENC_TAB) {
      if (idx < orig.length) mixed += orig[idx];
    }
    const mixinKey = mixed.slice(0, 32);
    if (!mixinKey) {
      throw new Error("未能从 B 站提取 WBI 签名密钥，请稍后重试");
    }
    cachedWbi = { mixinKey, fetchedAt: now };
    return mixinKey;
  }

  function signWbi(params, mixinKey) {
    const entries = Object.entries(params)
      .filter(([, v]) => v !== undefined && v !== null)
      .map(([k, v]) => [k, String(v).replace(/[!'()*]/g, "")]);
    entries.push(["wts", String(Math.floor(Date.now() / 1000))]);
    entries.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    const query = entries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join("&");
    const wRid = md5Hex(`${query}${mixinKey}`);
    return `${query}&w_rid=${wRid}`;
  }

  async function gmGetWbiJson(baseUrl, wbiParams, options = {}) {
    const auth = normalizeAuth(options.auth);
    const apiLabel = options.apiLabel || inferApiLabelFromUrl(baseUrl);
    const cbs = options.callbacks || activeInvokeCallbacks || {};
    return await executeRequestWithRetry(
      async (forceRefreshWbi) => {
        const mixinKey = await ensureWbiMixinKey(auth, forceRefreshWbi, cbs);
        const q = signWbi(wbiParams, mixinKey);
        const sep = baseUrl.includes("?") ? "&" : "?";
        return await rawGmGetJson(`${baseUrl}${sep}${q}`, {
          ...options,
          callbacks: cbs,
          isAborted: cbs.isAborted,
        });
      },
      { ...options, callbacks: cbs, apiLabel },
    );
  }

  // ==========================================================================
  // 三、通用维度采集函数（动态 / 视频 / 全局共用）
  // ==========================================================================
  async function checkAuthStatus(auth, callbacks) {
    const normalized = normalizeAuth(auth);
    if (normalized.mode === "guest") {
      return { isLogin: false, uid: "", uname: "", face: "", level: 0 };
    }
    const nav = await gmGetJson(
      "https://api.bilibili.com/x/web-interface/nav",
      {
        auth: normalized,
        callbacks,
        stage: "detail",
        apiLabel: "校验 B 站登录态",
        allowSkip: false,
        expectedCodes: [0, -101],
      },
    );
    const data = nav?.data || {};
    const isLogin = Boolean(nav?.code === 0 && data.isLogin);
    return {
      isLogin,
      uid: isLogin ? String(data.mid || "") : "",
      uname: isLogin ? String(data.uname || "") : "",
      face: isLogin ? normalizeAvatarUrl(data.face) : "",
      level: isLogin ? Number(data?.level_info?.current_level || 0) : 0,
    };
  }

  async function fetchLiveRoomIdLocal(upMid) {
    try {
      const res = await gmGetJson(
        `https://api.live.bilibili.com/room/v1/Room/getRoomInfoOld?mid=${encodeURIComponent(upMid)}`,
        {
          auth: { mode: "guest" },
          referer: `https://space.bilibili.com/${upMid}/`,
          origin: "https://space.bilibili.com",
          useGuestBuvid: false,
          silentHelper: true,
        },
      );
      if (res?.code === 0) {
        const roomId = Number(res?.data?.roomid || 0);
        if (Number.isFinite(roomId) && roomId > 0) return roomId;
      }
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      // 尝试兜底接口
    }
    try {
      const fallback = await gmGetJson(
        `https://api.live.bilibili.com/live_user/v1/Master/info?uid=${encodeURIComponent(upMid)}`,
        {
          auth: { mode: "guest" },
          referer: `https://space.bilibili.com/${upMid}/`,
          origin: "https://live.bilibili.com",
          useGuestBuvid: false,
          silentHelper: true,
        },
      );
      if (fallback?.code !== 0) return null;
      const roomId = Number(fallback?.data?.room_id || 0);
      return Number.isFinite(roomId) && roomId > 0 ? roomId : null;
    } catch (err) {
      if (err?.name === "AbortError") throw err;
      return null;
    }
  }

  function makeAbortGuard(isAborted) {
    return () => {
      if (typeof isAborted === "function" && isAborted()) {
        const err = new Error("已取消本次拉取操作");
        err.name = "AbortError";
        throw err;
      }
    };
  }

  function extractMedalLighted(obj, guardLevel, extraObj) {
    if (Number(guardLevel || 0) > 0) return true;
    const raw =
      obj?.is_lighted ??
      obj?.is_light ??
      obj?.uinfo_medal?.is_light ??
      extraObj?.is_light ??
      extraObj?.is_lighted ??
      obj?.medal_status;
    if (raw === undefined || raw === null) return undefined;
    return raw === true || Number(raw) === 1;
  }

  /** 通用评论拉取（动态与视频通用，按 oid + type 区分，自动对齐真实页面 web_location） */
  async function fetchCommentsShared({
    oid,
    type,
    upMid,
    referer,
    webLocation,
    totalHint,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
    bonusUserCards,
    extraMedals,
  }) {
    const resolvedWebLocation =
      webLocation || (Number(type) === 1 ? WEB_LOCATION_VIDEO : WEB_LOCATION_OPUS);
    const userMap = new Map();
    const isAborted = callbacks?.isAborted;
    const seenOffsets = new Set();
    let nextOffset = "";
    let page = 0;
    let truncated = false;
    let warning;
    let totalReported = totalHint || 0;

    while (true) {
      assertNotAborted();
      page += 1;
      const env = await gmGetWbiJson(
        "https://api.bilibili.com/x/v2/reply/wbi/main",
        {
          oid,
          type,
          mode: 2,
          plat: 1,
          seek_rpid: "",
          web_location: resolvedWebLocation,
          pagination_str: JSON.stringify({ offset: nextOffset }),
        },
        {
          auth,
          callbacks,
          referer,
          stage: "comments",
          apiLabel: `拉取评论列表（第 ${page} 页）`,
        },
      );
      if (env?.__meowSkipped) {
        warning = `评论第 ${page} 页拉取失败（已由你选择跳过并保留已拉取的 ${userMap.size} 人）：${env.message}`;
        truncated = true;
        break;
      }
      if (env?.code !== 0) {
        warning = `评论拉取在第 ${page} 页中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "接口限制"}`;
        truncated = true;
        break;
      }
      const data = env.data || {};
      const cursor = data.cursor || {};
      if (Number(cursor.all_count || 0) > 0) {
        totalReported = Number(cursor.all_count);
      }
      const replies = Array.isArray(data.replies) ? data.replies : [];
      for (const reply of replies) {
        const member = reply?.member || {};
        const uid = String(member.mid || "");
        if (!uid || userMap.has(uid)) continue;
        const levelVal = Number(member?.level_info?.current_level ?? -1);
        const fansDetail = member?.fans_detail || null;
        // B 站评论接口的 fans_detail 仅返回本评论区 UP 主的粉丝牌（其 uid 字段为评论者自身 UID，而非 UP 主 UID）
        const isTargetMedal = Boolean(
          fansDetail &&
          Number(fansDetail.level || 0) > 0 &&
          Number(fansDetail.medal_id || 0) > 0,
        );
        const ctime = Number(reply?.ctime || 0);
        userMap.set(uid, {
          uid,
          uname: String(member.uname || `UID_${uid}`),
          avatar: normalizeAvatarUrl(member.avatar),
          ...(levelVal >= 0 ? { level: levelVal } : {}),
          ...(isTargetMedal
            ? {
              medalLevel: Number(fansDetail.level || 0),
              medalName: String(fansDetail.medal_name || ""),
              guardLevel: Number(fansDetail.guard_level || 0),
              ...(Number(fansDetail.guard_level || 0) > 0
                ? { medalLighted: true }
                : {}),
            }
            : {}),
          commentText: String(reply?.content?.message || "")
            .trim()
            .slice(0, 120),
          ...(ctime > 0 ? { actionTime: ctime } : {}),
        });
        // 顺带收集该条主评论下已随响应返回的楼中楼预览用户的等级与本 UP 勋章（不改变主评论名单，零额外请求）
        if (Array.isArray(reply?.replies) && (bonusUserCards || extraMedals)) {
          for (const sub of reply.replies) {
            const subMember = sub?.member || {};
            const subUid = String(subMember.mid || "");
            if (!subUid || userMap.has(subUid)) continue;
            const subLv = Number(subMember?.level_info?.current_level ?? -1);
            if (bonusUserCards && subLv >= 0) {
              bonusUserCards.push({
                uid: subUid,
                level: subLv,
                following: null,
                follower: null,
                avatar: normalizeAvatarUrl(subMember.avatar),
                uname: String(subMember.uname || ""),
              });
            }
            const subFans = subMember?.fans_detail || null;
            if (
              extraMedals &&
              upMid &&
              subFans &&
              Number(subFans.level || 0) > 0 &&
              Number(subFans.medal_id || 0) > 0
            ) {
              const subGuardLv = Number(subFans.guard_level || 0);
              extraMedals.push({
                upMid,
                uid: subUid,
                hasMedal: true,
                medalLevel: Number(subFans.level || 0),
                medalName: String(subFans.medal_name || ""),
                medalLighted: subGuardLv > 0 ? true : null,
                guardLevel: subGuardLv,
              });
            }
          }
        }
      }
      onProgress?.({
        stage: "comments",
        message: `正在拉取评论用户（第 ${page} 页，已去重 ${userMap.size} 人）`,
        current: userMap.size,
        total: totalReported || undefined,
      });
      const candidateOffset = String(
        cursor?.pagination_reply?.next_offset || "",
      );
      if (
        cursor.is_end ||
        !candidateOffset ||
        candidateOffset === nextOffset ||
        seenOffsets.has(candidateOffset) ||
        replies.length === 0
      ) {
        break;
      }
      seenOffsets.add(candidateOffset);
      nextOffset = candidateOffset;
      if (page % 30 === 0) {
        await sleepWithCountdown(2500, {
          stage: "comments",
          isAborted,
          onProgress,
          buildMessage: (sec) =>
            `已连续拉取 ${page} 页评论（已去重 ${userMap.size} 人），防风控短暂冷却 ${sec}s...`,
        });
      } else {
        await sleepWithJitter(270);
      }
    }

    return {
      users: Array.from(userMap.values()),
      fetchedAt: Date.now(),
      truncated,
      totalReported,
      ...(warning ? { warning } : {}),
    };
  }

  /**
   * 通用动态互动拉取（严格完整，绝不缓存可能丢数据的接口结果）：
   * - 转发（detail/forward）：B 站唯一按 id_str 完整翻页到底的权威转发接口，只要勾选转发就固定走它；
   * - 点赞（detail/reaction）：仅用于拉取「赞了」列表。该接口附带的「转发了」存在 B 站服务端窗口截断/丢数据风险，
   *   因此绝不拿它替代 detail/forward，也不写入转发缓存。
   */
  async function fetchDynamicReactionsShared({
    dynamicId,
    needLikes,
    needReposts,
    forwardHint,
    likeHint,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    const likesMap = new Map();
    const repostsMap = new Map();
    const isAborted = callbacks?.isAborted;
    let likesTruncated = false;
    let repostsTruncated = false;
    let likesWarning;
    let repostsWarning;

    // 1) 转发列表：始终走完整的 detail/forward，绝不用 detail/reaction 替代或顺带缓存
    if (needReposts) {
      let fOffset = "";
      let fPage = 0;
      let rawForwardCount = 0;
      const seenOffsets = new Set();
      const seenForwardIds = new Set();

      while (true) {
        assertNotAborted();
        fPage += 1;
        const query = new URLSearchParams({
          id: dynamicId,
          web_location: WEB_LOCATION_OPUS,
        });
        if (fOffset) query.set("offset", fOffset);
        const env = await gmGetJson(
          `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail/forward?${query.toString()}`,
          {
            auth,
            callbacks,
            referer: `https://www.bilibili.com/opus/${dynamicId}`,
            timeout: 12000,
            stage: "reposts",
            apiLabel: `拉取转发列表（第 ${fPage} 页）`,
          },
        );
        if (env?.__meowSkipped) {
          repostsTruncated = true;
          repostsWarning = `转发列表第 ${fPage} 页加载失败（已由你确认跳过并保留已拉取的 ${repostsMap.size} 人）：${env.message}`;
          break;
        }
        if (env?.code !== 0) {
          repostsTruncated = true;
          repostsWarning = `转发列表在第 ${fPage} 页中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "接口异常"}`;
          break;
        }
        const data = env.data || {};
        const items = Array.isArray(data.items) ? data.items : [];
        let freshForwardRecords = 0;
        for (const it of items) {
          const fwdId = String(it?.id_str || "");
          if (fwdId) {
            if (!seenForwardIds.has(fwdId)) {
              seenForwardIds.add(fwdId);
              freshForwardRecords += 1;
              rawForwardCount += 1;
            }
          } else {
            freshForwardRecords += 1;
            rawForwardCount += 1;
          }
          const u = it?.user || {};
          const uid = String(u.mid || it?.mid || "");
          if (!uid || repostsMap.has(uid)) continue;
          repostsMap.set(uid, {
            uid,
            uname: String(u.name || it?.name || `UID_${uid}`),
            avatar: normalizeAvatarUrl(u.face || it?.face),
          });
        }
        onProgress?.({
          stage: "reposts",
          message: `正在拉取完整转发列表（第 ${fPage} 页，原始 ${rawForwardCount} 条 / 去重 ${repostsMap.size} 人）`,
          current: repostsMap.size,
          total: forwardHint || undefined,
        });

        const nextOffset = String(data.offset || "");
        if (
          !data.has_more ||
          !nextOffset ||
          items.length === 0 ||
          nextOffset === fOffset ||
          seenOffsets.has(nextOffset) ||
          freshForwardRecords === 0
        ) {
          emitBridgeLog(
            callbacks,
            "ok",
            "转发采集",
            `detail/forward 完整翻页结束（共 ${fPage} 页，原始转发 ${rawForwardCount} 条，去重 ${repostsMap.size} 人${forwardHint ? `，动态计数 ${forwardHint}` : ""}）`,
          );
          break;
        }

        seenOffsets.add(nextOffset);
        fOffset = nextOffset;

        // detail/forward 对短时高频翻页敏感，每 12 页自动温和冷却 3.5 秒，平稳跑完全部页数防 412
        if (fPage % 12 === 0) {
          await sleepWithCountdown(3500, {
            stage: "reposts",
            isAborted,
            onProgress,
            buildMessage: (sec) =>
              `已连续拉取 ${fPage} 页转发列表（去重 ${repostsMap.size} 人），防 B 站 412 冷却 ${sec}s...`,
          });
        } else {
          await sleepWithJitter(520);
        }
      }
    }

    // 2) 点赞列表：仅当勾选点赞时拉取 detail/reaction，仅收集「赞了」记录
    if (needLikes) {
      let offset = "";
      let page = 0;
      const seenOffsets = new Set();
      const seenLikeUids = new Set();

      while (true) {
        assertNotAborted();
        page += 1;
        const query = new URLSearchParams({
          id: dynamicId,
          web_location: WEB_LOCATION_OPUS,
        });
        if (offset) query.set("offset", offset);
        const env = await gmGetJson(
          `https://api.bilibili.com/x/polymer/web-dynamic/v1/detail/reaction?${query.toString()}`,
          {
            auth,
            callbacks,
            referer: `https://www.bilibili.com/opus/${dynamicId}`,
            timeout: 12000,
            stage: "likes",
            apiLabel: `拉取点赞列表（第 ${page} 页）`,
          },
        );
        if (env?.__meowSkipped) {
          likesWarning = `点赞列表第 ${page} 页拉取失败（已由你确认跳过并保留已拉取的 ${likesMap.size} 人）：${env.message}`;
          likesTruncated = true;
          break;
        }
        if (env?.code !== 0) {
          likesWarning = `点赞列表在第 ${page} 页中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "接口限制"}`;
          likesTruncated = true;
          break;
        }
        const data = env.data || {};
        const items = Array.isArray(data.items) ? data.items : [];
        for (const it of items) {
          const uid = String(it?.mid || "");
          if (!uid || seenLikeUids.has(uid)) continue;
          const rawAction = String(it?.action || "");
          const action = rawAction.toUpperCase();
          const desc = String(it?.desc || "");
          const isLike =
            rawAction.includes("赞") ||
            action.includes("LIKE") ||
            desc.includes("赞");
          if (!isLike) continue;
          seenLikeUids.add(uid);
          likesMap.set(uid, {
            uid,
            uname: String(it?.name || `UID_${uid}`),
            avatar: normalizeAvatarUrl(it?.face),
          });
        }
        onProgress?.({
          stage: "likes",
          message: `正在拉取点赞列表（第 ${page} 页，点赞 ${likesMap.size} 人）`,
          current: likesMap.size,
          total: likeHint || undefined,
        });

        const nextOffset = String(data.offset || "");
        let parsedCursor = null;
        try {
          if (nextOffset.startsWith("{")) parsedCursor = JSON.parse(nextOffset);
        } catch {
          parsedCursor = null;
        }
        if (
          !data.has_more ||
          !nextOffset ||
          items.length === 0 ||
          nextOffset === offset ||
          seenOffsets.has(nextOffset) ||
          (parsedCursor && Number(parsedCursor.like) === -1)
        ) {
          emitBridgeLog(
            callbacks,
            "ok",
            "点赞采集",
            `detail/reaction 结束（共 ${page} 页，点赞去重 ${likesMap.size} 人${likeHint ? `/${likeHint}` : ""}）`,
          );
          break;
        }

        seenOffsets.add(nextOffset);
        offset = nextOffset;
        if (page % 25 === 0) {
          await sleepWithCountdown(2500, {
            stage: "likes",
            isAborted,
            onProgress,
            buildMessage: (sec) =>
              `已连续拉取 ${page} 页点赞列表（已获取 ${likesMap.size} 人），防风控短暂冷却 ${sec}s...`,
          });
        } else {
          await sleepWithJitter(280);
        }
      }
    }

    const warningList = [repostsWarning, likesWarning].filter(Boolean);
    return {
      likesMap,
      repostsMap,
      truncated: likesTruncated || repostsTruncated,
      likesTruncated,
      repostsTruncated,
      warning: warningList.length > 0 ? warningList.join("；") : undefined,
      likesWarning,
      repostsWarning,
    };
  }

  /** 通用大航海舰长榜拉取 */
  async function fetchGuardsShared({
    upMid,
    roomId,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    if (!roomId) {
      return {
        users: [],
        fetchedAt: Date.now(),
        truncated: false,
        warning: "未检测到该 UP 主关联的直播间，大航海舰长列表为空",
      };
    }
    const isAborted = callbacks?.isAborted;
    const userMap = new Map();
    let page = 1;
    let totalPage = 1;
    let totalReported = 0;
    let truncated = false;
    let warning;

    while (page <= totalPage) {
      assertNotAborted();
      const query = new URLSearchParams({
        roomid: String(roomId),
        ruid: upMid,
        page: String(page),
        page_size: "29",
        typ: "0",
      });
      // 实测大航海舰长榜全分页不依赖登录态且无截断，统一走无 Cookie 游客态保护账号安全
      const env = await gmGetJson(
        `https://api.live.bilibili.com/xlive/app-room/v2/guardTab/topListNew?${query.toString()}`,
        {
          auth: { mode: "guest" },
          callbacks,
          referer: `https://live.bilibili.com/${roomId}`,
          origin: "https://live.bilibili.com",
          stage: "guards",
          apiLabel: `拉取大航海舰长榜（第 ${page} 页）`,
        },
      );
      if (env?.__meowSkipped) {
        warning = `大航海舰长榜第 ${page} 页拉取失败（已由你确认跳过并保留已拉取的 ${userMap.size} 人）：${env.message}`;
        truncated = true;
        break;
      }
      if (env?.code !== 0) {
        warning = `拉取大航海列表中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "未知错误"}`;
        truncated = true;
        break;
      }
      const data = env.data || {};
      const info = data.info || {};
      totalReported = Number(info.num || totalReported);
      totalPage = Math.max(1, Number(info.page || totalPage));
      const combined =
        page === 1
          ? [
            ...(Array.isArray(data.top3) ? data.top3 : []),
            ...(Array.isArray(data.list) ? data.list : []),
          ]
          : Array.isArray(data.list)
            ? data.list
            : [];
      for (const it of combined) {
        const uinfo = it?.uinfo || {};
        const base = uinfo.base || {};
        const guardObj = uinfo.guard || {};
        const medalObj = uinfo.medal || {};
        const uid = String(it?.uid || uinfo.uid || "");
        if (!uid || userMap.has(uid)) continue;
        const guardLevel =
          Number(it?.guard_level || 0) || Number(guardObj.level || 3);
        userMap.set(uid, {
          uid,
          uname: String(it?.username || base.name || `UID_${uid}`),
          avatar: normalizeAvatarUrl(it?.face || base.face),
          guardLevel,
          medalLevel: Number(medalObj.level || 0) || undefined,
          medalName: String(medalObj.name || "") || undefined,
          medalLighted: true,
        });
      }
      onProgress?.({
        stage: "guards",
        message: `正在拉取大航海舰长榜（第 ${page}/${totalPage} 页，已获取 ${userMap.size} 人）`,
        current: userMap.size,
        total: totalReported || undefined,
      });
      if (combined.length === 0) break;
      page += 1;
      if (page <= totalPage) {
        if ((page - 1) % 25 === 0) {
          await sleepWithCountdown(2500, {
            stage: "guards",
            isAborted,
            onProgress,
            buildMessage: (sec) =>
              `已连续拉取 ${page - 1}/${totalPage} 页大航海舰长榜，短暂冷却 ${sec}s...`,
          });
        } else {
          await sleepWithJitter(230);
        }
      }
    }

    return {
      users: Array.from(userMap.values()),
      fetchedAt: Date.now(),
      truncated,
      totalReported,
      ...(warning ? { warning } : {}),
    };
  }

  /** 通用直播间粉丝团成员榜拉取（灯牌无论点亮或熄灭均计入，跳过已缓存灯牌 UID，并回传正负查询记录） */
  async function fetchFansClubShared({
    upMid,
    roomId,
    candidateUids,
    cachedMedalUids,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    const isAborted = callbacks?.isAborted;
    const userMap = new Map();
    const checkedMedals = [];
    const extraMedals = [];
    const bonusUserCards = [];
    const cachedMedalSet = new Set(
      Array.isArray(cachedMedalUids) ? cachedMedalUids.map((x) => String(x)) : [],
    );
    let page = 1;
    let totalReported = 0;
    let truncated = false;
    let warning;

    let minRankLevel = Infinity;
    while (true) {
      assertNotAborted();
      const query = new URLSearchParams({
        ruid: upMid,
        page: String(page),
        page_size: "30",
      });
      // 实测直播间粉丝团活跃榜全分页不依赖登录态且无截断，统一走无 Cookie 游客态
      const env = await gmGetJson(
        `https://api.live.bilibili.com/xlive/general-interface/v1/rank/getFansMembersRank?${query.toString()}`,
        {
          auth: { mode: "guest" },
          callbacks,
          referer: roomId
            ? `https://live.bilibili.com/${roomId}`
            : "https://live.bilibili.com/",
          origin: "https://live.bilibili.com",
          stage: "fansClub",
          apiLabel: `拉取粉丝团成员榜（第 ${page} 页）`,
        },
      );
      if (env?.__meowSkipped) {
        warning = `粉丝团成员榜第 ${page} 页拉取失败（已由你确认跳过并保留已拉取的 ${userMap.size} 人）：${env.message}`;
        truncated = true;
        break;
      }
      if (env?.code !== 0) {
        warning = `拉取粉丝团成员中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "未知错误"}`;
        truncated = true;
        break;
      }
      const data = env.data || {};
      totalReported = Number(data.num || totalReported);
      const items = Array.isArray(data.item) ? data.item : [];
      let addedOnPage = 0;
      for (const it of items) {
        const uid = String(it?.uid || "");
        if (!uid || userMap.has(uid)) continue;
        // getFansMembersRank 为 UP 主当前点亮中的活跃粉丝团榜单，点亮字段位于 uinfo_medal.is_light
        const guardLv = Number(it?.guard_level || 0);
        const lv = Number(it?.level || 0);
        if (lv > 0 && lv < minRankLevel) minRankLevel = lv;
        const litVal = extractMedalLighted(it, guardLv, it?.uinfo_medal);
        userMap.set(uid, {
          uid,
          uname: String(it?.name || `UID_${uid}`),
          avatar: normalizeAvatarUrl(it?.face),
          medalLevel: lv || undefined,
          medalName: String(it?.medal_name || "") || undefined,
          guardLevel: guardLv,
          medalLighted: litVal !== undefined ? litVal : true,
        });
        addedOnPage += 1;
      }
      onProgress?.({
        stage: "fansClub",
        message: `正在拉取粉丝团成员（第 ${page} 页，已获取 ${userMap.size} 人）`,
        current: userMap.size,
        total: totalReported || undefined,
      });
      if (
        items.length < 30 ||
        addedOnPage === 0 ||
        (totalReported > 0 && userMap.size >= totalReported)
      ) {
        break;
      }
      page += 1;
      if ((page - 1) % 25 === 0) {
        await sleepWithCountdown(2500, {
          stage: "fansClub",
          isAborted,
          onProgress,
          buildMessage: (sec) =>
            `已连续拉取 ${page - 1} 页粉丝团活跃榜（已获取 ${userMap.size} 人），短暂冷却 ${sec}s...`,
        });
      } else {
        await sleepWithJitter(230);
      }
    }

    const rankFetchedCount = userMap.size;
    const rankTruncated = totalReported > rankFetchedCount;

    // 针对所有未出现在活跃榜且本地未缓存过灯牌结论的候选人完整补查勋章墙（不截断人数）
    const extraCandidates = Array.isArray(candidateUids)
      ? candidateUids.filter(
        (uid) => uid && !userMap.has(uid) && !cachedMedalSet.has(uid),
      )
      : [];

    if (auth.mode !== "guest" && extraCandidates.length > 0) {
      let checked = 0;
      for (const uid of extraCandidates) {
        assertNotAborted();
        checked += 1;
        const wallEnv = await gmGetJson(
          `https://api.live.bilibili.com/xlive/web-ucenter/user/MedalWall?target_id=${encodeURIComponent(uid)}`,
          {
            auth,
            callbacks,
            referer: `https://space.bilibili.com/${uid}`,
            origin: "https://space.bilibili.com",
            stage: "fansClub",
            apiLabel: `补查用户粉丝勋章（UID ${uid}，第 ${checked}/${extraCandidates.length} 位）`,
          },
        );
        if (wallEnv?.__meowSkipped) {
          warning =
            warning ||
            `部分候选人粉丝勋章补查失败并已由你选择跳过（如 UID ${uid}）`;
        } else if (wallEnv?.code === 0) {
          const wallData = wallEnv.data || {};
          const medals = Array.isArray(wallData.list) ? wallData.list : [];
          const wallUname = String(wallData.name || "");
          const wallAvatar = normalizeAvatarUrl(wallData.icon || "");
          if (wallUname || wallAvatar) {
            bonusUserCards.push({
              uid,
              level: null,
              following: null,
              follower: null,
              avatar: wallAvatar,
              uname: wallUname,
            });
          }
          // 顺带收集该用户在全 B 站其他 UP 主处的全部粉丝勋章，一并缓存不浪费
          for (const m of medals) {
            const info = m?.medal_info;
            const otherUp = String(info?.target_id || "");
            if (!otherUp || otherUp === upMid) continue;
            const otherGuardLv = Number(info?.guard_level || 0);
            const otherLv = Number(info?.level || 0);
            if (otherLv <= 0 && otherGuardLv <= 0) continue;
            extraMedals.push({
              upMid: otherUp,
              uid,
              hasMedal: true,
              medalLevel: otherLv,
              medalName: String(info?.medal_name || ""),
              medalLighted: otherGuardLv > 0 ? true : null,
              guardLevel: otherGuardLv,
            });
          }
          const matched = medals.find(
            (m) => String(m?.medal_info?.target_id || "") === upMid,
          );
          if (matched?.medal_info) {
            const info = matched.medal_info;
            const guardLv = Number(info.guard_level || 0);
            const medalLv = Number(info.level || 0);
            const medalName = String(info.medal_name || "");
            // B 站 MedalWall 对已熄灭灯牌也会固定返回 uinfo_medal.is_light=1；
            // 由于该用户不在活跃点亮榜 getFansMembersRank 中，非大航海成员若榜单未截断或等级高于榜尾即可确认为已熄灭
            const medalLighted =
              guardLv > 0
                ? true
                : !rankTruncated || medalLv > minRankLevel
                  ? false
                  : false;
            userMap.set(uid, {
              uid,
              uname: wallUname || `UID_${uid}`,
              avatar: wallAvatar,
              medalLevel: medalLv || undefined,
              medalName: medalName || undefined,
              guardLevel: guardLv,
              medalLighted,
            });
            checkedMedals.push({
              uid,
              hasMedal: true,
              medalLevel: medalLv,
              medalName,
              medalLighted,
              guardLevel: guardLv,
            });
          } else {
            // 明确缓存「没有该 UP 主的灯牌」，24 小时内绝不重复查 MedalWall
            checkedMedals.push({
              uid,
              hasMedal: false,
              medalLevel: 0,
              medalName: "",
              medalLighted: false,
              guardLevel: 0,
            });
          }
        }
        if (checked % 4 === 0 || checked === extraCandidates.length) {
          onProgress?.({
            stage: "fansClub",
            message: `正在补查候选人粉丝勋章（含熄灭灯牌 ${checked}/${extraCandidates.length}）`,
            current: checked,
            total: extraCandidates.length,
          });
        }
        await sleepWithJitter(180);
      }
    }

    if (rankTruncated) {
      truncated = true;
      warning =
        warning ||
        `粉丝团活跃成员 ${totalReported} 人，受 B 站榜单分页深度限制已拉取前 ${rankFetchedCount} 人（互动候选人已自动补查勋章墙，包含已熄灭灯牌）。`;
    }

    return {
      dimension: {
        users: Array.from(userMap.values()),
        fetchedAt: Date.now(),
        truncated,
        totalReported,
        ...(warning ? { warning } : {}),
      },
      checkedMedals,
      extraMedals,
      bonusUserCards,
    };
  }

  /**
   * UP 主本人快速通道：完全跳过粉丝列表翻页，按 20 人/批直查 x/relation/interrelations
   * - is_followed === true && attribute === 0（单向粉丝）：mtime 直接等于对方关注我的精确时间戳
   * - is_followed === true && attribute !== 0（互相关注）：仅对这极少数人补查 acc/relation 获取精确 be_relation.mtime
   * - 若某批 interrelations 异常，自动降级对该批单查 acc/relation 兜底
   */
  async function verifyFollowersByInterrelations({
    upMid,
    candidateUids,
    cachedRelationUids,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    const userMap = new Map();
    const checkedRelations = [];
    const cachedRelSet = new Set(
      Array.isArray(cachedRelationUids)
        ? cachedRelationUids.map((x) => String(x))
        : [],
    );

    const uniquePending = [];
    const seen = new Set();
    for (const raw of Array.isArray(candidateUids) ? candidateUids : []) {
      const uid = String(raw || "").trim();
      if (
        !uid ||
        !/^\d+$/.test(uid) ||
        uid === String(upMid) ||
        cachedRelSet.has(uid) ||
        seen.has(uid)
      ) {
        continue;
      }
      seen.add(uid);
      uniquePending.push(uid);
    }

    const truncated = false;
    const unchecked = uniquePending;
    if (unchecked.length === 0) {
      return { userMap, checkedRelations, truncated: false, warning: undefined };
    }

    const mutualQueue = [];
    const fallbackSingleQueue = [];
    let processed = 0;

    onProgress?.({
      stage: "followers",
      message: `正在通过快速通道批量核验关注状态（0/${unchecked.length}）`,
      current: 0,
      total: unchecked.length,
    });

    let skippedFastCount = 0;

    for (let i = 0; i < unchecked.length; i += FAST_RELATION_BATCH_SIZE) {
      assertNotAborted();
      const batch = unchecked.slice(i, i + FAST_RELATION_BATCH_SIZE);
      const env = await gmGetJson(
        `https://api.bilibili.com/x/relation/interrelations?fids=${batch.join(",")}&web_location=${WEB_LOCATION_SPACE}`,
        {
          auth,
          callbacks,
          referer: `https://space.bilibili.com/${upMid}/fans/fans`,
          timeout: 10000,
          stage: "followers",
          apiLabel: `批量核验关注状态（第 ${Math.floor(i / FAST_RELATION_BATCH_SIZE) + 1} 批，共 ${batch.length} 人）`,
        },
      );
      if (env?.__meowSkipped) {
        skippedFastCount += batch.length;
      } else if (env?.code === 0 && env?.data && typeof env.data === "object") {
        for (const uid of batch) {
          const rec = env.data[uid];
          if (!rec || typeof rec !== "object") {
            fallbackSingleQueue.push(uid);
            continue;
          }
          const isFollowed = Boolean(rec.is_followed);
          const attr = Number(rec.attribute || 0);
          const mtime = Number(rec.mtime || 0) || 0;
          if (!isFollowed) {
            checkedRelations.push({ uid, followed: false });
          } else if (attr === 0) {
            // 普通单向粉丝：interrelations.mtime 即对方关注我的精确时间戳
            checkedRelations.push({
              uid,
              followed: true,
              ...(mtime > 0 ? { followTime: mtime } : {}),
            });
            userMap.set(uid, {
              uid,
              uname: `UID_${uid}`,
              avatar: "",
              actionTime: mtime || undefined,
            });
          } else {
            // 互相关注（attribute === 6）：interrelations.mtime 是我关注对方的时间，需补查 be_relation.mtime
            mutualQueue.push({ uid, fallbackMtime: mtime });
          }
        }
      } else {
        fallbackSingleQueue.push(...batch);
      }

      processed += batch.length;
      onProgress?.({
        stage: "followers",
        message: `正在通过快速通道批量核验关注状态（${processed}/${unchecked.length}，已命中粉丝 ${userMap.size + mutualQueue.length} 人）`,
        current: processed,
        total: unchecked.length,
      });

      if (i + FAST_RELATION_BATCH_SIZE < unchecked.length) {
        await sleepWithJitter(170);
      }
    }

    // 对极少数互关好友补查精确的 be_relation.mtime
    if (mutualQueue.length > 0) {
      let mDone = 0;
      for (const item of mutualQueue) {
        assertNotAborted();
        mDone += 1;
        let followed = true;
        let resolvedMtime = item.fallbackMtime;
        const relEnv = await gmGetWbiJson(
          "https://api.bilibili.com/x/space/wbi/acc/relation",
          { mid: item.uid, web_location: WEB_LOCATION_SPACE },
          {
            auth,
            callbacks,
            referer: `https://space.bilibili.com/${item.uid}`,
            timeout: 10000,
            stage: "followers",
            apiLabel: `校准互关好友关注时间（UID ${item.uid}，第 ${mDone}/${mutualQueue.length} 位）`,
          },
        );
        if (relEnv?.__meowSkipped) {
          // 用户明确选择跳过校准，保留 interrelations 的关注结论与兜底时间戳
          skippedFastCount += 1;
        } else if (relEnv?.code === 0) {
          const beRel = relEnv?.data?.be_relation || {};
          const beAttr = Number(beRel.attribute || 0);
          followed = beAttr === 2 || beAttr === 6;
          const beMtime = Number(beRel.mtime || 0) || 0;
          if (beMtime > 0) resolvedMtime = beMtime;
        }
        checkedRelations.push({
          uid: item.uid,
          followed,
          ...(followed && resolvedMtime > 0
            ? { followTime: resolvedMtime }
            : {}),
        });
        if (followed) {
          userMap.set(item.uid, {
            uid: item.uid,
            uname: `UID_${item.uid}`,
            avatar: "",
            actionTime: resolvedMtime || undefined,
          });
        }
        if (mDone % 3 === 0 || mDone === mutualQueue.length) {
          onProgress?.({
            stage: "followers",
            message: `正在校准互关好友精确关注时间（${mDone}/${mutualQueue.length}）`,
            current: mDone,
            total: mutualQueue.length,
          });
        }
        if (mDone < mutualQueue.length) {
          await sleepWithJitter(180);
        }
      }
    }

    // 若批量响应中缺少个别 UID，自动单查 acc/relation 补齐
    if (fallbackSingleQueue.length > 0) {
      let fDone = 0;
      for (const uid of fallbackSingleQueue) {
        assertNotAborted();
        fDone += 1;
        const relEnv = await gmGetWbiJson(
          "https://api.bilibili.com/x/space/wbi/acc/relation",
          { mid: uid, web_location: WEB_LOCATION_SPACE },
          {
            auth,
            callbacks,
            referer: `https://space.bilibili.com/${uid}`,
            timeout: 10000,
            stage: "followers",
            apiLabel: `单查关注关系（UID ${uid}，第 ${fDone}/${fallbackSingleQueue.length} 位）`,
          },
        );
        if (relEnv?.__meowSkipped) {
          skippedFastCount += 1;
        } else if (relEnv?.code === 0) {
          const beRel = relEnv?.data?.be_relation || {};
          const attr = Number(beRel.attribute || 0);
          const followed = attr === 2 || attr === 6;
          const mtime = Number(beRel.mtime || 0) || 0;
          checkedRelations.push({
            uid,
            followed,
            ...(followed && mtime > 0 ? { followTime: mtime } : {}),
          });
          if (followed) {
            userMap.set(uid, {
              uid,
              uname: `UID_${uid}`,
              avatar: "",
              actionTime: mtime || undefined,
            });
          }
        }
        if (fDone % 3 === 0 || fDone === fallbackSingleQueue.length) {
          onProgress?.({
            stage: "followers",
            message: `正在兜底核验关注状态（${fDone}/${fallbackSingleQueue.length}）`,
            current: fDone,
            total: fallbackSingleQueue.length,
          });
        }
        if (fDone < fallbackSingleQueue.length) {
          await sleepWithJitter(190);
        }
      }
    }

    const warnings = [];
    if (skippedFastCount > 0) {
      warnings.push(
        `快速通道核验中有 ${skippedFastCount} 位候选人因接口异常已由你选择跳过继续`,
      );
    }
    const warning = warnings.length > 0 ? warnings.join("；") : undefined;

    return { userMap, checkedRelations, truncated, warning };
  }

  /** 通用 UP 主粉丝拉取（支持 UP 本人快速通道批量直查，或常规粉丝列表遍历 + 精准补验） */
  async function fetchFollowersShared({
    upMid,
    isCookieOwnerUp,
    navUid,
    candidateUids,
    cachedRelationUids,
    fastFollowerCheck = false,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    // UP 主本人开启快速通道：直接按候选人批量核验关注状态，完全跳过粉丝列表翻页
    if (fastFollowerCheck && isCookieOwnerUp) {
      const fastRes = await verifyFollowersByInterrelations({
        upMid,
        candidateUids,
        cachedRelationUids,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      return {
        dimension: {
          users: Array.from(fastRes.userMap.values()),
          fetchedAt: Date.now(),
          truncated: fastRes.truncated,
          partialCandidateScoped: true,
          ...(fastRes.warning ? { warning: fastRes.warning } : {}),
        },
        checkedRelations: fastRes.checkedRelations,
      };
    }

    const userMap = new Map();
    const checkedRelations = [];
    const cachedRelSet = new Set(
      Array.isArray(cachedRelationUids)
        ? cachedRelationUids.map((x) => String(x))
        : [],
    );
    let pn = 1;
    let totalReported = 0;
    let truncated = false;
    let warning;
    const maxFansPages = isCookieOwnerUp ? 20 : 5;

    onProgress?.({
      stage: "followers",
      message: "正在拉取 UP 主粉丝列表...",
      current: 0,
    });

    while (pn <= maxFansPages) {
      assertNotAborted();
      const query = new URLSearchParams({
        vmid: upMid,
        pn: String(pn),
        ps: "50",
        order: "desc",
        gaia_source: "main_web",
        web_location: WEB_LOCATION_SPACE,
      });
      const env = await gmGetJson(
        `https://api.bilibili.com/x/relation/fans?${query.toString()}`,
        {
          auth,
          callbacks,
          referer: `https://space.bilibili.com/${upMid}/fans/fans`,
          stage: "followers",
          apiLabel: `拉取 UP 主粉丝列表（第 ${pn} 页）`,
          expectedCodes: [0, 22118, 22007],
        },
      );
      if (env?.__meowSkipped) {
        warning = `粉丝列表第 ${pn} 页请求失败（已由你选择跳过并保留已拉取的 ${userMap.size} 人）：${env.message}`;
        truncated = true;
        break;
      }
      if (env?.code === 22118) {
        warning =
          "该 UP 主已设置粉丝列表隐私不可见（code=22118），无法直接翻页拉取";
        truncated = true;
        break;
      }
      if (env?.code === 22007) {
        truncated = true;
        break;
      }
      if (env?.code !== 0) {
        warning = `拉取粉丝列表中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "权限受限"}`;
        truncated = true;
        break;
      }
      const data = env.data || {};
      totalReported = Number(data.total || totalReported);
      const list = Array.isArray(data.list) ? data.list : [];
      for (const u of list) {
        const uid = String(u?.mid || "");
        if (!uid || userMap.has(uid)) continue;
        userMap.set(uid, {
          uid,
          uname: String(u?.uname || `UID_${uid}`),
          avatar: normalizeAvatarUrl(u?.face),
          actionTime: Number(u?.mtime || 0) || undefined,
        });
      }
      onProgress?.({
        stage: "followers",
        message: `正在拉取 UP 主粉丝列表（第 ${pn} 页，已获取 ${userMap.size} 人）`,
        current: userMap.size,
        total: totalReported || undefined,
      });
      if (
        list.length === 0 ||
        (totalReported > 0 && userMap.size >= totalReported)
      ) {
        break;
      }
      pn += 1;
      await sleepWithJitter(230);
    }

    if (totalReported > userMap.size) {
      truncated = true;
    }

    if (isCookieOwnerUp && truncated && candidateUids.length > 0) {
      const unchecked = candidateUids.filter(
        (uid) => !userMap.has(uid) && !cachedRelSet.has(uid),
      );
      let checked = 0;
      let skippedVerify = 0;
      for (const uid of unchecked) {
        assertNotAborted();
        checked += 1;
        const relEnv = await gmGetWbiJson(
          "https://api.bilibili.com/x/space/wbi/acc/relation",
          { mid: uid, web_location: WEB_LOCATION_SPACE },
          {
            auth,
            callbacks,
            referer: `https://space.bilibili.com/${uid}`,
            stage: "followers",
            apiLabel: `精准核验关注状态（UID ${uid}，第 ${checked}/${unchecked.length} 位）`,
          },
        );
        if (relEnv?.__meowSkipped) {
          skippedVerify += 1;
          warning =
            warning || `部分候选人关注核验失败并已由你选择跳过（如 UID ${uid}）`;
        } else if (relEnv?.code === 0) {
          const beRel = relEnv?.data?.be_relation || {};
          const attr = Number(beRel.attribute || 0);
          const followed = attr === 2 || attr === 6;
          const mtime = Number(beRel.mtime || 0) || 0;
          checkedRelations.push({
            uid,
            followed,
            ...(followed && mtime > 0 ? { followTime: mtime } : {}),
          });
          if (followed) {
            userMap.set(uid, {
              uid,
              uname: `UID_${uid}`,
              avatar: "",
              actionTime: mtime || undefined,
            });
          }
        }
        if (checked % 3 === 0 || checked === unchecked.length) {
          onProgress?.({
            stage: "followers",
            message: `正在以 UP 主本人身份精准核验关注状态 (${checked}/${unchecked.length})`,
            current: checked,
            total: unchecked.length,
          });
        }
        await sleepWithJitter(210);
      }
      if (skippedVerify === 0) {
        truncated = false;
        warning = undefined;
      }
    } else if (isCookieOwnerUp && truncated && candidateUids.length === 0) {
      warning =
        warning ||
        `受 B 站粉丝接口分页上限限制，纯全局粉丝抽选最多返回最新 ${userMap.size} 位粉丝（当前总粉丝 ${totalReported} 人）。`;
    } else if (!isCookieOwnerUp && truncated) {
      warning =
        warning ||
        `当前登录账号（UID ${navUid || "未登录"}）并非该 UP 主（UID ${upMid}），B 站接口仅返回最新 ${userMap.size} 位粉丝。`;
    }

    return {
      dimension: {
        users: Array.from(userMap.values()),
        fetchedAt: Date.now(),
        truncated,
        totalReported,
        ...(warning ? { warning } : {}),
      },
      checkedRelations,
    };
  }

  function extractTextSnippet(moduleDynamic) {
    const descText = String(moduleDynamic?.desc?.text || "").trim();
    if (descText) return descText.slice(0, 140);
    const opus = moduleDynamic?.major?.opus || {};
    const title = String(opus.title || "").trim();
    const summary = String(opus?.summary?.text || "").trim();
    const combined = [title, summary].filter(Boolean).join(" · ");
    if (combined) return combined.slice(0, 140);
    const archiveTitle = String(
      moduleDynamic?.major?.archive?.title || "",
    ).trim();
    return archiveTitle.slice(0, 140);
  }

  /** 模式 1：动态抽选全量本机采集 */
  async function collectDynamicLocally(params, callbacks) {
    const opusId = String(params?.opusId || "").trim();
    const dimensions = Array.isArray(params?.dimensions)
      ? params.dimensions
      : [];
    const auth = normalizeAuth(params?.auth);
    const onProgress = callbacks?.onProgress;
    const assertNotAborted = makeAbortGuard(callbacks?.isAborted);

    if (!/^\d{15,22}$/.test(opusId)) {
      throw new Error("动态 ID 格式不正确");
    }

    const navStatus = await checkAuthStatus(auth, callbacks);
    if (auth.mode !== "guest" && !navStatus.isLogin) {
      throw new Error(
        auth.mode === "browser"
          ? "当前浏览器尚未登录 bilibili.com，请先登录 B 站后再试，或切换为手动填写 Cookie"
          : "手动填写的 Cookie 无效或已过期，请重新获取含 SESSDATA 的完整 Cookie",
      );
    }
    assertNotAborted();

    onProgress?.({
      stage: "detail",
      message: `正在解析动态 ${opusId} 详情与 UP 主信息...`,
      current: 0,
      total: 1,
    });

    // 实测公开动态详情不依赖登录态，优先走无 Cookie 游客态；仅当非公开/需登录可见时再用登录态兜底
    const detailParams = {
      id: opusId,
      timezone_offset: -480,
      platform: "web",
      gaia_source: "main_web",
      features: DYNAMIC_DETAIL_FEATURES,
      web_location: WEB_LOCATION_OPUS,
    };
    let detailEnv = await gmGetWbiJson(
      "https://api.bilibili.com/x/polymer/web-dynamic/v1/detail",
      detailParams,
      {
        auth: { mode: "guest" },
        callbacks,
        referer: `https://www.bilibili.com/opus/${opusId}`,
        stage: "detail",
        apiLabel: `获取动态 ${opusId} 详情`,
        allowSkip: false,
        ...(auth.mode !== "guest" ? { expectedCodes: [0, -101, 4101131, 4101105] } : {}),
      },
    );
    if (detailEnv?.code !== 0 && auth.mode !== "guest") {
      detailEnv = await gmGetWbiJson(
        "https://api.bilibili.com/x/polymer/web-dynamic/v1/detail",
        detailParams,
        {
          auth,
          callbacks,
          referer: `https://www.bilibili.com/opus/${opusId}`,
          stage: "detail",
          apiLabel: `获取动态 ${opusId} 详情（登录态兜底）`,
          allowSkip: false,
        },
      );
    }

    if (detailEnv?.code !== 0) {
      throw new Error(
        `获取动态详情失败 (code=${detailEnv?.code ?? "?"}): ${detailEnv?.message || detailEnv?.msg || "请检查动态 ID 或登录态"}`,
      );
    }

    const item = detailEnv?.data?.item || {};
    const basic = item.basic || {};
    const modules = item.modules || {};
    const author = modules.module_author || {};
    const stat = modules.module_stat || {};
    const dyn = modules.module_dynamic || {};

    const upMid = String(author.mid || "");
    if (!upMid) {
      throw new Error("动态详情中未找到 UP 主信息，该动态可能已删除或不可见");
    }

    const roomId = await fetchLiveRoomIdLocal(upMid);
    const pubTs = Number(author.pub_ts || 0);
    const detail = {
      sourceType: "dynamic",
      targetKey: `dynamic:${opusId}`,
      opusId,
      upMid,
      upName: String(author.name || `UP_${upMid}`),
      upAvatar: normalizeAvatarUrl(author.face),
      roomId,
      commentOid: String(basic.comment_id_str || opusId),
      commentType: Number(basic.comment_type || 11),
      textSnippet: extractTextSnippet(dyn),
      publishTime: pubTs > 0 ? pubTs : null,
      stats: {
        commentCount: Number(stat?.comment?.count || 0),
        forwardCount: Number(stat?.forward?.count || 0),
        likeCount: Number(stat?.like?.count || 0),
      },
      isCookieOwnerUp: Boolean(navStatus.uid && navStatus.uid === upMid),
    };

    const requestedSet = new Set(dimensions);
    const resultDimensions = {};
    const checkedMedals = [];
    const extraMedals = [];
    const checkedRelations = [];
    const bonusUserCards = [];
    const bonusCachedNotes = [];

    if (requestedSet.has("comments")) {
      resultDimensions.comments = await fetchCommentsShared({
        oid: detail.commentOid,
        type: detail.commentType,
        upMid: detail.upMid,
        referer: `https://www.bilibili.com/opus/${opusId}`,
        webLocation: WEB_LOCATION_OPUS,
        totalHint: detail.stats.commentCount,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
        bonusUserCards,
        extraMedals,
      });
    }

    const needLikes = requestedSet.has("likes");
    const needReposts = requestedSet.has("reposts");
    if (needLikes || needReposts) {
      const {
        likesMap,
        repostsMap,
        likesTruncated,
        repostsTruncated,
        likesWarning,
        repostsWarning,
      } = await fetchDynamicReactionsShared({
        dynamicId: opusId,
        needLikes,
        needReposts,
        forwardHint: detail.stats.forwardCount,
        likeHint: detail.stats.likeCount,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      const now = Date.now();
      if (needLikes) {
        resultDimensions.likes = {
          users: Array.from(likesMap.values()),
          fetchedAt: now,
          truncated: likesTruncated,
          totalReported: detail.stats.likeCount,
          ...(likesWarning ? { warning: likesWarning } : {}),
        };
      }
      if (needReposts) {
        resultDimensions.reposts = {
          users: Array.from(repostsMap.values()),
          fetchedAt: now,
          truncated: repostsTruncated,
          totalReported: detail.stats.forwardCount,
          ...(repostsWarning ? { warning: repostsWarning } : {}),
        };
      }
    }

    if (requestedSet.has("guards")) {
      resultDimensions.guards = await fetchGuardsShared({
        upMid: detail.upMid,
        roomId: detail.roomId,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
    }

    if (requestedSet.has("fansClub")) {
      const clubCandidateSet = new Set(
        Array.isArray(params?.knownCandidateUids)
          ? params.knownCandidateUids.map((x) => String(x))
          : [],
      );
      for (const dim of ["comments", "reposts", "likes"]) {
        for (const u of resultDimensions[dim]?.users || []) {
          clubCandidateSet.add(u.uid);
        }
      }
      const fcRes = await fetchFansClubShared({
        upMid: detail.upMid,
        roomId: detail.roomId,
        candidateUids: Array.from(clubCandidateSet),
        cachedMedalUids: params?.cachedMedalUids,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.fansClub = fcRes.dimension;
      checkedMedals.push(...fcRes.checkedMedals);
      extraMedals.push(...(fcRes.extraMedals || []));
      bonusUserCards.push(...(fcRes.bonusUserCards || []));
      if ((fcRes.extraMedals || []).length > 0) {
        bonusCachedNotes.push(
          `勋章墙查询顺带沉淀 ${fcRes.extraMedals.length} 条跨 UP 粉丝勋章至 24h 缓存`,
        );
      }
    }

    if (requestedSet.has("followers")) {
      const candidateSet = new Set(
        Array.isArray(params?.knownCandidateUids)
          ? params.knownCandidateUids.map((x) => String(x))
          : [],
      );
      for (const dim of ["comments", "reposts", "likes", "guards", "fansClub"]) {
        for (const u of resultDimensions[dim]?.users || []) {
          candidateSet.add(u.uid);
        }
      }
      const flRes = await fetchFollowersShared({
        upMid: detail.upMid,
        isCookieOwnerUp: detail.isCookieOwnerUp,
        navUid: navStatus.uid,
        candidateUids: Array.from(candidateSet),
        cachedRelationUids: params?.cachedRelationUids,
        fastFollowerCheck: Boolean(params?.fastFollowerCheck),
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.followers = flRes.dimension;
      checkedRelations.push(...flRes.checkedRelations);
    }

    const warnings = [];
    for (const dim of Object.keys(resultDimensions)) {
      if (resultDimensions[dim]?.warning) {
        warnings.push(resultDimensions[dim].warning);
      }
    }

    onProgress?.({
      stage: "done",
      message: "动态数据采集完成",
      current: 1,
      total: 1,
    });

    return {
      opusId: detail.targetKey,
      fetchedAt: Date.now(),
      detail,
      dimensions: resultDimensions,
      warnings,
      checkedMedals,
      extraMedals,
      checkedRelations,
      bonusUserCards,
      bonusCachedNotes,
    };
  }

  /** 在 UP 主空间动态中自动定位视频同步生成的投稿动态 ID（按投稿时间精确截止，不设人工 8 页截断） */
  async function locateVideoLinkedDynamicId({
    upMid,
    aid,
    bvid,
    videoPubdate,
    auth,
    callbacks,
    assertNotAborted,
  }) {
    let offset = "";
    let page = 0;
    const seenOffsets = new Set();
    const minPubTs = Number(videoPubdate || 0) > 0 ? Number(videoPubdate) - 86400 : 0;

    while (true) {
      assertNotAborted();
      page += 1;
      const env = await gmGetWbiJson(
        "https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space",
        {
          offset: offset || "",
          host_mid: upMid,
          timezone_offset: -480,
          platform: "web",
          features: SPACE_FEED_FEATURES,
          web_location: WEB_LOCATION_SPACE,
        },
        {
          auth,
          callbacks,
          referer: `https://space.bilibili.com/${upMid}/dynamic`,
          stage: "detail",
          apiLabel: `定位视频同步动态（第 ${page} 页）`,
        },
      );
      if (env?.__meowSkipped || env?.code !== 0) break;
      const items = Array.isArray(env?.data?.items) ? env.data.items : [];
      let allOlderThanVideo = items.length > 0 && minPubTs > 0;
      for (const it of items) {
        const archive = it?.modules?.module_dynamic?.major?.archive;
        if (
          archive &&
          ((aid && String(archive.aid) === String(aid)) ||
            (bvid &&
              String(archive.bvid || "").toLowerCase() === bvid.toLowerCase()))
        ) {
          const idStr = String(it?.id_str || "");
          if (idStr) return idStr;
        }
        const isTop = Boolean(it?.modules?.module_tag?.text === "置顶");
        const pubTs = Number(it?.modules?.module_author?.pub_ts || 0);
        if (!isTop && pubTs > 0 && pubTs >= minPubTs) {
          allOlderThanVideo = false;
        }
      }
      const nextOffset = String(env?.data?.offset || "");
      if (
        allOlderThanVideo ||
        !env?.data?.has_more ||
        !nextOffset ||
        nextOffset === offset ||
        seenOffsets.has(nextOffset) ||
        items.length === 0
      ) {
        break;
      }
      seenOffsets.add(nextOffset);
      offset = nextOffset;
      await sleepWithJitter(260);
    }
    return "";
  }

  /** 拉取视频弹幕发送者（调用 UP 主创作中心弹幕管理接口 x/v2/dm/search，覆盖全部视频分 P） */
  async function fetchVideoDanmakuShared({
    pages,
    bvid,
    totalHint,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    const userMap = new Map();
    let truncated = false;
    let warning;
    const validPages = Array.isArray(pages) ? pages : [];

    for (let idx = 0; idx < validPages.length; idx++) {
      const p = validPages[idx];
      const cid = String(p?.cid || "");
      if (!cid) continue;

      let pn = 1;
      let totalPages = 1;
      while (pn <= totalPages) {
        assertNotAborted();
        const query = new URLSearchParams({
          type: "1",
          oid: cid,
          pn: String(pn),
          ps: "50",
        });
        const env = await gmGetJson(
          `https://api.bilibili.com/x/v2/dm/search?${query.toString()}`,
          {
            auth,
            callbacks,
            referer: `https://member.bilibili.com/platform/interact-mgr/danmu`,
            origin: "https://member.bilibili.com",
            stage: "danmaku",
            apiLabel: `拉取视频弹幕（P${idx + 1} 第 ${pn} 页）`,
            expectedCodes: [0, -403, 36104, -101],
          },
        );
        if (env?.__meowSkipped) {
          warning = `视频弹幕 P${idx + 1} 第 ${pn} 页拉取失败（已由你选择跳过）：${env.message}`;
          truncated = true;
          break;
        }
        if (env?.code !== 0) {
          warning =
            env?.code === -403 || env?.code === 36104 || env?.code === -101
              ? `获取视频弹幕发送者受限 (code=${env?.code})：B 站仅允许该视频 UP 主本人通过创作中心弹幕管理接口获取明文 UID 与昵称。`
              : `视频弹幕拉取在第 ${pn} 页中断 (code=${env?.code ?? "?"}): ${env?.message || env?.msg || "接口权限受限"}`;
          truncated = true;
          break;
        }
        const data = env.data || {};
        const pageInfo = data.page || {};
        const totalCount = Number(pageInfo.count || 0);
        const pageSize = Number(pageInfo.size || 50) || 50;
        totalPages = Math.max(
          1,
          Number(pageInfo.total || Math.ceil(totalCount / pageSize)),
        );
        const list = Array.isArray(data.result) ? data.result : [];
        for (const dm of list) {
          const uid = String(dm?.mid || "");
          if (!uid || userMap.has(uid)) continue;
          userMap.set(uid, {
            uid,
            uname: String(dm?.uname || `UID_${uid}`),
            avatar: "",
            commentText: String(dm?.content || "").trim().slice(0, 120),
            actionTime: Number(dm?.ctime || 0) || undefined,
          });
        }
        onProgress?.({
          stage: "danmaku",
          message: `正在拉取视频弹幕发送者（P${idx + 1} 第 ${pn}/${totalPages} 页，已去重 ${userMap.size} 人）`,
          current: userMap.size,
          total: totalHint || undefined,
        });
        if (list.length === 0) break;
        pn += 1;
        await sleepWithJitter(240);
      }
      if (warning) break;
    }

    return {
      users: Array.from(userMap.values()),
      fetchedAt: Date.now(),
      truncated,
      totalReported: totalHint || userMap.size,
      ...(warning ? { warning } : {}),
      // 保留引用用于诊断
      _bvid: bvid,
    };
  }

  /** 拉取 UP 主消息中心「收到的赞」中针对该视频的点赞人名单 */
  async function fetchVideoMsgfeedLikes({
    aid,
    bvid,
    auth,
    callbacks,
    onProgress,
    assertNotAborted,
  }) {
    const userMap = new Map();
    let matchedCardId = "";
    let cursorId = "";
    let cursorTime = "";
    let warning;

    // 1. 扫描「收到的赞」列表找到该视频对应的 card_id（完整翻页至 is_end，不设人工页数上限）
    const seenFeedCursors = new Set();
    let page = 0;
    while (true) {
      assertNotAborted();
      page += 1;
      const query = new URLSearchParams({
        platform: "web",
        mobi_app: "web",
        build: "0",
        web_location: WEB_LOCATION_MSGFEED,
      });
      if (cursorId) query.set("id", cursorId);
      if (cursorTime) query.set("like_time", cursorTime);
      const env = await gmGetJson(
        `https://api.bilibili.com/x/msgfeed/like?${query.toString()}`,
        {
          auth,
          callbacks,
          referer: "https://message.bilibili.com/",
          origin: "https://message.bilibili.com",
          stage: "likes",
          apiLabel: `检索视频收到的赞（第 ${page} 页）`,
        },
      );
      if (env?.__meowSkipped) {
        warning = `检索视频「收到的赞」第 ${page} 页失败（已由你确认跳过）：${env.message}`;
        break;
      }
      if (env?.code !== 0) {
        warning = `消息中心「收到的赞」访问受限 (code=${env?.code ?? "?"})`;
        break;
      }

      const batches = [
        ...(Array.isArray(env?.data?.latest?.items)
          ? env.data.latest.items
          : []),
        ...(Array.isArray(env?.data?.total?.items) ? env.data.total.items : []),
      ];

      for (const rec of batches) {
        const it = rec?.item || {};
        // B 站 msgfeed/like 视频卡片的 type 为 "video"、business 为 "视频"；
        // 必须先过滤掉同视频下的评论/弹幕点赞卡片（type 为 "reply"/"danmu"），避免误匹配！
        const isVideoBusiness =
          String(it.type || "") === "video" ||
          String(it.business || "") === "视频" ||
          String(it.business || "") === "archive";
        const isSameArchive =
          isVideoBusiness &&
          (String(it.item_id || "") === String(aid) ||
            (bvid &&
              String(it.uri || "")
                .toLowerCase()
                .includes(bvid.toLowerCase())));
        if (!isSameArchive) continue;

        matchedCardId = String(rec?.id || "");
        for (const u of Array.isArray(rec?.users) ? rec.users : []) {
          const uid = String(u?.mid || "");
          if (!uid || userMap.has(uid)) continue;
          userMap.set(uid, {
            uid,
            uname: String(u?.nickname || `UID_${uid}`),
            avatar: normalizeAvatarUrl(u?.avatar),
          });
        }
        break;
      }

      if (matchedCardId) break;
      const cursor = env?.data?.total?.cursor || {};
      const nextCid = String(cursor.id || "");
      const nextTime = String(cursor.time || "");
      const cursorKey = `${nextCid}:${nextTime}`;
      if (cursor.is_end || !nextCid || seenFeedCursors.has(cursorKey)) break;
      seenFeedCursors.add(cursorKey);
      cursorId = nextCid;
      cursorTime = nextTime;
      await sleepWithJitter(230);
    }

    // 2. 分页展开该视频点赞卡片的全部点赞人详情（不设人工页数上限）
    if (matchedCardId) {
      let pn = 1;
      let lastMid = "";
      const seenLastMids = new Set();
      while (true) {
        assertNotAborted();
        const query = new URLSearchParams({
          card_id: matchedCardId,
          pn: String(pn),
          platform: "web",
          mobi_app: "web",
          web_location: WEB_LOCATION_MSGFEED,
        });
        if (lastMid) query.set("last_mid", lastMid);
        const env = await gmGetJson(
          `https://api.bilibili.com/x/msgfeed/like_detail?${query.toString()}`,
          {
            auth,
            callbacks,
            referer: "https://message.bilibili.com/",
            origin: "https://message.bilibili.com",
            stage: "likes",
            apiLabel: `拉取视频点赞详情（第 ${pn} 页）`,
          },
        );
        if (env?.__meowSkipped) {
          warning = `视频点赞详情第 ${pn} 页拉取失败（已由你确认跳过并保留已拉取的 ${userMap.size} 人）：${env.message}`;
          break;
        }
        if (env?.code !== 0) break;
        const items = Array.isArray(env?.data?.items) ? env.data.items : [];
        for (const entry of items) {
          const u = entry?.user || entry || {};
          const uid = String(u?.mid || "");
          if (!uid || userMap.has(uid)) continue;
          userMap.set(uid, {
            uid,
            uname: String(u?.nickname || u?.uname || `UID_${uid}`),
            avatar: normalizeAvatarUrl(u?.avatar || u?.face),
          });
        }
        onProgress?.({
          stage: "likes",
          message: `正在拉取视频「收到的赞」详情（第 ${pn} 页，已获取 ${userMap.size} 人）`,
          current: userMap.size,
        });
        if (env?.data?.page?.is_end || items.length === 0) break;
        const tail = items[items.length - 1];
        const nextLastMid = String(tail?.user?.mid || tail?.mid || "");
        if (nextLastMid && seenLastMids.has(nextLastMid)) break;
        if (nextLastMid) seenLastMids.add(nextLastMid);
        lastMid = nextLastMid;
        pn += 1;
        await sleepWithJitter(230);
      }
    }

    return { userMap, matched: Boolean(matchedCardId), warning };
  }

  /** 模式 2：视频抽选全量本机采集 */
  async function collectVideoLocally(params, callbacks) {
    const bvid = String(params?.bvid || "").trim();
    const aidInput = String(params?.aid || "").trim();
    const linkedOpusInput = String(params?.linkedOpusId || "").trim();
    const dimensions = Array.isArray(params?.dimensions)
      ? params.dimensions
      : [];
    const auth = normalizeAuth(params?.auth);
    const onProgress = callbacks?.onProgress;
    const assertNotAborted = makeAbortGuard(callbacks?.isAborted);

    if (!bvid && !aidInput) {
      throw new Error("请提供有效的视频 BV 号或 av 号");
    }

    const navStatus = await checkAuthStatus(auth, callbacks);
    if (auth.mode !== "guest" && !navStatus.isLogin) {
      throw new Error(
        auth.mode === "browser"
          ? "当前浏览器尚未登录 bilibili.com，请先登录 B 站后再试，或切换为手动填写 Cookie"
          : "手动填写的 Cookie 无效或已过期，请重新获取含 SESSDATA 的完整 Cookie",
      );
    }
    assertNotAborted();

    onProgress?.({
      stage: "detail",
      message: `正在解析视频 ${bvid || `av${aidInput}`} 信息与分 P 列表...`,
      current: 0,
      total: 1,
    });

    const viewQuery = `${bvid
        ? `bvid=${encodeURIComponent(bvid)}`
        : `aid=${encodeURIComponent(aidInput)}`
      }&web_location=${WEB_LOCATION_VIDEO}`;
    // 实测公开视频详情不依赖登录态，优先走无 Cookie 游客态；仅当需登录可见稿件时再兜底登录态
    let viewEnv = await gmGetJson(
      `https://api.bilibili.com/x/web-interface/view?${viewQuery}`,
      {
        auth: { mode: "guest" },
        callbacks,
        referer: bvid
          ? `https://www.bilibili.com/video/${bvid}`
          : `https://www.bilibili.com/video/av${aidInput}`,
        stage: "detail",
        apiLabel: `获取视频 ${bvid || `av${aidInput}`} 信息`,
        allowSkip: false,
        ...(auth.mode !== "guest" ? { expectedCodes: [0, -101, 62002, 62004] } : {}),
      },
    );
    if ((viewEnv?.code !== 0 || !viewEnv?.data?.aid) && auth.mode !== "guest") {
      viewEnv = await gmGetJson(
        `https://api.bilibili.com/x/web-interface/view?${viewQuery}`,
        {
          auth,
          callbacks,
          referer: bvid
            ? `https://www.bilibili.com/video/${bvid}`
            : `https://www.bilibili.com/video/av${aidInput}`,
          stage: "detail",
          apiLabel: `获取视频 ${bvid || `av${aidInput}`} 信息（登录态兜底）`,
          allowSkip: false,
        },
      );
    }

    if (viewEnv?.code !== 0 || !viewEnv?.data?.aid) {
      throw new Error(
        `获取视频信息失败 (code=${viewEnv?.code ?? "?"}): ${viewEnv?.message || viewEnv?.msg || "请检查 BV/av 号是否正确"}`,
      );
    }

    const vData = viewEnv.data;
    const aid = String(vData.aid);
    const resolvedBvid = String(vData.bvid || bvid);
    const owner = vData.owner || {};
    const stat = vData.stat || {};
    const upMid = String(owner.mid || "");
    const pages = Array.isArray(vData.pages) ? vData.pages : [];
    const roomId = upMid ? await fetchLiveRoomIdLocal(upMid) : null;

    const requestedSet = new Set(dimensions);
    const isCookieOwnerUp = Boolean(navStatus.uid && navStatus.uid === upMid);

    // 若勾选了转发或点赞，自动定位该视频关联的投稿动态 ID
    let linkedDynamicId = /^\d{15,22}$/.test(linkedOpusInput)
      ? linkedOpusInput
      : "";
    if (!linkedDynamicId && (requestedSet.has("reposts") || requestedSet.has("likes"))) {
      onProgress?.({
        stage: "detail",
        message: "正在定位视频关联的同步动态（用于拉取转发与动态赞）...",
        current: 0,
        total: 1,
      });
      linkedDynamicId = await locateVideoLinkedDynamicId({
        upMid,
        aid,
        bvid: resolvedBvid,
        videoPubdate: Number(vData.pubdate || 0) || 0,
        auth,
        callbacks,
        assertNotAborted,
      });
    }

    const detail = {
      sourceType: "video",
      targetKey: `video:${resolvedBvid}`,
      opusId: `video:${resolvedBvid}`,
      bvid: resolvedBvid,
      aid,
      linkedDynamicId: linkedDynamicId || undefined,
      upMid,
      upName: String(owner.name || `UP_${upMid}`),
      upAvatar: normalizeAvatarUrl(owner.face),
      roomId,
      commentOid: aid,
      commentType: 1,
      textSnippet: String(vData.title || "").slice(0, 140),
      publishTime: Number(vData.pubdate || 0) || null,
      stats: {
        commentCount: Number(stat.reply || 0),
        forwardCount: Number(stat.share || 0),
        likeCount: Number(stat.like || 0),
        danmakuCount: Number(stat.danmaku || 0),
        favoriteCount: Number(stat.favorite || 0),
        coinCount: Number(stat.coin || 0),
      },
      isCookieOwnerUp,
    };

    const resultDimensions = {};
    const checkedMedals = [];
    const extraMedals = [];
    const checkedRelations = [];
    const bonusUserCards = [];
    const bonusCachedNotes = [];

    // 1) 视频评论（type=1, oid=aid）
    if (requestedSet.has("comments")) {
      resultDimensions.comments = await fetchCommentsShared({
        oid: aid,
        type: 1,
        upMid,
        referer: `https://www.bilibili.com/video/${resolvedBvid}`,
        webLocation: WEB_LOCATION_VIDEO,
        totalHint: detail.stats.commentCount,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
        bonusUserCards,
        extraMedals,
      });
    }

    // 2) 视频弹幕（UP 主创作中心接口，覆盖所有分 P）
    if (requestedSet.has("danmaku")) {
      const dmRes = await fetchVideoDanmakuShared({
        pages,
        bvid: resolvedBvid,
        totalHint: detail.stats.danmakuCount,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      delete dmRes._bvid;
      resultDimensions.danmaku = dmRes;
    }

    // 3) 视频转发 & 点赞
    const needReposts = requestedSet.has("reposts");
    const needLikes = requestedSet.has("likes");
    if (needReposts || needLikes) {
      const mergedLikesMap = new Map();
      const mergedRepostsMap = new Map();
      let likesTruncated = false;
      let repostsTruncated = false;
      const likeWarnings = [];
      let repostWarning;

      if (linkedDynamicId) {
        const reactRes = await fetchDynamicReactionsShared({
          dynamicId: linkedDynamicId,
          needLikes,
          needReposts,
          forwardHint: detail.stats.forwardCount,
          likeHint: detail.stats.likeCount,
          auth,
          callbacks,
          onProgress,
          assertNotAborted,
        });
        for (const [k, v] of reactRes.likesMap) mergedLikesMap.set(k, v);
        for (const [k, v] of reactRes.repostsMap) mergedRepostsMap.set(k, v);
        if (reactRes.likesTruncated) likesTruncated = true;
        if (reactRes.repostsTruncated) repostsTruncated = true;
        if (needReposts && reactRes.repostsWarning) {
          repostWarning = reactRes.repostsWarning;
        }
        if (needLikes && reactRes.likesWarning) {
          likeWarnings.push(reactRes.likesWarning);
        }
      } else if (needReposts) {
        repostWarning =
          "未在 UP 主空间动态中自动匹配到该视频的投稿动态，可在视频输入框下方选填该视频对应的动态 ID 后重试。";
      }

      if (needLikes) {
        if (isCookieOwnerUp) {
          const msgRes = await fetchVideoMsgfeedLikes({
            aid,
            bvid: resolvedBvid,
            auth,
            callbacks,
            onProgress,
            assertNotAborted,
          });
          for (const [k, v] of msgRes.userMap) {
            if (!mergedLikesMap.has(k)) mergedLikesMap.set(k, v);
          }
          if (msgRes.warning) likeWarnings.push(msgRes.warning);
          if (!msgRes.matched && mergedLikesMap.size === 0) {
            likeWarnings.push(
              "未在消息中心「收到的赞」近期记录中找到该视频卡片（B 站消息中心仅保留近期点赞明细）。",
            );
          } else if (detail.stats.likeCount > mergedLikesMap.size) {
            likesTruncated = true;
            likeWarnings.push(
              `视频总点赞 ${detail.stats.likeCount}，受 B 站「收到的赞」保留窗口限制当前聚合到 ${mergedLikesMap.size} 名点赞用户。`,
            );
          }
        } else {
          likesTruncated = true;
          likeWarnings.push(
            "B 站不向非稿件 UP 主开放视频本身点赞人名单；当前已尽可能合并视频同步动态的点赞用户（如需更全视频点赞名单，请用稿件 UP 主本人账号登录）。",
          );
        }
      }

      const now = Date.now();
      if (needReposts) {
        resultDimensions.reposts = {
          users: Array.from(mergedRepostsMap.values()),
          fetchedAt: now,
          truncated: repostsTruncated,
          totalReported: detail.stats.forwardCount,
          ...(repostWarning ? { warning: repostWarning } : {}),
        };
      }
      if (needLikes) {
        resultDimensions.likes = {
          users: Array.from(mergedLikesMap.values()),
          fetchedAt: now,
          truncated: likesTruncated,
          totalReported: detail.stats.likeCount,
          ...(likeWarnings.length > 0
            ? { warning: likeWarnings.join("；") }
            : {}),
        };
      }
    }

    if (requestedSet.has("guards")) {
      resultDimensions.guards = await fetchGuardsShared({
        upMid,
        roomId,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
    }

    if (requestedSet.has("fansClub")) {
      const clubCandidateSet = new Set(
        Array.isArray(params?.knownCandidateUids)
          ? params.knownCandidateUids.map((x) => String(x))
          : [],
      );
      for (const dim of ["comments", "danmaku", "reposts", "likes"]) {
        for (const u of resultDimensions[dim]?.users || []) {
          clubCandidateSet.add(u.uid);
        }
      }
      const fcRes = await fetchFansClubShared({
        upMid,
        roomId,
        candidateUids: Array.from(clubCandidateSet),
        cachedMedalUids: params?.cachedMedalUids,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.fansClub = fcRes.dimension;
      checkedMedals.push(...fcRes.checkedMedals);
      extraMedals.push(...(fcRes.extraMedals || []));
      bonusUserCards.push(...(fcRes.bonusUserCards || []));
      if ((fcRes.extraMedals || []).length > 0) {
        bonusCachedNotes.push(
          `勋章墙查询顺带沉淀 ${fcRes.extraMedals.length} 条跨 UP 粉丝勋章至 24h 缓存`,
        );
      }
    }

    if (requestedSet.has("followers")) {
      const candidateSet = new Set(
        Array.isArray(params?.knownCandidateUids)
          ? params.knownCandidateUids.map((x) => String(x))
          : [],
      );
      for (const dim of [
        "comments",
        "danmaku",
        "reposts",
        "likes",
        "guards",
        "fansClub",
      ]) {
        for (const u of resultDimensions[dim]?.users || []) {
          candidateSet.add(u.uid);
        }
      }
      const flRes = await fetchFollowersShared({
        upMid,
        isCookieOwnerUp,
        navUid: navStatus.uid,
        candidateUids: Array.from(candidateSet),
        cachedRelationUids: params?.cachedRelationUids,
        fastFollowerCheck: Boolean(params?.fastFollowerCheck),
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.followers = flRes.dimension;
      checkedRelations.push(...flRes.checkedRelations);
    }

    const warnings = [];
    for (const dim of Object.keys(resultDimensions)) {
      if (resultDimensions[dim]?.warning) {
        warnings.push(resultDimensions[dim].warning);
      }
    }

    onProgress?.({
      stage: "done",
      message: "视频数据采集完成",
      current: 1,
      total: 1,
    });

    return {
      opusId: detail.targetKey,
      fetchedAt: Date.now(),
      detail,
      dimensions: resultDimensions,
      warnings,
      checkedMedals,
      extraMedals,
      checkedRelations,
      bonusUserCards,
      bonusCachedNotes,
    };
  }

  /** 模式 3：全局抽选（不填 UID，直接以当前本机已登录的 B 站账号作为目标 UP 主） */
  async function collectGlobalLocally(params, callbacks) {
    const dimensions = Array.isArray(params?.dimensions)
      ? params.dimensions
      : [];
    const auth = normalizeAuth(params?.auth);
    const onProgress = callbacks?.onProgress;
    const assertNotAborted = makeAbortGuard(callbacks?.isAborted);

    if (auth.mode === "guest") {
      throw new Error(
        "全局抽选需使用当前已登录的 B 站账号，请先开启「无感调用浏览器登录态」开关或手动填写 Cookie",
      );
    }

    const navStatus = await checkAuthStatus(auth, callbacks);
    if (!navStatus.isLogin || !navStatus.uid) {
      throw new Error(
        auth.mode === "browser"
          ? "当前浏览器尚未登录 bilibili.com，请先登录 B 站后再使用全局抽选"
          : "手动填写的 Cookie 无效或已过期，请重新获取含 SESSDATA 的完整 Cookie",
      );
    }
    const upMid = navStatus.uid;
    assertNotAborted();

    onProgress?.({
      stage: "detail",
      message: `正在读取当前登录账号 ${navStatus.uname || `UID ${upMid}`} 信息与直播间...`,
      current: 0,
      total: 1,
    });

    const cardEnv = await gmGetJson(
      `https://api.bilibili.com/x/web-interface/card?mid=${encodeURIComponent(upMid)}&photo=false&web_location=${WEB_LOCATION_SPACE}`,
      {
        auth: { mode: "guest" },
        callbacks,
        referer: `https://space.bilibili.com/${upMid}`,
        stage: "detail",
        apiLabel: `读取当前登录账号信息（UID ${upMid}）`,
        expectedCodes: [0, -352],
      },
    );
    const card = cardEnv?.code === 0 ? cardEnv?.data?.card || {} : {};
    const roomId = await fetchLiveRoomIdLocal(upMid);
    const followerTotal = Number(cardEnv?.data?.follower ?? card?.fans ?? 0);

    const detail = {
      sourceType: "global",
      targetKey: `global:${upMid}`,
      opusId: `global:${upMid}`,
      upMid,
      upName: String(card.name || navStatus.uname || `UP_${upMid}`),
      upAvatar: normalizeAvatarUrl(card.face || navStatus.face),
      roomId,
      commentOid: "",
      commentType: 0,
      textSnippet: `全局抽选 · ${String(card.name || navStatus.uname || `UP_${upMid}`)}（粉丝 ${followerTotal} 人）`,
      publishTime: null,
      stats: {
        commentCount: 0,
        forwardCount: 0,
        likeCount: 0,
        followerCount: followerTotal,
      },
      isCookieOwnerUp: true,
    };

    const requestedSet = new Set(dimensions);
    const resultDimensions = {};

    if (requestedSet.has("guards")) {
      resultDimensions.guards = await fetchGuardsShared({
        upMid,
        roomId,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
    }

    const checkedMedals = [];
    const extraMedals = [];
    const checkedRelations = [];
    const bonusUserCards = [];
    const bonusCachedNotes = [];
    if (cardEnv?.code === 0) {
      const upLv = Number(card?.level_info?.current_level ?? -1);
      const upFollowing = Number(card?.attention ?? card?.friend ?? -1);
      bonusUserCards.push({
        uid: upMid,
        level: Number.isFinite(upLv) && upLv >= 0 ? upLv : null,
        following:
          Number.isFinite(upFollowing) && upFollowing >= 0 ? upFollowing : null,
        follower: Number.isFinite(followerTotal) ? followerTotal : null,
        avatar: normalizeAvatarUrl(card.face || navStatus.face),
        uname: String(card.name || navStatus.uname || ""),
      });
    }
    const useFastFollowers = Boolean(params?.fastFollowerCheck);

    // 若开启快速通道且同时需要粉丝团 + 粉丝，则先拉粉丝团名单再交给快速通道批量校验关注，彻底免翻粉丝列表
    if (useFastFollowers && requestedSet.has("fansClub")) {
      const fcRes = await fetchFansClubShared({
        upMid,
        roomId,
        candidateUids: [],
        cachedMedalUids: params?.cachedMedalUids,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.fansClub = fcRes.dimension;
      checkedMedals.push(...fcRes.checkedMedals);
      extraMedals.push(...(fcRes.extraMedals || []));
      bonusUserCards.push(...(fcRes.bonusUserCards || []));
    }

    if (requestedSet.has("followers")) {
      const candidateSet = new Set(
        Array.isArray(params?.knownCandidateUids)
          ? params.knownCandidateUids.map((x) => String(x))
          : [],
      );
      for (const u of resultDimensions.guards?.users || []) {
        candidateSet.add(u.uid);
      }
      for (const u of resultDimensions.fansClub?.users || []) {
        candidateSet.add(u.uid);
      }
      const flRes = await fetchFollowersShared({
        upMid,
        isCookieOwnerUp: true,
        navUid: navStatus.uid,
        candidateUids: Array.from(candidateSet),
        cachedRelationUids: params?.cachedRelationUids,
        fastFollowerCheck: useFastFollowers && candidateSet.size > 0,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.followers = flRes.dimension;
      checkedRelations.push(...flRes.checkedRelations);
    }

    if (!useFastFollowers && requestedSet.has("fansClub")) {
      // 若走传统粉丝列表遍历，将粉丝一并交由 MedalWall 补查（跳过已缓存 UID）
      const followerUids = (resultDimensions.followers?.users || []).map(
        (u) => u.uid,
      );
      const fcRes = await fetchFansClubShared({
        upMid,
        roomId,
        candidateUids: followerUids,
        cachedMedalUids: params?.cachedMedalUids,
        auth,
        callbacks,
        onProgress,
        assertNotAborted,
      });
      resultDimensions.fansClub = fcRes.dimension;
      checkedMedals.push(...fcRes.checkedMedals);
      extraMedals.push(...(fcRes.extraMedals || []));
      bonusUserCards.push(...(fcRes.bonusUserCards || []));
    }

    if (extraMedals.length > 0) {
      bonusCachedNotes.push(
        `勋章墙查询顺带沉淀 ${extraMedals.length} 条跨 UP 粉丝勋章至 24h 缓存`,
      );
    }

    const warnings = [];
    for (const dim of Object.keys(resultDimensions)) {
      if (resultDimensions[dim]?.warning) {
        warnings.push(resultDimensions[dim].warning);
      }
    }

    onProgress?.({
      stage: "done",
      message: "全局身份名单采集完成",
      current: 1,
      total: 1,
    });

    return {
      opusId: detail.targetKey,
      fetchedAt: Date.now(),
      detail,
      dimensions: resultDimensions,
      warnings,
      checkedMedals,
      extraMedals,
      checkedRelations,
      bonusUserCards,
      bonusCachedNotes,
    };
  }

  /**
   * 过滤富化（极速批量等级通道）：
   * 调用 api.vc.bilibili.com/account/v1/user/cards?uids=... 按 50 人/批一次性查询用户等级、昵称与头像。
   * 仅在登录态可用；若未登录或接口返回 -101，则通知前端无感降级到免 Cookie 名片单查。
   */
  async function fetchUserLevelsBatch(params, callbacks) {
    const auth = normalizeAuth(params?.auth);
    const rawUids = Array.isArray(params?.uids) ? params.uids : [];
    const uniqueUids = [];
    const seen = new Set();
    for (const raw of rawUids) {
      const clean = String(raw || "").trim();
      if (!/^\d+$/.test(clean) || seen.has(clean)) continue;
      seen.add(clean);
      uniqueUids.push(clean);
    }

    if (uniqueUids.length === 0) {
      return { items: [], skippedUids: [], requiresGuestFallback: false };
    }
    if (auth.mode === "guest") {
      return { items: [], skippedUids: [], requiresGuestFallback: true };
    }

    const onProgress = callbacks?.onProgress;
    const assertNotAborted = makeAbortGuard(callbacks?.isAborted);
    const items = [];
    const skippedUids = [];
    const totalBatches = Math.ceil(uniqueUids.length / BATCH_LEVEL_SIZE);
    let processed = 0;

    for (let i = 0; i < uniqueUids.length; i += BATCH_LEVEL_SIZE) {
      assertNotAborted();
      const batch = uniqueUids.slice(i, i + BATCH_LEVEL_SIZE);
      const batchNo = Math.floor(i / BATCH_LEVEL_SIZE) + 1;
      const env = await gmGetJson(
        `https://api.vc.bilibili.com/account/v1/user/cards?uids=${batch.join(",")}`,
        {
          auth,
          callbacks,
          referer: "https://www.bilibili.com/",
          origin: "https://www.bilibili.com",
          stage: "local-enrich",
          apiLabel: `批量查询用户等级（第 ${batchNo}/${totalBatches} 批，共 ${batch.length} 人）`,
          expectedCodes: [0, -101],
        },
      );

      if (env?.__meowSkipped) {
        skippedUids.push(...batch);
      } else if (env?.code === -101) {
        return { items, skippedUids, requiresGuestFallback: true };
      } else if (env?.code === 0 && Array.isArray(env.data)) {
        for (const rec of env.data) {
          const uid = String(rec?.mid || "").trim();
          if (!uid) continue;
          const lv = Number(rec?.level ?? -1);
          items.push({
            uid,
            level: Number.isFinite(lv) && lv >= 0 ? lv : null,
            avatar: normalizeAvatarUrl(rec?.face || ""),
            uname: String(rec?.name || ""),
          });
        }
      }

      processed += batch.length;
      onProgress?.({
        stage: "local-enrich",
        message: `正在批量查询用户等级（${processed}/${uniqueUids.length}，第 ${batchNo}/${totalBatches} 批）`,
        current: processed,
        total: uniqueUids.length,
      });

      if (i + BATCH_LEVEL_SIZE < uniqueUids.length) {
        await sleepWithJitter(260);
      }
    }

    return { items, skippedUids, requiresGuestFallback: false };
  }

  /**
   * 过滤富化：拉取用户名片（LV 等级 / 关注数 / 粉丝数）
   * - 默认不携带登录 Cookie（游客态 + buvid3），避免消耗并触发账号级 -352 风控；
   * - 若命中 -352，自动刷新游客 buvid3 重试一次；
   * - 若仍命中 -352，自动降级到备用双接口（space/wbi/acc/info + relation/stat）补齐，依然具备完整重试与失败弹窗决策。
   */
  async function fetchUserCard(params, callbacks) {
    const cleanUid = String(params?.uid || "").trim();
    if (!/^\d+$/.test(cleanUid)) throw new Error("非法 UID");

    const guestAuth = { mode: "guest" };
    const cardUrl = `https://api.bilibili.com/x/web-interface/card?mid=${cleanUid}&photo=false&web_location=${WEB_LOCATION_SPACE}`;

    let json = await gmGetJson(cardUrl, {
      auth: guestAuth,
      callbacks,
      referer: `https://space.bilibili.com/${cleanUid}`,
      stage: "local-enrich",
      apiLabel: `查询用户名片与等级（UID ${cleanUid}）`,
      expectedCodes: [0, -352],
    });

    if (json?.__meowSkipped) {
      return {
        uid: cleanUid,
        level: null,
        following: null,
        follower: null,
        skipped: true,
        skipReason: json.message,
      };
    }

    // 游客态命中 -352 时，先轮换全新游客 buvid3 重试一次
    if (json?.code === -352) {
      emitBridgeLog(
        callbacks,
        "warn",
        "名片风控",
        `UID ${cleanUid} 游客名片命中 -352，正在刷新游客 buvid3 重试...`,
      );
      await ensureGuestBuvid3(true);
      json = await gmGetJson(cardUrl, {
        auth: guestAuth,
        callbacks,
        referer: `https://space.bilibili.com/${cleanUid}`,
        stage: "local-enrich",
        apiLabel: `轮换游客会话重查名片（UID ${cleanUid}）`,
        expectedCodes: [0, -352],
      });
      if (json?.__meowSkipped) {
        return {
          uid: cleanUid,
          level: null,
          following: null,
          follower: null,
          skipped: true,
          skipReason: json.message,
        };
      }
    }

    // 若 /card 仍返回 -352，自动切换至已验证可用的备用双接口：relation/stat（关注/粉丝数）+ space/wbi/acc/info（等级）
    if (json?.code === -352) {
      emitBridgeLog(
        callbacks,
        "warn",
        "名片降级",
        `UID ${cleanUid} 轮换后 /card 仍 -352，自动切换至 relation/stat（无Cookie）+ space/wbi/acc/info 兜底`,
      );
      const statEnv = await gmGetJson(
        `https://api.bilibili.com/x/relation/stat?vmid=${cleanUid}&web_location=${WEB_LOCATION_SPACE}`,
        {
          auth: guestAuth,
          callbacks,
          referer: `https://space.bilibili.com/${cleanUid}`,
          stage: "local-enrich",
          apiLabel: `备用接口查询关注与粉丝数（UID ${cleanUid}）`,
        },
      );
      if (statEnv?.__meowSkipped) {
        return {
          uid: cleanUid,
          level: null,
          following: null,
          follower: null,
          skipped: true,
          skipReason: statEnv.message,
        };
      }

      const infoEnv = await gmGetWbiJson(
        "https://api.bilibili.com/x/space/wbi/acc/info",
        {
          mid: cleanUid,
          token: "",
          platform: "web",
          web_location: WEB_LOCATION_SPACE,
        },
        {
          auth: params?.auth,
          callbacks,
          referer: `https://space.bilibili.com/${cleanUid}`,
          stage: "local-enrich",
          apiLabel: `备用接口查询用户等级（UID ${cleanUid}）`,
        },
      );
      if (infoEnv?.__meowSkipped) {
        return {
          uid: cleanUid,
          level: null,
          following: null,
          follower: null,
          skipped: true,
          skipReason: infoEnv.message,
        };
      }

      const infoData = infoEnv?.code === 0 ? infoEnv.data || {} : {};
      const statData = statEnv?.code === 0 ? statEnv.data || {} : {};
      const level = Number(infoData?.level ?? -1);
      const following = Number(statData?.following ?? -1);
      const follower = Number(statData?.follower ?? -1);
      return {
        uid: cleanUid,
        level: Number.isFinite(level) && level >= 0 ? level : null,
        following:
          Number.isFinite(following) && following >= 0 ? following : null,
        follower: Number.isFinite(follower) && follower >= 0 ? follower : null,
        avatar: normalizeAvatarUrl(infoData?.face || ""),
        uname: String(infoData?.name || ""),
      };
    }

    if (json?.code !== 0) {
      throw new Error(`名片查询失败 (code=${json?.code ?? "?"})`);
    }
    const card = json?.data?.card || {};
    const level = Number(card?.level_info?.current_level ?? -1);
    const following = Number(card?.attention ?? card?.friend ?? -1);
    const follower = Number(json?.data?.follower ?? card?.fans ?? -1);
    return {
      uid: cleanUid,
      level: Number.isFinite(level) && level >= 0 ? level : null,
      following: Number.isFinite(following) && following >= 0 ? following : null,
      follower: Number.isFinite(follower) && follower >= 0 ? follower : null,
      avatar: normalizeAvatarUrl(card?.face || ""),
      uname: String(card?.name || ""),
    };
  }

  /** 过滤富化：拉取用户最近 5 条动态 */
  async function fetchUserRecentDynamics(params, callbacks) {
    const cleanUid = String(params?.uid || "").trim();
    if (!/^\d+$/.test(cleanUid)) throw new Error("非法 UID");
    const json = await gmGetWbiJson(
      "https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space",
      {
        offset: "",
        host_mid: cleanUid,
        timezone_offset: -480,
        platform: "web",
        features: SPACE_FEED_FEATURES,
        web_location: WEB_LOCATION_SPACE,
      },
      {
        auth: params?.auth,
        callbacks,
        referer: `https://space.bilibili.com/${cleanUid}/dynamic`,
        stage: "local-enrich",
        apiLabel: `扫描用户近 5 条动态（UID ${cleanUid}）`,
      },
    );
    if (json?.__meowSkipped) {
      return {
        uid: cleanUid,
        items: [],
        skipped: true,
        skipReason: json.message,
      };
    }
    if (json?.code !== 0) {
      throw new Error(`动态拉取失败 (code=${json?.code ?? "?"})`);
    }
    const rawItems = Array.isArray(json?.data?.items) ? json.data.items : [];
    const items = rawItems.slice(0, 5).map((item) => {
      const type = String(item?.type || "");
      const isForward = type === "DYNAMIC_TYPE_FORWARD";
      const dyn = item?.modules?.module_dynamic || {};
      const descText = String(dyn?.desc?.text || "");
      const origDyn = item?.orig?.modules?.module_dynamic || {};
      const origAuthorMid = String(
        item?.orig?.modules?.module_author?.mid || "",
      );
      const isSelfForward = Boolean(
        isForward && origAuthorMid && origAuthorMid === cleanUid,
      );
      const origDesc = String(origDyn?.desc?.text || "");
      const origOpusTitle = String(origDyn?.major?.opus?.title || "");
      const origOpusText = String(origDyn?.major?.opus?.summary?.text || "");
      // 仅认定“转发他人动态且原动态挂载官抽组件”，绝不把用户自己发的原创/自转发抽奖动态计入
      const hasLotteryIcon = Boolean(
        isForward &&
        !isSelfForward &&
        origDyn?.additional?.type === "ADDITIONAL_TYPE_LOTTERY",
      );
      return {
        id: String(item?.id_str || ""),
        type,
        isForward,
        isSelfForward,
        text: descText.slice(0, 180),
        origText: [origOpusTitle, origOpusText, origDesc]
          .filter(Boolean)
          .join(" ")
          .slice(0, 260),
        hasOfficialLottery: hasLotteryIcon,
      };
    });
    return { uid: cleanUid, items };
  }

  /** 辅助核验非本人 UP 的候选人公开关注列表 */
  async function checkCandidateFollowsUp(params, callbacks) {
    const cleanUid = String(params?.uid || "").trim();
    const cleanUp = String(params?.targetUpMid || "").trim();
    if (!/^\d+$/.test(cleanUid) || !/^\d+$/.test(cleanUp)) {
      return { status: "unknown" };
    }
    let seenCount = 0;
    let knownFollowingTotal;
    for (let pn = 1; pn <= 5; pn++) {
      const json = await gmGetJson(
        `https://api.bilibili.com/x/relation/followings?vmid=${cleanUid}&pn=${pn}&ps=50&order=desc&gaia_source=main_web&web_location=${WEB_LOCATION_SPACE}`,
        {
          auth: params?.auth,
          callbacks,
          referer: `https://space.bilibili.com/${cleanUid}/fans/follow`,
          timeout: 10000,
          stage: "local-enrich",
          apiLabel: `核验候选人公开关注列表（UID ${cleanUid} 第 ${pn} 页）`,
          expectedCodes: [0, 22115],
        },
      );
      if (json?.__meowSkipped) {
        return {
          status: "unknown",
          skipped: true,
          skipReason: json.message,
          ...(knownFollowingTotal !== undefined
            ? { following: knownFollowingTotal }
            : {}),
        };
      }
      if (json?.code === 22115) return { status: "private" };
      if (json?.code !== 0) {
        return {
          status: "unknown",
          ...(knownFollowingTotal !== undefined
            ? { following: knownFollowingTotal }
            : {}),
        };
      }
      const list = Array.isArray(json?.data?.list) ? json.data.list : [];
      const totalFollowings = Number(json?.data?.total ?? -1);
      if (Number.isFinite(totalFollowings) && totalFollowings >= 0) {
        knownFollowingTotal = totalFollowings;
      }
      const matchedUp = list.find((u) => String(u?.mid) === cleanUp);
      if (matchedUp) {
        const mtime = Number(matchedUp?.mtime || 0) || undefined;
        return {
          status: "followed",
          ...(mtime ? { followTime: mtime } : {}),
          ...(knownFollowingTotal !== undefined
            ? { following: knownFollowingTotal }
            : {}),
        };
      }
      seenCount += list.length;
      if (list.length < 50) {
        return {
          status:
            totalFollowings === 0 || seenCount >= totalFollowings
              ? "not_followed"
              : "unknown",
          ...(knownFollowingTotal !== undefined
            ? { following: knownFollowingTotal }
            : {}),
        };
      }
    }
    return {
      status: "unknown",
      ...(knownFollowingTotal !== undefined
        ? { following: knownFollowingTotal }
        : {}),
    };
  }

  /** 单人灯牌查询（用于增量补查未缓存灯牌的候选人，返回正负结论并包含熄灭状态） */
  async function fetchUserMedalWall(params, callbacks) {
    const cleanUid = String(params?.uid || "").trim();
    const cleanUp = String(params?.targetUpMid || "").trim();
    if (!/^\d+$/.test(cleanUid) || !/^\d+$/.test(cleanUp)) {
      throw new Error("非法 UID");
    }
    const wallEnv = await gmGetJson(
      `https://api.live.bilibili.com/xlive/web-ucenter/user/MedalWall?target_id=${encodeURIComponent(cleanUid)}`,
      {
        auth: params?.auth,
        callbacks,
        referer: `https://space.bilibili.com/${cleanUid}`,
        origin: "https://space.bilibili.com",
        stage: "fansClub",
        apiLabel: `查询用户粉丝灯牌（UID ${cleanUid}）`,
      },
    );
    if (wallEnv?.__meowSkipped) {
      return {
        uid: cleanUid,
        hasMedal: false,
        medalLevel: 0,
        medalName: "",
        medalLighted: false,
        guardLevel: 0,
        skipped: true,
        skipReason: wallEnv.message,
      };
    }
    if (wallEnv?.code !== 0) {
      throw new Error(`勋章墙查询失败 (code=${wallEnv?.code ?? "?"})`);
    }
    const wallData = wallEnv.data || {};
    const medals = Array.isArray(wallData.list) ? wallData.list : [];
    const wallUname = String(wallData.name || "");
    const wallAvatar = normalizeAvatarUrl(wallData.icon || "");
    const extraMedals = [];
    for (const m of medals) {
      const info = m?.medal_info;
      const otherUp = String(info?.target_id || "");
      if (!otherUp || otherUp === cleanUp) continue;
      const otherGuardLv = Number(info?.guard_level || 0);
      const otherLv = Number(info?.level || 0);
      if (otherLv <= 0 && otherGuardLv <= 0) continue;
      extraMedals.push({
        upMid: otherUp,
        uid: cleanUid,
        hasMedal: true,
        medalLevel: otherLv,
        medalName: String(info?.medal_name || ""),
        medalLighted: otherGuardLv > 0 ? true : null,
        guardLevel: otherGuardLv,
      });
    }
    const matched = medals.find(
      (m) => String(m?.medal_info?.target_id || "") === cleanUp,
    );
    if (matched?.medal_info) {
      const info = matched.medal_info;
      const guardLv = Number(info.guard_level || 0);
      return {
        uid: cleanUid,
        hasMedal: true,
        medalLevel: Number(info.level || 0),
        medalName: String(info.medal_name || ""),
        medalLighted: Boolean(
          extractMedalLighted(info, guardLv, matched?.uinfo_medal),
        ),
        guardLevel: guardLv,
        uname: wallUname,
        avatar: wallAvatar,
        extraMedals,
      };
    }
    return {
      uid: cleanUid,
      hasMedal: false,
      medalLevel: 0,
      medalName: "",
      medalLighted: false,
      guardLevel: 0,
      uname: wallUname,
      avatar: wallAvatar,
      extraMedals,
    };
  }

  /** UP 本人快速通道：对指定候选人 UID 列表批量核验是否关注当前登录账号（20 人/批 + 互关校准） */
  async function verifyFollowersBatch(params, callbacks) {
    const auth = normalizeAuth(params?.auth);
    const navStatus = await checkAuthStatus(auth, callbacks);
    if (!navStatus.isLogin || !navStatus.uid) {
      throw new Error("未检测到有效的 B 站登录态，无法使用关注快速校验通道");
    }
    const targetUpMid = String(params?.targetUpMid || navStatus.uid).trim();
    if (targetUpMid && targetUpMid !== navStatus.uid) {
      throw new Error(
        `当前登录账号 (UID ${navStatus.uid}) 与目标 UP 主 (UID ${targetUpMid}) 不一致，快速校验通道仅限 UP 主本人使用`,
      );
    }
    const assertNotAborted = makeAbortGuard(callbacks?.isAborted);
    const res = await verifyFollowersByInterrelations({
      upMid: navStatus.uid,
      candidateUids: Array.isArray(params?.candidateUids)
        ? params.candidateUids
        : [],
      cachedRelationUids: Array.isArray(params?.cachedRelationUids)
        ? params.cachedRelationUids
        : [],
      auth,
      callbacks,
      onProgress: callbacks?.onProgress,
      assertNotAborted,
    });
    return {
      checkedRelations: res.checkedRelations,
      truncated: res.truncated,
      ...(res.warning ? { warning: res.warning } : {}),
    };
  }

  // ==========================================================================
  // 四、唯一签名调用入口（所有内部能力严格隐藏在闭包内，拒绝任何未签名调用）
  // ==========================================================================
  const HANDLERS = {
    checkAuthStatus: (payload, cbs) => checkAuthStatus(payload?.auth, cbs),
    collectDynamic: (payload, cbs) => collectDynamicLocally(payload, cbs),
    collectVideo: (payload, cbs) => collectVideoLocally(payload, cbs),
    collectGlobal: (payload, cbs) => collectGlobalLocally(payload, cbs),
    fetchUserLevelsBatch: (payload, cbs) => fetchUserLevelsBatch(payload, cbs),
    fetchUserCard: (payload, cbs) => fetchUserCard(payload, cbs),
    fetchUserMedalWall: (payload, cbs) => fetchUserMedalWall(payload, cbs),
    fetchUserRecentDynamics: (payload, cbs) =>
      fetchUserRecentDynamics(payload, cbs),
    checkCandidateFollowsUp: (payload, cbs) =>
      checkCandidateFollowsUp(payload, cbs),
    verifyFollowersBatch: (payload, cbs) => verifyFollowersBatch(payload, cbs),
  };

  async function invoke(signedEnvelope, callbacks) {
    const payload = await verifySignedEnvelope(signedEnvelope);
    const handler = HANDLERS[signedEnvelope.method];
    if (typeof handler !== "function") {
      throw new Error(`未知的桥接方法：${signedEnvelope.method}`);
    }
    const prevCallbacks = activeInvokeCallbacks;
    activeInvokeCallbacks = callbacks || {};
    try {
      return await handler(payload, callbacks || {});
    } finally {
      activeInvokeCallbacks = prevCallbacks;
    }
  }

  const bridge = Object.freeze({
    version: BRIDGE_VERSION,
    allowedHost: "biliselection.nanorocky.top",
    authScheme: AUTH_SCHEME,
    supportsSignedInvoke: true,
    capabilities: Object.freeze(Object.keys(HANDLERS)),
    invoke,
  });

  try {
    Object.defineProperty(targetWin, "__MEOW_BILI_BRIDGE__", {
      value: bridge,
      writable: false,
      configurable: false,
    });
  } catch {
    targetWin.__MEOW_BILI_BRIDGE__ = bridge;
  }

  targetWin.dispatchEvent(
    new CustomEvent("meow-bili-bridge-ready", {
      detail: {
        version: BRIDGE_VERSION,
        authScheme: AUTH_SCHEME,
      },
    }),
  );
})();

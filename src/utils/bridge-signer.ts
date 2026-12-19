/**
 * ============================================================================
 * 本机桥接非对称签名器 (ECDSA P-256 + 1 秒混淆时间戳 + 一次性 Nonce)
 * ============================================================================
 * 【安全机制说明】
 * 1. 生产域严格锁定为 https://biliselection.nanorocky.top（本机开发允许 localhost / 127.0.0.1）；
 * 2. 前端仅在模块私有闭包内以 extractable=false 载入 ECDSA P-256 签名私钥并立即擦除临时字节缓冲；
 * 3. 油猴桥接插件仅内嵌对应 SPKI 公钥，只能验签、无法签发；
 * 4. 每次调用动态生成 128-bit 随机 Nonce、64-bit Salt，并用 SHA-256(salt|nonce|origin) 派生
 *    48-bit 掩码对毫秒时间戳做异或 + Base36 + 校验字节混淆，有效期严格限制在 1 秒内且单次防重放。
 */

export const PRODUCTION_BRIDGE_ORIGIN = "https://biliselection.nanorocky.top";
export const BRIDGE_AUTH_SCHEME = "ECDSA-P256-TS1S-V3";
export const BRIDGE_SIGNATURE_TTL_MS = 1000;

export interface SignedBridgeEnvelope {
  v: 3;
  scheme: typeof BRIDGE_AUTH_SCHEME;
  method: string;
  origin: string;
  tsObf: string;
  salt: string;
  nonce: string;
  payloadHash: string;
  payloadJson: string;
  sig: string;
}

// 仅用于与本机油猴插件公钥配对的 ECDSA P-256 签名材料（分片 + 动态异或掩码，导入后立即擦除明文缓冲）
const KEY_CHUNKS: readonly string[] = [
  "W49ZqNejeS91EfwklmV8NnoYprCg2/cx",
  "gCehlkOrWgaKL7qq1aznA+7ff71KrROS",
  "zzVEF1V/TACN8rNoqjNg0FOlHBi3Jwo+",
  "s9JXhQ0R8LAlkiynO/do78ntC9wow+Yy",
  "vVp+u747PFm8SosRRP9rQ7AyJMxsdFNn",
  "zcP66mCvbW+ohY4IeLLgtX1t",
];
const KEY_MASK = [0x7a, 0x3e, 0x91, 0xc4, 0x5b, 0x0f, 0x82, 0xd6];

let cachedSigningKeyPromise: Promise<CryptoKey> | null = null;

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, "0");
  }
  return out;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

async function sha256Bytes(text: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

function randomHex(byteLen: number): string {
  const buf = new Uint8Array(byteLen);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

/** 校验当前页面是否处于允许调用本机桥接插件的合法源 */
export function isAllowedBridgeOrigin(origin: string): boolean {
  if (origin === PRODUCTION_BRIDGE_ORIGIN) return true;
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

/** 将毫秒时间戳使用 salt + nonce + origin 派生的 48-bit 掩码做混淆编码 */
async function obfuscateTimestamp(
  nowMs: number,
  salt: string,
  nonce: string,
  origin: string,
): Promise<string> {
  const maskDigest = await sha256Bytes(`meow-ts-v3|${salt}|${nonce}|${origin}`);
  let mask48 = 0n;
  for (let i = 0; i < 6; i++) {
    mask48 = (mask48 << 8n) | BigInt(maskDigest[i]);
  }
  const tsBig = BigInt(nowMs) & 0xffffffffffffn;
  const obfVal = (tsBig ^ mask48) & 0xffffffffffffn;
  const chk = Number(((tsBig >> 8n) ^ (mask48 & 0xffn)) & 0xffn)
    .toString(16)
    .padStart(2, "0");
  return `${obfVal.toString(36).padStart(10, "0")}.${chk}`;
}

/** 加载不可导出 (extractable=false) 的 ECDSA P-256 签名密钥 */
async function getSigningKey(): Promise<CryptoKey> {
  if (cachedSigningKeyPromise) return cachedSigningKeyPromise;
  cachedSigningKeyPromise = (async () => {
    const parts = KEY_CHUNKS.map((c) => base64ToBytes(c));
    const totalLen = parts.reduce((acc, p) => acc + p.length, 0);
    const pkcs8 = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of parts) {
      pkcs8.set(part, offset);
      offset += part.length;
    }
    for (let i = 0; i < pkcs8.length; i++) {
      pkcs8[i] =
        pkcs8[i] ^ KEY_MASK[i % KEY_MASK.length] ^ ((i * 31 + 17) & 0xff);
    }
    try {
      return await crypto.subtle.importKey(
        "pkcs8",
        pkcs8,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["sign"],
      );
    } finally {
      // 导入完成后立即覆写清零临时密钥缓冲
      pkcs8.fill(0);
    }
  })();
  return cachedSigningKeyPromise;
}

/** 为一次本机桥接 RPC 调用构造带 ECDSA P-256 签名与 1 秒混淆时间戳的信封 */
export async function signBridgeCall(
  method: string,
  payload: unknown,
): Promise<SignedBridgeEnvelope> {
  if (typeof window === "undefined") {
    throw new Error("签名器仅支持在浏览器环境运行");
  }
  const origin = window.location.origin;
  if (!isAllowedBridgeOrigin(origin)) {
    throw new Error(
      `当前域 (${origin}) 未授权调用猫猫 B 站桥接插件，仅允许 ${PRODUCTION_BRIDGE_ORIGIN}`,
    );
  }

  const salt = randomHex(8);
  const nonce = randomHex(16);
  const payloadJson = JSON.stringify(payload ?? {});
  const payloadHash = bytesToHex(await sha256Bytes(payloadJson));
  const tsObf = await obfuscateTimestamp(Date.now(), salt, nonce, origin);

  const canonical = [
    "MEOW_BILI_V3",
    method,
    origin,
    tsObf,
    salt,
    nonce,
    payloadHash,
  ].join("|");

  const key = await getSigningKey();
  const sigBuf = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(canonical),
  );

  return {
    v: 3,
    scheme: BRIDGE_AUTH_SCHEME,
    method,
    origin,
    tsObf,
    salt,
    nonce,
    payloadHash,
    payloadJson,
    sig: bytesToBase64(new Uint8Array(sigBuf)),
  };
}

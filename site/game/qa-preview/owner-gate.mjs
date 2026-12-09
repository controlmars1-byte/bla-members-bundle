// Ephemeral owner-only QA credential, independent of any member identity.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = value => createHash("sha256").update(value).digest();
const COLLISION_SAFE_LENGTH = 32;
const MAX_AGE_MS = 60 * 60 * 1_000;
const ATTEMPTS_PER_WINDOW = 6;
const WINDOW_MS = 60_000;
export const COOKIE_NAME = "__Host-lolnba-qa";

function validToken(token) {
  return typeof token === "string" && TOKEN.test(token) &&
    Buffer.from(token, "base64url").toString("base64url") === token;
}

/** A single redeemable code per process, with bounded shared failed attempts. */
export function makeOwnerGate({ code, expiresAt, clock = Date.now } = {}) {
  if (!validToken(code) || !Number.isSafeInteger(expiresAt) || expiresAt <= clock()) {
    throw new Error("A valid QA-only unlock code and expiry are required");
  }
  const expected = hash(code);
  const key = randomBytes(COLLISION_SAFE_LENGTH);
  let consumed = false, blockedUntil = 0, attempts = 0;

  function redeem(candidate) {
    const now = clock();
    if (now >= expiresAt || consumed) return { status: 403 };
    if (now >= blockedUntil) { attempts = 0; blockedUntil = now + WINDOW_MS; }
    if (attempts >= ATTEMPTS_PER_WINDOW) return { status: 429 };
    attempts++;

    // Do not compare ACL codes as ordinary strings or log them.
    if (!validToken(candidate) || !timingSafeEqual(expected, hash(candidate))) return { status: 403 };
    const until = Math.min(expiresAt, now + MAX_AGE_MS);
    const nonce = randomBytes(COLLISION_SAFE_LENGTH).toString("base64url");
    const message = String(until) + "." + nonce;
    const signature = createHmac("sha256", key).update(message).digest("base64url");
    const cookie = COOKIE_NAME + "=" + message + "." + signature +
      "; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=" + Math.floor((until - now) / 1_000);
    consumed = true;
    return { status: 204, cookie };
  }

  function authenticated(rawCookie) {
    if (typeof rawCookie !== "string" || rawCookie.length > 4_096 || clock() >= expiresAt) return false;
    const matches = rawCookie.split(";").map(v => v.trim()).filter(v => v.startsWith(COOKIE_NAME + "="));
    if (matches.length !== 1) return false;
    const parts = matches[0].slice(COOKIE_NAME.length + 1).split(".");
    if (parts.length !== 3 || !/^\d{1,15}$/.test(parts[0]) || !validToken(parts[1]) || !validToken(parts[2])) return false;
    const until = Number(parts[0]);
    if (until <= clock() || until > expiresAt) return false;
    const expected = createHmac("sha256", key).update(parts[0] + "." + parts[1]).digest();
    return timingSafeEqual(expected, Buffer.from(parts[2], "base64url"));
  }

  return Object.freeze({ redeem, authenticated });
}

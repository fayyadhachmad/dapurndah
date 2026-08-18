/**
 * src/lib/telegram-auth.ts
 *
 * Admin authorization helper for the Telegram CMS.
 * Reads allowed admin IDs from TELEGRAM_ADMIN_USER_ID env var.
 *
 * SECURITY:
 * - Never log user IDs or token values.
 * - Must only be called from server-side code (API routes / Server Components).
 */

import "server-only";

// ── Admin whitelist ────────────────────────────────────────────────────────────

/**
 * Returns the set of authorized admin Telegram user IDs.
 * Reads from TELEGRAM_ADMIN_USER_ID env var (comma-separated for future
 * multi-admin support).
 *
 * Falls back to the hardcoded owner ID if the env var is missing, so the
 * bot is never locked out in a misconfigured environment.
 */
function getAdminUserIds(): Set<number> {
  const raw = process.env.TELEGRAM_ADMIN_USER_ID ?? "5418840286";
  const ids = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const n = parseInt(s, 10);
      return isNaN(n) ? null : n;
    })
    .filter((n): n is number => n !== null);

  return new Set(ids);
}

// ── Public API ─────────────────────────────────────────────────────────────────

/**
 * Returns true if the given Telegram user ID is an authorized CMS admin.
 *
 * @param userId - The numeric Telegram user ID from `message.from.id`
 */
export function isTelegramAdmin(userId: number): boolean {
  return getAdminUserIds().has(userId);
}

/**
 * Verifies the X-Telegram-Bot-Api-Secret-Token header value against
 * the TELEGRAM_WEBHOOK_SECRET env var.
 *
 * Returns false if the env var is not set or the values do not match.
 *
 * @param headerValue - Value of the X-Telegram-Bot-Api-Secret-Token header
 */
export function isValidWebhookSecret(headerValue: string | null): boolean {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || !headerValue) return false;
  // Use timing-safe comparison to prevent timing attacks
  if (secret.length !== headerValue.length) return false;
  let diff = 0;
  for (let i = 0; i < secret.length; i++) {
    diff |= secret.charCodeAt(i) ^ headerValue.charCodeAt(i);
  }
  return diff === 0;
}

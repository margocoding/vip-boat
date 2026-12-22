export const cookieChoiceKey = "vip-boat-cookie-consent-v2";
export const cookieChoiceVersion = "2026-12-21.2";
export const cookieChoiceLifetime = 180 * 24 * 60 * 60 * 1000;
export type CookieChoice = { necessary: true; analytics: boolean; savedAt: string; version: typeof cookieChoiceVersion };

export function parseCookieChoice(value: string | null, now = Date.now()): CookieChoice | null {
  try {
    const choice = JSON.parse(value ?? "null") as CookieChoice | null;
    if (!choice || choice.necessary !== true || typeof choice.analytics !== "boolean" || choice.version !== cookieChoiceVersion || typeof choice.savedAt !== "string") return null;
    const savedAt = Date.parse(choice.savedAt);
    if (!Number.isFinite(savedAt) || savedAt > now || now - savedAt >= cookieChoiceLifetime) return null;
    return choice;
  } catch { return null; }
}

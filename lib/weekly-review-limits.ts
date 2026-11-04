/** Matches backend `weekly-reviews/schemas.ts`. */
export const WR_TEXT_MAX = 25_000;
export const WR_ACTION_MAX = 1_000;
export const WR_WEEK_LABEL_MAX = 64;
export const WR_ROOM_NAME_MAX = 120;

/**
 * HTML `<input type="time">` may return `HH:mm` or `HH:mm:ss`.
 * Backend expects `HH:mm` (24-hour).
 */
export function normalizeMeetingTime(value: string): string {
  const raw = value.trim();
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(raw);
  if (!match) return raw;
  return `${match[1]}:${match[2]}`;
}

export function isValidMeetingTime(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(normalizeMeetingTime(value));
}

/**
 * Shared writing limits — keep character caps in sync with backend Zod schemas.
 * Long fields also use a tighter word cap so pasted dumps are stopped in the UI.
 */

export const FIELD_LIMIT = {
  /** Weekly review narratives */
  weeklyReview: 25_000,
  weeklyReviewAction: 1_000,
  weekLabel: 64,
  roomName: 120,

  /** Management packet / referral narratives */
  narrative: 5_000,
  priority: 240,
  note: 2_000,

  /** SWOT quadrants and point text */
  swot: 5_000,
  swotPoint: 2_000,
  correctionReason: 1_000,

  /** Daily coaching logs */
  dailyLog: 10_000,
  sessionTitle: 200,

  /** Feedback, support-task details, workspace notes */
  feedback: 20_000,
  supportDetails: 20_000,
  supportInstruction: 1_000,
  supportTitle: 500,
  progressNote: 5_000,

  /** Action items, Eisenhower, monitoring */
  title: 240,
  longText: 10_000,
  observation: 10_000,
  checklistDescription: 1_000,

  /** Assignments / handoff */
  handoff: 5_000,
  transferReason: 2_000,
  completionReason: 2_000,

  /** Admin */
  teamDescription: 2_000,
  teamName: 120,
  activityDescription: 2_000,
  activityName: 120,
  performanceSummary: 10_000,
  verdict: 500,

  /** Work log */
  workNotes: 5_000,
  commitment: 2_000,
} as const;

/** Fallback when a textarea has no explicit maxLength. */
export const DEFAULT_MAX_WORDS = 400;

export function countWords(text: string): number {
  const parts = text.trim().match(/\S+/g);
  return parts ? parts.length : 0;
}

/**
 * Practical word caps for the character limits used in the API.
 * ~5–6 characters per word would make 25,000 characters thousands of words;
 * users dump documents long before that, so the UI stops earlier.
 */
export function wordsForCharLimit(chars: number): number {
  if (chars <= 80) return 12;
  if (chars <= 120) return 20;
  if (chars <= 200) return 30;
  if (chars <= 240) return 40;
  if (chars <= 500) return 80;
  if (chars <= 1_000) return 120;
  if (chars <= 2_000) return 200;
  if (chars <= 5_000) return 400;
  if (chars <= 10_000) return 500;
  return 800;
}

export function clampToWordLimit(text: string, maxWords: number): string {
  if (maxWords <= 0 || countWords(text) <= maxWords) return text;
  const matches = [...text.matchAll(/\S+/g)];
  const last = matches[maxWords - 1];
  if (!last || last.index == null) return text;
  return text.slice(0, last.index + last[0].length);
}

export function constrainWriting(
  text: string,
  opts: { maxWords?: number; maxChars?: number },
): string {
  let next = text;
  if (opts.maxWords != null) next = clampToWordLimit(next, opts.maxWords);
  if (opts.maxChars != null && next.length > opts.maxChars) {
    next = next.slice(0, opts.maxChars);
  }
  return next;
}

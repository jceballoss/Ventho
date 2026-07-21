// Argentina is UTC-3
export const AR_OFFSET_MS = 3 * 60 * 60 * 1000;

/** "YYYY-MM-DD" from a timestamp in AR timezone */
export function dateFromTimestamp(ts: number): string {
  const d = new Date(ts - AR_OFFSET_MS);
  return d.toISOString().split("T")[0];
}

/** 0-23 hour from a timestamp in AR timezone */
export function hourFromTimestamp(ts: number): number {
  return new Date(ts - AR_OFFSET_MS).getUTCHours();
}

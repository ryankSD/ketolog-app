import { toLocalDateKey } from './client-utils';

export interface Clock {
  /** 0 to 23 */
  hour: number;
  hour12: number;
  minute: number;
  isPm: boolean;
}

/** Reads a "13:05" time. */
export function toClock(time: string): Clock {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  return { hour, hour12: hour % 12 || 12, minute, isPm: hour >= 12 };
}

/** Writes a "13:05" time. */
export function toTimeValue(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/**
 * The hour someone most likely means by "9" when logging food. Today, that is
 * the last time it was 9 o'clock. On other days AM or PM stays as it was.
 */
export function getRecentHour(
  hour12: number,
  dateKey: string,
  isPm: boolean,
  now: Date = new Date()
): number {
  const morning = hour12 % 12;
  const afternoon = morning + 12;
  if (dateKey !== toLocalDateKey(now)) return isPm ? afternoon : morning;
  return afternoon <= now.getHours() ? afternoon : morning;
}

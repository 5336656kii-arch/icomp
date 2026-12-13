const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

export function getTashkentDateString(date: Date = new Date()): string {
  const shifted = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTashkentDaysAgoString(daysAgo: number): string {
  const todayStr = getTashkentDateString();
  const todayMidnight = new Date(`${todayStr}T00:00:00+05:00`);
  const target = new Date(
    todayMidnight.getTime() - daysAgo * 24 * 60 * 60 * 1000
  );
  return getTashkentDateString(target);
}

export function getTashkentMonthStartString(date: Date = new Date()): string {
  const today = getTashkentDateString(date);
  return `${today.slice(0, 7)}-01`;
}

export function tashkentDateRangeToIso(fromDateStr: string, toDateStr: string): {
  fromIso: string;
  toIso: string;
} {
  const cleanFrom = /^\d{4}-\d{2}-\d{2}$/.test(fromDateStr)
    ? fromDateStr
    : getTashkentMonthStartString();
  const cleanTo = /^\d{4}-\d{2}-\d{2}$/.test(toDateStr)
    ? toDateStr
    : getTashkentDateString();

  const fromIso = new Date(`${cleanFrom}T00:00:00+05:00`).toISOString();
  const toIso = new Date(`${cleanTo}T23:59:59.999+05:00`).toISOString();

  return { fromIso, toIso };
}

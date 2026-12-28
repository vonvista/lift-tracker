const pad = (n: number) => String(n).padStart(2, '0');

/** Calendar day in the device's time zone, as YYYY-MM-DD. */
export const dayKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const fromDayKey = (key: string) => {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (date: Date, days: number) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Monday of the date's week. */
export const startOfWeek = (date: Date) => addDays(date, -((date.getDay() + 6) % 7));

/** The chosen day, keeping the time of day from `time`. */
export function atDay(key: string, time: Date): string {
  const date = fromDayKey(key);
  date.setHours(time.getHours(), time.getMinutes(), time.getSeconds(), 0);
  return date.toISOString();
}

export const formatDay = (key: string, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }) =>
  fromDayKey(key).toLocaleDateString(undefined, options);

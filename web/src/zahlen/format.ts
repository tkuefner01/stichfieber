import { language, t } from "../texts";

export const locale = language === "de" ? "de-DE" : "en-GB";

export const number = (n: number): string => n.toLocaleString(locale);

/** "26.12." or "KW 52"; the long form of a day names weekday and month. */
export function columnName(column: string, long = false): string {
  const week = /-W(\d+)$/.exec(column);
  if (week) return t.numbers.week(Number(week[1]));
  const day = new Date(`${column}T12:00:00`);
  return day.toLocaleDateString(locale, long ? { weekday: "short", day: "numeric", month: "long" } : { day: "numeric", month: "numeric" });
}

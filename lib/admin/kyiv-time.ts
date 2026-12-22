// Display and calendar dates only. Store and compare instants in UTC.
export const kyivTimeZone = "Europe/Kyiv";

const calendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: kyivTimeZone, year: "numeric", month: "2-digit", day: "2-digit",
});

export function kyivDateKey(instant = new Date(), daysAgo = 0) {
  const values = Object.fromEntries(calendar.formatToParts(instant).map(p => [p.type, Number(p.value)]));
  // Subtract calendar days, including the 23/25-hour days at DST transitions.
  return new Date(Date.UTC(values.year, values.month - 1, values.day - daysAgo))
    .toISOString().slice(0, 10);
}

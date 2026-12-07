const MAX_KOPECKS = 2_147_483_647;
const dateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit",
});

export function businessDay(when: Date) {
  const parts = Object.fromEntries(dateFormatter.formatToParts(when).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function parseBusinessDay(value: string, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value > businessDay(now) || value < "2000-01-01") return null;
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export function parseHryvnias(value: string) {
  const clean = value.trim();
  if (!/^\d{1,8}(?:[,.]\d{1,2})?$/.test(clean)) return null;
  const [major, minor = ""] = clean.split(/[,.]/);
  const amount = Number(major) * 100 + Number(minor.padEnd(2, "0"));
  return amount <= MAX_KOPECKS ? amount : null;
}

type Payout = { settledKopecks: number; deductedKopecks: number };

export function codSummary(expected: number, collected: number | null, settlements: Payout[]) {
  const net = settlements.reduce((sum, entry) => sum + entry.settledKopecks, 0);
  const deductions = settlements.reduce((sum, entry) => sum + entry.deductedKopecks, 0);
  return {
    net, deductions,
    outstanding: collected === null ? null : Math.max(0, collected - net - deductions),
    discrepancy: collected === null ? null : collected - expected,
  };
}

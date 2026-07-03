// Date-range presets for the Analytics dashboard filters.
//
// Ranges are computed from the DEVICE's local calendar (so "Today" means the
// user's local day) and returned as UTC ISO-8601 instants — the backend stores
// timestamps in UTC and compares against them. `start` is inclusive, `end`
// exclusive; both omitted means all-time.

export type DatePresetKey =
  | "all"
  | "today"
  | "yesterday"
  | "week"
  | "month"
  | "3months"
  | "6months"
  | "custom";

export interface DateRange {
  start?: string;
  end?: string;
}

export const DATE_PRESETS: { key: DatePresetKey; label: string }[] = [
  { key: "all", label: "All Time" },
  { key: "today", label: "Today" },
  { key: "yesterday", label: "Yesterday" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "3months", label: "Last 3 Months" },
  { key: "6months", label: "Last 6 Months" },
  { key: "custom", label: "Custom Range" },
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

// Resolve a non-custom preset into a concrete UTC range.
export function presetRange(key: Exclude<DatePresetKey, "custom">): DateRange {
  const now = new Date();
  const today = startOfDay(now);

  switch (key) {
    case "all":
      return {};
    case "today":
      return { start: today.toISOString(), end: now.toISOString() };
    case "yesterday": {
      const y = new Date(today);
      y.setDate(y.getDate() - 1);
      return { start: y.toISOString(), end: today.toISOString() };
    }
    case "week": {
      // Week starts Monday (matches the backend's ISO weekday bounds).
      const dow = (today.getDay() + 6) % 7; // 0 = Monday
      const monday = new Date(today);
      monday.setDate(monday.getDate() - dow);
      return { start: monday.toISOString(), end: now.toISOString() };
    }
    case "month": {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      return { start: first.toISOString(), end: now.toISOString() };
    }
    case "3months": {
      const from = new Date(today);
      from.setMonth(from.getMonth() - 3);
      return { start: from.toISOString(), end: now.toISOString() };
    }
    case "6months": {
      const from = new Date(today);
      from.setMonth(from.getMonth() - 6);
      return { start: from.toISOString(), end: now.toISOString() };
    }
  }
}

// Build a range from two local calendar days (inclusive of the whole end day).
export function customRange(from: Date, to: Date): DateRange {
  const start = startOfDay(from);
  const endExclusive = startOfDay(to);
  endExclusive.setDate(endExclusive.getDate() + 1);
  return { start: start.toISOString(), end: endExclusive.toISOString() };
}

export function formatRangeLabel(from: Date | null, to: Date | null): string {
  if (!from || !to) return "Custom Range";
  const fmt = (d: Date) =>
    d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${fmt(from)} – ${fmt(to)}`;
}

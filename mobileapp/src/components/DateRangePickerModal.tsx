// Self-contained month-grid date range picker (no native dependency, works in
// Expo Go and on web). Tap a start day, then an end day; tap Apply to confirm.

import { Feather } from "@expo/vector-icons";
import React, { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { useColors } from "@/hooks/useColors";

interface Props {
  visible: boolean;
  initialFrom?: Date | null;
  initialTo?: Date | null;
  onClose: () => void;
  onApply: (from: Date, to: Date) => void;
}

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// Days (as Date | null padding) laid out Monday-first for a given month.
function monthGrid(view: Date): (Date | null)[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const lead = (first.getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(
    view.getFullYear(),
    view.getMonth() + 1,
    0,
  ).getDate();
  const cells: (Date | null)[] = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) {
    cells.push(new Date(view.getFullYear(), view.getMonth(), d));
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DateRangePickerModal({
  visible,
  initialFrom,
  initialTo,
  onClose,
  onApply,
}: Props) {
  const colors = useColors();
  const today = startOfDay(new Date());

  const [view, setView] = useState<Date>(
    startOfDay(initialFrom ?? new Date()),
  );
  const [from, setFrom] = useState<Date | null>(initialFrom ?? null);
  const [to, setTo] = useState<Date | null>(initialTo ?? null);

  const cells = useMemo(() => monthGrid(view), [view]);

  const handleDayPress = (day: Date) => {
    if (day.getTime() > today.getTime()) return; // no future days
    if (!from || (from && to)) {
      setFrom(day);
      setTo(null);
    } else if (day.getTime() < from.getTime()) {
      setFrom(day);
    } else {
      setTo(day);
    }
  };

  const inRange = (day: Date): boolean => {
    if (!from) return false;
    const end = to ?? from;
    return day.getTime() >= from.getTime() && day.getTime() <= end.getTime();
  };

  const isEdge = (day: Date): boolean =>
    (from != null && sameDay(day, from)) || (to != null && sameDay(day, to));

  const changeMonth = (delta: number) => {
    setView(new Date(view.getFullYear(), view.getMonth() + delta, 1));
  };

  const canApply = from != null && to != null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={styles.headerRow}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Select date range
            </Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Feather name="x" size={22} color={colors.mutedForeground} />
            </Pressable>
          </View>

          <View style={styles.monthNav}>
            <Pressable
              onPress={() => changeMonth(-1)}
              hitSlop={8}
              style={[styles.navBtn, { backgroundColor: colors.muted }]}
            >
              <Feather name="chevron-left" size={20} color={colors.foreground} />
            </Pressable>
            <Text style={[styles.monthLabel, { color: colors.foreground }]}>
              {MONTHS[view.getMonth()]} {view.getFullYear()}
            </Text>
            <Pressable
              onPress={() => changeMonth(1)}
              hitSlop={8}
              style={[styles.navBtn, { backgroundColor: colors.muted }]}
            >
              <Feather name="chevron-right" size={20} color={colors.foreground} />
            </Pressable>
          </View>

          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text
                key={i}
                style={[styles.weekday, { color: colors.mutedForeground }]}
              >
                {w}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((day, i) => {
              if (!day) return <View key={i} style={styles.cell} />;
              const selected = isEdge(day);
              const within = inRange(day);
              const future = day.getTime() > today.getTime();
              return (
                <Pressable
                  key={i}
                  style={styles.cell}
                  onPress={() => handleDayPress(day)}
                  disabled={future}
                >
                  <View
                    style={[
                      styles.dayInner,
                      within && {
                        backgroundColor: selected
                          ? colors.primary
                          : colors.accent,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        {
                          color: future
                            ? colors.border
                            : selected
                              ? colors.primaryForeground
                              : within
                                ? colors.accentForeground
                                : colors.foreground,
                        },
                      ]}
                    >
                      {day.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.footer}>
            <Pressable
              onPress={onClose}
              style={[styles.footBtn, { borderColor: colors.border }]}
            >
              <Text style={[styles.footBtnText, { color: colors.foreground }]}>
                Cancel
              </Text>
            </Pressable>
            <Pressable
              onPress={() => canApply && onApply(from!, to!)}
              disabled={!canApply}
              style={[
                styles.footBtn,
                styles.applyBtn,
                {
                  backgroundColor: canApply ? colors.primary : colors.muted,
                  borderColor: canApply ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.footBtnText,
                  {
                    color: canApply
                      ? colors.primaryForeground
                      : colors.mutedForeground,
                  },
                ]}
              >
                Apply
              </Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    padding: 24,
  },
  sheet: { borderRadius: 20, borderWidth: 1, padding: 18 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  title: { fontFamily: "Inter_700Bold", fontSize: 17 },
  monthNav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  navBtn: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  monthLabel: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
  weekRow: { flexDirection: "row", marginBottom: 4 },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontFamily: "Inter_600SemiBold",
    fontSize: 12,
  },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  cell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 2,
  },
  dayInner: {
    width: "100%",
    height: "100%",
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: { fontFamily: "Inter_500Medium", fontSize: 14 },
  footer: { flexDirection: "row", gap: 12, marginTop: 16 },
  footBtn: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  applyBtn: {},
  footBtnText: { fontFamily: "Inter_600SemiBold", fontSize: 15 },
});

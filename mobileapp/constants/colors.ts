/**
 * Semantic design tokens for the Field Agent mobile app.
 *
 * The palette is synced from the sibling web admin artifact (webapp/src/index.css)
 * so both surfaces share one cohesive visual identity: an azure primary on cool
 * slate neutrals with a deep-navy dark mode.
 */

const colors = {
  light: {
    // Legacy aliases (kept for backward compatibility with scaffold code)
    text: "#0f172a",
    tint: "#0284c7",

    // Core surfaces
    background: "#f6f7f9",
    foreground: "#0f172a",

    // Cards / elevated surfaces
    card: "#ffffff",
    cardForeground: "#0f172a",

    // Primary action color (buttons, links, active states)
    primary: "#0284c7",
    primaryForeground: "#f8fafc",

    // Secondary / less-emphasis interactive surfaces
    secondary: "#f1f5f9",
    secondaryForeground: "#0f172a",

    // Muted / subdued elements (dividers, timestamps, placeholders)
    muted: "#f1f5f9",
    mutedForeground: "#64748b",

    // Accent highlights (badges, selected items, focus rings)
    accent: "#e0f2fe",
    accentForeground: "#0369a1",

    // Destructive actions (delete, error states)
    destructive: "#ef4444",
    destructiveForeground: "#f8fafc",

    // Status colors
    success: "#16a34a",
    successForeground: "#f0fdf4",
    warning: "#d97706",
    warningForeground: "#fffbeb",

    // Route map semantics
    tracked: "#0284c7",
    untracked: "#d97706",

    // Borders and input outlines
    border: "#e2e8f0",
    input: "#e2e8f0",
  },

  dark: {
    text: "#f8fafc",
    tint: "#38bdf8",

    background: "#0f172a",
    foreground: "#f8fafc",

    card: "#1e293b",
    cardForeground: "#f8fafc",

    primary: "#0ea5e9",
    primaryForeground: "#f8fafc",

    secondary: "#1e293b",
    secondaryForeground: "#f8fafc",

    muted: "#1e293b",
    mutedForeground: "#94a3b8",

    accent: "#0c4a6e",
    accentForeground: "#e0f2fe",

    destructive: "#f87171",
    destructiveForeground: "#450a0a",

    success: "#22c55e",
    successForeground: "#052e16",
    warning: "#f59e0b",
    warningForeground: "#451a03",

    tracked: "#38bdf8",
    untracked: "#f59e0b",

    border: "#334155",
    input: "#334155",
  },

  // Border radius (in px). Synced from the web artifact's --radius (0.5rem).
  radius: 10,
};

export default colors;

# UI Theme Prompt — EMS Design System

Use this prompt to recreate the EMS visual language in another project.

---

## Design direction

Build a modern, professional, dashboard-style UI with a **light-first, dark-toggleable** theme. The aesthetic is "quiet, card-based workspace": a soft slate canvas with white floating sheets, one blue accent, and a blue-violet gradient brand mark. It should feel like a polished SaaS admin panel — calm neutrals, clear hierarchy, subtle motion, and strong accessibility (reduced-motion aware). Two visual modes: a soft cool-slate **light** theme and a deep navy **dark** theme, toggled from the top bar and persisted to localStorage.

---

## Typography

- Body font: `"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif` (weights 400/500/600/700).
- Display/headline font: `"Bricolage Grotesque", "Segoe UI", system-ui, -apple-system, sans-serif` (weights 200–800, variable). Used for page titles, hero headings, auth headings.
- Load both from Google Fonts.
- Base line-height 1.6; headings 1.25. Use `font-variant-numeric: tabular-nums` for live counters/timers.

---

## Design tokens (CSS variables)

Define on `:root` (dark-ish defaults) and override via `[data-theme="light"]` / `[data-theme="dark"]` on `<html>`.

```css
:root {
  --primary: #2563eb;
  --primary-soft: #edf3ff;
  --primary-dark: #1d4ed8;
  --blue-bright: #2f6bff;
  --violet: #7c3aed;
  --success: #12b76a; --success-soft: #ecfdf3;
  --warning: #f79009; --warning-soft: #fffaeb;
  --danger: #f04438;   --danger-soft: #fef3f2;
  --info: #0ba5ec;     --info-soft: #f0f9ff;
  --muted: #667085;
  --text: #101828;
  --border: #eaecf0;
  --border-soft: #f2f4f7;
  --bg: #eef0f3;
  --surface: #ffffff;
  --sheet: #fbfbfd;
  --radius: 16px;
  --radius-sm: 10px;
  --radius-pill: 999px;
  --shadow-sm: 0 1px 2px rgba(16, 24, 40, 0.05);
  --shadow: 0 4px 8px -2px rgba(16, 24, 40, 0.08), 0 12px 28px -6px rgba(16, 24, 40, 0.1);
  --font: "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
  --font-display: "Bricolage Grotesque", "Segoe UI", system-ui, -apple-system, sans-serif;
}
```

**Light theme** (scoped to `[data-theme="light"]`): cool slate neutrals — `--primary: #2f5fa8`, `--text: #16202f`, `--muted: #5d6a7d`, `--border: #dbe2ec`, `--border-soft: #eaf0f7`, `--bg: #e7ecf4`, `--surface: #ffffff`, `--sheet: #f5f8fd`. Canvas stays below pure white.

**Dark theme** (scoped to `[data-theme="dark"]`): deep navy — `--primary: #3b82f6`, `--text: #e7ecf3`, `--muted: #98a2b3`, `--border: #223042`, `--border-soft: #1a2534`, `--bg: #080b11`, `--surface: #0f1621`, `--sheet: #0b111a`. Success/warning/danger become brighter (`#32d583`, `#fdb022`, `#f97066`).

---

## Layout shell

- `body`: font-family var(--font), background var(--bg), color var(--text), antialiased.
- `.app-shell`: flex, gap 12px, padding 12px, min-height 100vh, background var(--bg). On mobile (≤820px) the sidebar becomes a fixed drawer.
- `.main-area`: flex column, white sheet (`var(--surface)`), border 1px var(--border), border-radius 20px, overflow hidden, min-height calc(100vh - 24px).
- `.content`: flex 1, padding 20px 24px 26px, overflow-y auto, background var(--sheet). This is where pages render with a subtle off-white tint distinct from the white sheet.
- `.sidebar`: 236px wide, white sheet, 1px border, border-radius 20px, sticky, height calc(100vh - 24px), overflow hidden.
- `.topbar`: 66px height, white surface, bottom border, sticky top 0, z-index 30, flex space-between.

---

## Components

**Cards**: `.card` — white surface, 1px border, radius var(--radius) (16px), padding 18px 20px, shadow-sm. Title row `.card-title` 14.5px bold.

**Buttons**: `.btn` — inline-flex, gap 7px, padding 9px 16px, radius-sm, 13.5px semibold, transition 0.14s. Variants: `.btn-primary` (primary bg, white text), `.btn-outline` (white bg, border), `.btn-success`, `.btn-danger`. Sizes `.btn-sm` (6px 11px, 12.5px), `.btn-lg` (12px 22px, 15px). `.btn-block` full width. `.btn-cta` primary with a colored shadow (topbar CTA). Press animation: scale 1 → 0.95 → 1 over 0.2s (disabled under reduced-motion).

**Badges**: `.badge` — pill, 20px min-height, 11px bold, capitalized. Color variants: success/warning/danger/info/primary/muted with soft backgrounds.

**Stat cards**: `.stat` — white, bordered, 16px radius, padding 16px 17px, shadow-sm. Number 27px/800. Label 11.5px muted.

**KPI cards**: `.kpi` — white, bordered, 16px radius, shadow-sm, hover lifts 3px with deeper shadow (hover: hover only). Header 13px semibold muted; value 27px/800; delta pill (up/down/flat).

**Forms**: `.field` (flex column, gap 5px, mb 13px), `.label` 12.5px semibold #475569, `.input/.textarea/.select` 9px 12px padding, radius-sm, 1px border, focus ring 3px rgba(37,99,235,0.13) with primary border. `.form-row` 2-col grid gap 12px.

**Tables**: `.table-wrap` bordered, 14px radius, padding. `th` uppercase 11px muted, letter-spacing 0.05em, bottom border. `td` 12px 14px, bottom border-soft. Hover row bg #fbfcfe. Last row no border.

**Avatars**: `.avatar` — 34px circle, primary bg, white uppercase bold. `.avatar-lg` 60px/21px. `.avatar-img` cover.

**Modals**: `.modal-overlay` fixed inset, rgba(15,23,42,0.45) backdrop, centered, z-index 1000, fade-in 0.18s. `.modal/.modal-card` white, 18px radius, max-width 560px, shadow 0 24px 60px. Sizes small (420), medium (560), large (800). Animated in/out with scale+translate; closing class swaps animation. Body scroll locked via `.modal-open`.

**Toasts**: `.toast-stack` fixed bottom-right. `.toast` white, 1px border, 3px left border in primary, radius-sm, shadow. Variants success/error/info recolor left border.

**Spinners/skeletons**: `.spinner` 24px, 2.5px border, primary top color, spin 0.7s. `.skeleton-row` shimmer gradient 1.3s.

---

## Auth screens

Two-column `.auth-layout` (1.05fr / 1fr) on desktop, single column on mobile. Left hero is a deep navy panel with three radial brand glows + aurora animation, white text, brand badge, headline (display font, italic emphasis words at weight 500), benefit points with hover slide + icon tile lean, and a 3-stat footer. Right side is a white form card with a soft radial glow. Centered login variant (`.auth-center-page`) puts a single white card on the same aurora background, with demo-account chips below the card.

---

## Public/marketing site

`.pub-shell` with sticky glass nav (rgba white 0.86 + blur 10px), hero with radial primary glow + white→canvas gradient, feature cards with dual shadow and hover lift, step cards, facts, contact grid, closing gradient band (indigo → primary → violet), footer. An aurora variant (`.pub-shell-aurora`) overlays the same deep-navy gradient + aurora for a dark marketing hero.

---

## Theme switching (JS)

- Storage key `"ems-theme"` in localStorage.
- On load, read stored value; if invalid, fall back to `prefers-color-scheme`.
- Apply by setting `document.documentElement.dataset.theme` and `style.colorScheme`.
- Toggle flips dark↔light and persists. Listen to `storage` events to sync across tabs.
- Run an inline script in `<head>` before first paint to set `data-theme` and avoid FOUC.

---

## Motion & accessibility

- Page entrance: fade + translateY(6px) over 0.22s (`ems-page-in`), applied to `.route-view`.
- Modal/overlay fade + scale animations (0.18–0.22s).
- Button press, card hover lifts (guarded by `@media (hover: hover)`).
- Drawer slide with visibility gating so a stalled transition can't trap a close button.
- All animations disabled under `prefers-reduced-motion: reduce`.
- Scrollbar styling (9px, rounded pill thumb).
- Focus rings: 2–3px primary outline on inputs/buttons.

---

## Responsive breakpoints

- 1180px: KPI grid 2-col, dash grid single column.
- 1000px: 2-col grids collapse; auth hero hidden.
- 900px: search box 180px; topbar CTA hidden; public hero single column.
- 860px: chat layout single column.
- 820px: topbar 62px, sidebar becomes fixed drawer with backdrop.
- 760px: KPI grid single column; search box hidden; timeline columns shrink.
- 720px: public nav links hidden.
- 700px: work-timer grid 2-col.
- 640px: clock widget stacks; content padding 14px 12px.
- 560px: tour float becomes full-width bottom.
- 480px: card padding 16px.
- 380px: topbar compact.

---

## Usage notes

- The canvas (`--bg`) is always slightly off-white/off-black — never pure white/black — to reduce glare.
- Neutrals carry a blue undertone so elements stay in one family.
- One accent color (blue) drives primary actions; status colors (green/amber/red/cyan) are reserved for semantic badges.
- The brand mark is a circular radial-gradient bead (blue → violet) used in sidebar/topbar/auth hero.
- Use `var(--primary-soft)` for active nav rows, hover states, and soft fills.
- Headings use the display face at weight 600 with slight negative letter-spacing; body at 400/500.
- Emphasized words in headlines are italic at weight 500.

---

## Implementation checklist

1. Add Google Fonts link for Plus Jakarta Sans + Bricolage Grotesque.
2. Paste the `:root` + `[data-theme]` token blocks into global CSS.
3. Add the FOUC-prevention inline script to `<head>`.
4. Implement `useTheme` hook (localStorage + system preference + storage sync).
5. Build layout shell (app-shell / sidebar / main-area / content / topbar).
6. Add component classes (card, btn, badge, stat, kpi, field, input, table, avatar, modal, toast, spinner).
7. Add responsive breakpoints and reduced-motion guards.
8. Wire theme toggle button (Sun/Moon icons) in topbar.
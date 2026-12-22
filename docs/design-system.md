# ZoroxGojo design system

Quiet, iOS-style fitness duel UI. One idea per screen, generous spacing, flat surfaces.

## Tokens (`app/globals.css`)

All tokens are CSS variables — never hardcode colors in components.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg-page` | `#F2F2F7` | `#000000` | Page background |
| `--bg-card` | `#FFFFFF` | `#1C1C1E` | Cards, sheets |
| `--bg-raised` | `#F2F2F7` | `#2C2C2E` | Raised surfaces, tooltips |
| `--bg-fill` / `--bg-fill-strong` | translucent gray | translucent gray | Chips, tracks, subtle fills |
| `--separator` | hairline | hairline | 0.5px borders |
| `--text-primary/secondary/tertiary` | black / 60% / 30% | white / 60% / 30% | Type hierarchy |
| `--accent-ui` | `#007AFF` | `#0A84FF` | Primary actions, active nav |
| `--destructive` | `#FF3B30` | `#FF453A` | Destructive actions |
| `--ring-workout/steps/water` | `#FF375F` `#30D158` `#64D2FF` | same | Activity ring colors |
| `--shadow-card` / `--shadow-raised` | soft | soft | Elevation |
| `--sheet-backdrop` | — | — | Sheet scrim |
| `--radius-card/button/input` | 20 / 14 / 12px | same | Radii |

Player colors come from `profiles.color`: A `#FF9F0A`, B `#0A84FF` — read them, never hardcode.

Legacy aliases (`--bg-elevated`, `--accent-a-*`, `--glass-*`) exist so older components keep working; new code uses the primary tokens.

## Type

- Font: system stack (`-apple-system, "SF Pro Display", Inter, system-ui…`).
- Scale: Large Title `clamp()` fluid, Title 22/28 semibold, Headline 17/22 semibold, Body 17/22, Subhead 15/20, Footnote 13/18.
- `tabular-nums` on every stat.

## Layout

- Mobile (<768px): bottom tab bar (49px + safe-area), bottom sheets, single column, 16px padding.
- Tablet (768–1023px): bottom tab bar, centered dialogs 560px.
- Desktop (≥1024px): fixed 248px sidebar, content max 1120px.
- `dvh` units, `env(safe-area-inset-*)` everywhere edges touch.
- Inputs ≥16px font to prevent iOS zoom; `touch-action: manipulation`; no horizontal scroll from 320px.

## Components (`components/ui/`)

`Button` (primary/tonal/destructive/ghost, press scale 0.97), `IconButton`, `Card`-style sections, `Sheet` (bottom sheet → centered dialog, drag dismiss, scroll lock, visualViewport keyboard awareness), `ConfirmDialog`, `SegmentedControl`, `Stepper` (44px targets), `PlayerAvatar`, `Sparkline`, `EmptyState` (5 SVG illustrations: challenges, logs, history, notifications, offline), `Toast`, `Banner`.

## Motion

- Springs for sheets/tabs: `stiffness 380, damping 32`.
- Animate only `transform` and `opacity`. Nothing over 600ms except winner reveal (800ms).
- `prefers-reduced-motion` → fades instead of movement (framer-motion `useReducedMotion`).

## Rules

- Sentence case, plain copy, no exclamation marks, no emoji (mood faces are SVG).
- lucide-react icons only, `strokeWidth={1.75}`.
- One accent per screen; WCAG AA contrast in both themes.
- Hover styles only under `@media (hover: hover)`; visible `:focus-visible` rings.

# Garnval — Design Language

A portable description of Garnval's visual design, written so a sibling project can
adopt the same language without copying markup. Captures the tokens, the reasoning,
and the intended feel.

## Overall feeling

A **cozy, warm, editorial** aesthetic — soft and pastel, closer to a boutique
lifestyle site than a utilitarian price-comparison tool. The vibe is deliberately
tactile and inviting ("cozy" is the recurring word in the codebase). Rounded,
gently-shadowed cards that lift on hover, warm gradients, serif display type.
Nothing sharp, flat, or corporate.

## Color system — Catppuccin

The entire palette is built on **[Catppuccin](https://catppuccin.com/)**, a
well-known pastel color system. Two themes only:

- **Latte** (light / "day mode") — warm morning-coffee light background
  (`#eff1f5` base, `#4c4f69` text)
- **Frappé** (dark / "night mode") — cool relaxed muted dark
  (`#303446` base, `#c6d0f5` text)

Everything is driven by CSS custom properties with a **semantic layer on top of the
raw palette**, so components never reference raw hex:

- `--primary` → **mauve/lavender** (the signature brand accent, a soft periwinkle)
- `--accent` → **peach**
- `--yarn-accent` → **pink**
- Sale/success → **green→teal gradient**; warning → yellow; error → red
- Surfaces layer from `crust` (deepest) → `mantle` → `base` → `surface0/1/2` for
  elevation

Note: the light theme intentionally **darkens several Catppuccin overlay values**
for better contrast — accessibility was tuned, not taken as-is.

## Typography

- **Display / headings:** `Fraunces` — a soft, warm serif (optical-size axis).
  Weight 600, line-height 1.3, *neutral* letter-spacing (negative tracking was
  deliberately removed for readability). Used on h1–h6 and even card titles.
- **Body / UI:** `Source Sans 3` — humanist sans. **Base font size is a large 18px
  with generous 1.8 line-height** — reading-comfort over density.
- **Numbers:** always `tabular-nums`, weight 700 for prices.

## Shape & depth

- **Generously rounded.** Radius scale: `sm 0.5rem`, base `0.75rem`, `lg 1rem`,
  `xl 1.5rem`. Pills/badges fully rounded (`9999px`).
- **Soft, warm, layered shadows** — never harsh. There's a signature
  `--shadow-glow` that emits a colored halo in the accent color ("cozy glow").
- **2px borders** are the default on cards and inputs (not 1px hairlines) —
  contributes to the soft, substantial feel.

## Signature components / motifs

- **Cozy card** (`.cozy-card`): 135° gradient from `card`→`crust`, 2px border,
  lifts `translateY(-4px)` on hover with a colored glow and border shifting to
  primary. A `::before` gradient sheen fades in on hover. Sale variant swaps the
  glow to green.
- **Category / brand chips:** small gradient tiles with a circular icon "wrapper"
  (56px) that scales up on hover.
- **Color swatches:** 42px circles with an inset "padding ring" (inset shadow
  creates a gap between the color fill and its border ring) — a distinctive detail.
  Out-of-stock = grayscale + faded; on-sale = green ring.
- **Sale badge:** green→teal gradient pill with `−NN%`.
- **Horizontal snap-scroll rows** for featured content; grids elsewhere.
- **Hero:** multi-stop diagonal gradient with radial "glow" blobs bleeding in from
  the corners.

## Motion

- Global **200ms `cubic-bezier(0.4,0,0.2,1)`** transition on
  color/bg/border/shadow/opacity/transform — everything eases.
- Hover = **lift + glow**. Cards translate up 2–4px.
- Named keyframes: `fade-in`, `slide-up`, `scale-in`, `shimmer` (skeletons),
  `gentle-pulse`, plus staggered `stagger-1…6` delays.
- Full `prefers-reduced-motion` and `:focus-visible` (3px ring) support —
  accessibility is a first-class concern.

## One-line summary

> A cozy, pastel, editorial UI built on the Catppuccin palette (Latte light /
> Frappé dark), with the warm Fraunces serif for display and Source Sans 3 for
> body, large readable type, generously rounded 2px-bordered cards that lift with a
> soft colored "glow" on hover, and mauve/lavender as the signature accent.

## Adapting for a sibling project

Keep the **structure** (Catppuccin tokens, Fraunces + Source Sans, rounded / glow /
lift language, semantic CSS-variable layer) but **let the new project re-pick its
accent**. Here the mauve→pink→peach→green mapping is tuned to a soft craft/textile
mood; a different domain may want a different accent hue from the same Catppuccin
ramp so it feels related, not cloned.

## Where the source of truth lives

- `src/app.css` — theme token definitions (`:root` / `[data-theme="latte"]` /
  `[data-theme="frappe"]`) and all component classes (`.cozy-card`, `.badge`,
  `.color-swatch`, `.hero-gradient`, etc.).
- `tailwind.config.js` — maps the CSS variables to Tailwind color/font/radius/shadow
  utilities (`ctp-*`, `bg-primary`, `font-display`, …).
- `src/app.html` — Google Fonts loading for Fraunces + Source Sans 3.

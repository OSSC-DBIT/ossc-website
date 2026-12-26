# Design system

The public site and the admin panel share one visual language: the Ubuntu-inspired aubergine and orange of the club logo, on a dark background.

## Colours

Defined as CSS variables in `frontend/src/app/globals.css` and mapped to Tailwind and shadcn/ui tokens.

| Token | Value | Use |
| --- | --- | --- |
| `background` | `#160a15` | Page background |
| `card` | `#1f0f1d` | Cards, panels |
| `border` | `#3a2436` | Borders, dividers |
| `line-strong` | `#523a4e` | Dashed empty states, stronger borders |
| `foreground` | `#f7f2f5` | Main text |
| `muted-foreground` | `#b5a3b0` | Secondary text |
| `faint` | `#8a7686` | Captions, metadata |
| `brand` | `#e95420` | Primary buttons, active states, highlights |
| `brand-strong` | `#ff6a33` | Hover on brand |
| `plum` | `#5e2750` | Gradients, glows |
| `aubergine` | `#2c001e` | Deep gradients |

Use the tokens (`bg-card`, `text-muted-foreground`, `border-border`, `text-brand`), never raw hex values in components.

## Type

- **Ubuntu Sans** (variable, with a width axis) for all text, **Ubuntu Sans Mono** for code, USNs and numbers in tables. Both load through `next/font` in `app/layout.tsx`.
- `.display` sets a narrower width and tighter letter spacing for large headings.
- Headings are a statement plus an optional quieter follow-on sentence in `text-muted-foreground`.
- Sentence case everywhere. No ALL-CAPS labels with wide letter spacing.

## Components and utilities

| Class / component | Where |
| --- | --- |
| `btn-primary`, `btn-ghost`, `btn-danger` | Pill buttons (`globals.css`) |
| `card`, `chip`, `input`, `label` | Surfaces, tags, form fields |
| `container-x` | Page width and side padding |
| `Reveal` (`components/fx.tsx`) | Scroll-in animation that is visible without JavaScript and respects reduced motion |
| `AuroraBackground`, `Counter`, `Spotlight` (`components/fx.tsx`) | Hero background, count-up numbers, hover spotlight |
| `PageHero`, `EmptyState`, `MemberCard`, `EventCard` (`components/site/ui.tsx`) | Shared public building blocks |
| `components/ui/*` | shadcn/ui primitives (button, sheet); add more with the shadcn CLI when needed |

React Bits components used (vendored in `src/components/`): Aurora (hero), LogoLoop (organization logo wall), MagicBento (About the club), FlowingMenu (tracks), CircularText (club badge), ScrollVelocity (motto band), ClickSpark (click sparks), CountUp, Magnet (Apply button), SpotlightCard.

## Rules

- **Mobile first.** Every page works at 390px with no horizontal scroll. Tables become cards below 640px. Tap targets are at least 44px on touch screens.
- **Content first.** Text and images are in the server-rendered HTML and visible before JavaScript loads. Effects add to the page, never gate it.
- **Reduced motion.** With `prefers-reduced-motion`, animations stop or become instant; WebGL backgrounds are skipped. WebGL also only runs on screens 640px and wider.
- **Restraint.** One accent colour. Animation where it means something (hero, hover, reveal), not on every block. No arrow icon on every button. Empty states say what will appear and offer one action.
- **Accessible.** Real buttons and links, labelled inputs, `aria-label` on icon-only buttons, visible focus rings, colour contrast of at least 4.5:1 for body text.

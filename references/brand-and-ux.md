# AAROS Visual Identity & Podcast Stage Guide

## Official AAR Palette & Typography

| Role | Hex / Value | Usage |
| --- | --- | --- |
| **AAR Navy** | `#0B1F3A` | Primary headings & executive identity |
| **Deep Navy** | `#061522` | Sidebar anchor, Command Stage, Podcast Stage |
| **Ink** | `#142839` | Body copy |
| **Copper** | `#B45F2A` | Middle `A` in `AAR` monogram & primary actions |
| **Light Copper** | `#D08A5A` | Active navigation accents & stage highlights |
| **Teal** | `#167C80` | Online/verified states, live proofs, focus rings |
| **Ivory** | `#FAF6EF` | Light canvas background & dark-mode light ink |
| **Sand** | `#F3E8D8` | Secondary washes & hover states |
| **Steel** | `#67717A` | Muted metadata (WCAG AA compliant) |
| **Line** | `#DAD8D0` | 1px architectural hairline dividers |

- **Headings:** `Georgia, "Times New Roman", serif` (`400` normal weight on display headings; `600` semibold on micro-headings).
- **UI & Body:** `Arial, Helvetica, sans-serif` with optical leading `calc(6px + 2.125ex)` and tabular numerals (`font-variant-numeric: tabular-nums`).
- **Theming Engine:** Native CSS `color-scheme` + `light-dark()` (`.scheme-only-light`, `.scheme-light-dark`, `.scheme-only-dark`) with strict `style-src 'self'` CSP.

## Podcast Stage — 4-Beat Zero-Scroll Visual Story

Click **Podcast Stage** in the top bar for a full-screen 16:9 presentation with `←` / `→` arrow-key navigation:

1. **`① The Idea`** — One giant title, one plain-English quote, and 3–4 crisp outcome chips.
2. **`② The AI Team`** — Animated 5-step horizontal relay (`Owner → Strategist → Builder → Delivery & Audit → Live Software`) with a glowing progress line and 1-sentence captions.
3. **`③ The Proof`** — Interactive verification screenshot spotlight (click any `✓` check to swap the screenshot) or 3-pillar full-stack architecture summary.
4. **`④ Use It Live`** — The actual working application embedded directly inside Beat 4.

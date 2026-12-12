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

- **Headings:** `Georgia, "Times New Roman", serif` (`400` normal weight for large display elegance; `600` semibold for micro-headings).
- **UI & Body:** `Arial, Helvetica, sans-serif` with optical line-height `calc(6px + 2.125ex)` and tabular numerals (`font-variant-numeric: tabular-nums`).
- **Theming Engine:** Native CSS `color-scheme` + `light-dark()` (`.scheme-only-light`, `.scheme-light-dark`, `.scheme-only-dark`) with zero JS theme overrides and strict `style-src 'self'` CSP.

## Podcast Stage 4-Beat Presentation Flow

Press **Podcast Stage** in the top bar (or **▶ Present on Podcast Stage** on `#factory`) for a single-viewport, zero-scroll keynote experience:

1. **`① The Idea`** — One giant title, one plain-English quote, and 3–4 crisp outcome chips.
2. **`② The AI Team`** — Animated 5-step horizontal relay (`Abdullah → Codex → Claude → Neon → Live Software`) with a glowing progress line and 1-sentence captions.
3. **`③ The Proof`** — Interactive Chromium verification screenshot spotlight (click any `✓` check to swap the hero screenshot) or 3-pillar full-stack architecture proof.
4. **`④ Use It Live`** — The actual working application embedded directly inside the slide (sandboxed browser app or auto-launched persistent SQLite server) with keyboard navigation (`←` / `→` / `Esc`) and a top-bar project switcher.

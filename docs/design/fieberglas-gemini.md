# Stichfieber — Complete Design System & Implementation Spec

**Design Direction:** *Fieberglas & Lampenlicht*

**Scope:** Complete Web App — Smartphone Portrait (`360–430 px`) & Shared Tablet Landscape (`1024 × 768 px`+)

**Target Stack:** Preact + CSS Custom Properties (no heavy images, inline SVG icons/QR, locally hosted WOFF2 fonts)

**Language & Tone:** German, concise UI copy, informal *Du-Form*

## 1. Core Concept & Visual Principles

The entire application is unified by two tactile metaphors from a cozy evening card game:

1. **Lampenlicht (*Spieltisch im Licht*):** A spotlighted deep-green felt surface anchors both the smartphone view and the shared tablet table, keeping focus on the active trick.

2. **Fieberglas:** Instead of repeating noisy 20-segment thermometer bars for every player, the fever metaphor is expressed cleanly:

   * **On Mobile:** Your own fever state is integrated as a sleek **6 px continuous thermal tube** along the bottom edge of the header, paired with a compact score pill. Opponents use small color-coded score chips.

   * **On Tablet:** Each player's compact glass seat pill features a color-coded score badge and a thin **4 px thermal bar** along its bottom edge.

### Non-Negotiable Rules

* **No hard black outlines:** Separate surfaces using frosted glass (`rgba` + `backdrop-filter: blur(14px)`) and ink-tinted shadows (`--shadow-tint`).

* **Invariant game semantics:** Card suit colors and fever scale colors **never change** across themes.

* **Single focal point:** When it is a player's turn, only the warm amber turn indicator (`--turn-glow`) and the single primary action demand attention.

* **Avoid generic patterns:** No SaaS card grids with uniform grey shadows, no all-caps micro-labels above everything, no middot chains (`A · B · C`), no decorative gradients, no neon-on-black.

## 2. Unified Design Tokens (CSS Custom Properties)

Use this single token block across both mobile and tablet views. *Abendlicht* (`data-theme="dark"`) is the recommended default for evening play; *Tageslicht* (`data-theme="light"`) is the daytime counterpart.

```
:root {
  /* Typography (host locally as WOFF2 with font-display: swap) */
  --font-display: 'Bricolage Grotesque', system-ui, -apple-system, sans-serif;
  --font-ui: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;

  /* Invariant 4-Color Skat Deck (WCAG AA on #FFFFFF, colorblind-safe) */
  --suit-herz:  #C92434; /* ♥ Crimson */
  --suit-karo:  #B85D00; /* ♦ Deep Amber (clearly distinct from Herz) */
  --suit-pik:   #1B6B46; /* ♠ Forest Green */
  --suit-kreuz: #1D2B36; /* ♣ Charcoal Navy */

  /* Invariant Fever Scale (Hot 20+ -> Cool 0 ❄) */
  --fever-hot:  #D62839; /* >= 16 pts (Overheated > 20) */
  --fever-warm: #E07A1F; /* 10–15 pts */
  --fever-mild: #D4A017; /* 5–9 pts (ALWAYS use #122633 dark text on this bg) */
  --fever-cool: #2B82A8; /* 1–4 pts */
  --fever-ice:  #1D6E96; /* 0 pts (Fieberfrei ❄) */

  /* Radii */
  --r-xs:   8px;   /* Small trick cards, mini chips */
  --r-sm:   10px;  /* Hand cards, opponent rows, trump choices */
  --r-md:   14px;  /* Buttons, tablet seat pills */
  --r-lg:   20px;  /* Felt table, Wertung card, modals */
  --r-xl:   24px;  /* Tablet overlays, slide-up sheets */
  --r-pill: 999px; /* Pills, badges, toasts, icon buttons */

  /* Spacing Scale */
  --sp-1: 4px;
  --sp-2: 8px;
  --sp-3: 12px;
  --sp-4: 16px;
  --sp-5: 20px;
  --sp-6: 24px;

  /* Motion */
  --ease-out:   cubic-bezier(0.22, 1, 0.36, 1);
  --dur-fast:   150ms;
  --dur-med:    260ms;
  --dur-flight: 380ms;
}

/* Dark Theme: "Abendlicht" (Default for evening play) */
[data-theme="dark"] {
  --bg:             #0F1A22;
  --bg-radial:      radial-gradient(circle at 50% 48%, #162B3C 0%, #0F1A22 75%);
  --surface:        rgba(26, 40, 51, 0.86);
  --surface-solid:  #1A2833;
  --surface-subtle: rgba(237, 243, 247, 0.08);
  --surface-hover:  rgba(237, 243, 247, 0.14);
  --ink:            #EDF3F7;
  --ink-muted:      #9DB1BF;
  --felt:           #143931;
  --felt-light:     #225B4E;
  --felt-border:    rgba(10, 26, 20, 0.65);
  --felt-ink:       #EEF6F4;
  --felt-ink-muted: rgba(238, 246, 244, 0.74);
  --accent:         #2EA39B;
  --accent-ink:     #082020;
  --turn-glow:      #F29E38;
  --turn-glow-soft: rgba(242, 158, 56, 0.34);
  --danger:         #E04856;
  --danger-ink:     #FFFFFF;
  --shadow-tint:    4, 10, 16;
  --scrim:          rgba(4, 10, 16, 0.64);
  --focus-ring:     #2EA39B;
}

/* Light Theme: "Tageslicht" */
[data-theme="light"] {
  --bg:             #EFF3F6;
  --bg-radial:      radial-gradient(circle at 50% 48%, #F8FAFC 0%, #E4E9EF 80%);
  --surface:        rgba(255, 255, 255, 0.86);
  --surface-solid:  #FFFFFF;
  --surface-subtle: rgba(18, 38, 51, 0.055);
  --surface-hover:  rgba(18, 38, 51, 0.11);
  --ink:            #122633;
  --ink-muted:      #4C6270;
  --felt:           #1C4F43;
  --felt-light:     #2B705E;
  --felt-border:    rgba(18, 48, 37, 0.32);
  --felt-ink:       #F2F7F5;
  --felt-ink-muted: rgba(242, 247, 245, 0.78);
  --accent:         #0F6E6E;
  --accent-ink:     #FFFFFF;
  --turn-glow:      #E07A1F;
  --turn-glow-soft: rgba(224, 122, 31, 0.28);
  --danger:         #B82534;
  --danger-ink:     #FFFFFF;
  --shadow-tint:    18, 38, 51;
  --scrim:          rgba(18, 38, 51, 0.38);
  --focus-ring:     #0F6E6E;
}

```

### Typography Scale & Roles

| Role | Font | Weight | Mobile | Tablet | Notes | 
| ----- | ----- | ----- | ----- | ----- | ----- | 
| Wordmark / Large Room Code | `Bricolage Grotesque` | 800 | `32px` | `40px–44px` | `letter-spacing: 0.04em` / `0.14em` | 
| Screen / Overlay Titles | `Bricolage Grotesque` | 800 | `20px` | `28px` | *Wertung*, *Fieberfrei!*, *Einstellungen* | 
| Player Name (Header) / Trick Winner | `Bricolage Grotesque` | 800 | `22px` | `22px` | `letter-spacing: -0.02em` | 
| Status Headline / Primary CTA | `Bricolage Grotesque` | 800 | `16px` | `17px–18px` |  | 
| Card Rank (Hand / Trick) | `Bricolage Grotesque` | 800 | `18px` / `15px` | `20px` | `letter-spacing: -0.04em` | 
| Body / Table / Inputs | `Plus Jakarta Sans` | 500–600 | `13px–14px` | `15px–16px` | Always use `font-variant-numeric: tabular-nums` on numbers | 
| Compact Badges / Subtitles | `Plus Jakarta Sans` | 600–700 | `11px–12px` | `12px–13px` |  | 

## 3. Smartphone Architecture (`360–430 px`, Portrait)

### A. Start & Lobby Screens

* **Start:** Centered wordmark (`STICH` in `--fever-hot`, `FIEBER` in `--ink`), nickname input (`min-height: 48px`), primary `Raum erstellen` button, room code input + secondary `Beitreten` button, and a quiet `Als Tisch öffnen (Tablet)` link at the bottom.

* **Lobby:** Large room code (`32px`), `Link teilen` secondary button, sortable player list card (`44 × 44 px` `↑`, `↓`, `×` buttons), `Computer hinzufügen`, and pinned primary `Spiel starten` button.

### B. Mobile Game Screen — Fixed 3-Zone Stage

The game screen uses `display: flex; flex-direction: column; height: 100dvh; overflow: hidden;` so the 5-card hand **never scrolls off-screen** and phase transitions never cause vertical layout jumps.

```
┌──────────────────────────────────────┐
│ ZONE 1: HEADER (~78px, fixed)        │
│ Anna                     [● 14] [⚙]  │
│ Runde 2, du gibst                 ❄  │
├═══════════════(●)════════════════════┤  <- 6px Fieberglas Thermal Tube
│ ZONE 2: CENTER STAGE (flex: 1)       │
│  ┌────────────────────────────────┐  │
│  │ [♥ Herz ×2] [A♠ 9♠] [Mitsp.(3)]│  │  <- Felt Table (radial spotlight)
│  │                                │  │     Toast floats inside top of
│  │      [ 9♣ ]       [ D♣ ]       │  │     center stage (never over header)
│  │       Bernd       Dieter       │  │
│  └────────────────────────────────┘  │
│  ┌────────────────────────────────┐  │  <- Collapsible Opponents Strip
│  │ Bernd   Erster, 1 Stich   • [19]│  │     (toggled via Mitspieler pill)
│  │ Clara   setzt aus          [11]│  │
│  │ Dieter  0 Stiche            [4]│  │
│  └────────────────────────────────┘  │
├──────────────────────────────────────┤
│ ZONE 3: BOTTOM DOCK (fixed height)   │
│ ● Du bist dran!              [⏱ 56 s]│  <- Status Bar
│ [       Kreuz König spielen        ] │  <- Context Action Bar (48px min)
│ ┌────┐ ┌────┐ ┌────┐ ┌────┐ ┌────┐   │
│ │K♣  │ │10♣ │ │A♥  │ │D♦  │ │8♠  │   │  <- 5-Card Hand (always visible)
│ │  K │ │ ♣  │ │ ♥  │ │  D │ │ ♠  │   │
│ └────┘ └────┘ └────┘ └────┘ └────┘   │
└──────────────────────────────────────┘

```

### C. Mobile Action Bar States (Inside Zone 3)

* **Trumpf ansagen:** 2×2 grid of suit buttons (`♥ Herz ×2`, `♣ Kreuz Pflicht`, `♠ Pik`, `♦ Karo`). Last 2 cards in hand render face-down (`.is-facedown`).

* **Tauschen:** Single primary button (`Alle behalten` / `X Karten tauschen`). Up to 3 cards in hand can be multi-selected (lifted `-14px`).

* **Mitspielen / Aussetzen:** 50/50 split row: Secondary `Aussetzen` + Primary `Mitspielen`.

* **Stich spielen:** If a card is selected → Primary `[Farbe] [Wert] spielen`. If none selected → subtle prompt pill `Tippe eine spielbare Karte an`.

* **Computer spielt für dich:** Replaces Action Bar with a calm notice (`Der Computer spielt für dich`) + Primary `Wieder einsteigen` + quiet `Raum verlassen` link.

### D. Mobile Wertung, Spielende & Einstellungsblatt

* **Wertung:** Replaces Zone 2 + Zone 3 with a single `.wertung-card` table (`Spieler | Stiche | Punkte | Stand` with a `44px` thermal bar + bold score) and a pinned primary `Weiter (XX s)` button.

* **Spielende:** Centered snowflake (`❄`, `--fever-ice`), `Fieberfrei!`, winner subtitle, ranked list, primary `Neues Spiel`, and quiet `Raum verlassen`.

* **Einstellungsblatt:** Slide-up bottom sheet (`border-radius: 24px 24px 0 0`) over `--scrim` with segmented controls (`Ton`, `Animationen`, `Aussehen`) and danger actions (`Spiel verlassen`, `Spiel beenden`, `Raum schließen`).

## 4. Tablet Architecture (`1024 × 768 px`+, Landscape)

### A. Fixed Top Bar (`56 px`, hidden in Lobby)

* **Grid:** `grid-template-columns: 1fr auto 1fr; align-items: center; padding: 0 18px;`

* **Left:** Round label (`Runde 4`) + Trump pill (`.trump-pill`; add `×2` badge for *Herz*).

* **Center:** Active status dot (`--turn-glow`) + status text (`Dieter überlegt …`) + tabular countdown (`42 s`) + *Letzter Stich* mini-strip (`28 × 22 px` white chips).

* **Right:** Compact QR pill (`32 × 32 px` inline SVG QR + room code `K7QX`) + `44 × 44 px` Settings icon button.

### B. Spieltisch Stage & Zero-Overlap Coordinates

The table stage centers inside the remaining viewport (`width: min(1040px, 100%); height: min(620px, 100%);`).

* **Oval Felt (`.felt-oval`):** `width: 56%; height: 60%; min-width: 380px; min-height: 240px; border-radius: 50%;` with radial spotlight `radial-gradient(ellipse at 50% 48%, var(--felt-light) 0%, var(--felt) 78%)` and `10px` soft outer rim (`--felt-border`).

* **Seat & Card Positioning:** Position all seats (`172 × 64 px`) **outside** the felt rim and played cards (`68 × 100 px`) **inside** using `position: absolute; transform: translate(-50%, -50%);`:

```
export const TABLET_LAYOUTS = {
  3: [
    { seat: { x: 20, y: 17 }, card: { x: 34, y: 36, rot: -8 }, from: { x: 10, y: 10 } },
    { seat: { x: 80, y: 17 }, card: { x: 66, y: 36, rot: 8 },  from: { x: 90, y: 10 } },
    { seat: { x: 50, y: 89 }, card: { x: 50, y: 66, rot: -2 }, from: { x: 50, y: 98 } }
  ],
  4: [
    { seat: { x: 50, y: 10 }, card: { x: 50, y: 30, rot: -3 }, from: { x: 50, y: -5 } },
    { seat: { x: 89, y: 50 }, card: { x: 70, y: 50, rot: 7 },  from: { x: 105, y: 50 } },
    { seat: { x: 50, y: 90 }, card: { x: 50, y: 70, rot: 2 },  from: { x: 50, y: 105 } },
    { seat: { x: 11, y: 50 }, card: { x: 30, y: 50, rot: -7 }, from: { x: -5, y: 50 } }
  ],
  5: [
    { seat: { x: 25, y: 11 }, card: { x: 38, y: 30, rot: -6 }, from: { x: 20, y: -2 } },
    { seat: { x: 75, y: 11 }, card: { x: 62, y: 30, rot: 6 },  from: { x: 80, y: -2 } },
    { seat: { x: 90, y: 56 }, card: { x: 71, y: 55, rot: 9 },  from: { x: 105, y: 58 } },
    { seat: { x: 50, y: 90 }, card: { x: 50, y: 72, rot: -2 }, from: { x: 50, y: 105 } },
    { seat: { x: 10, y: 56 }, card: { x: 29, y: 55, rot: -9 }, from: { x: -5, y: 58 } }
  ]
};

```

### C. Tablet Lobby, Wertung & Spielende

* **Lobby (50/50 Split):** Left side shows Wordmark, `200 × 200 px` SVG QR card, helper text, and `44px` room code. Right side shows a glass card with player count, sortable player list (`44 × 44 px` controls), `Computer hinzufügen`, and `Spiel starten`.

* **Wertung & Spielende:** Keep the `Spieltisch` visible underneath with `.is-dimmed` (`filter: blur(4px) brightness(0.62); pointer-events: none;`). Center an elevated glass card (`max-width: 640px`, `padding: 28px 32px`, `border-radius: 24px`) over the felt.

* **Einstellungen:** Centered glass modal (`max-width: 420px`) over `--scrim`.

## 5. Shared Component Library

### 1. Skat Playing Card (`.card`)

* **Face:** Always `#FFFFFF` in all themes. Top-left corner index (rank + small suit symbol) + centered large pip (`B`, `D`, `K` for court cards; suit symbol for `7–10`, `A`).

* **Sizes:**

  * Mobile Hand: `63 × 98 px` (`border-radius: 10px`), fits 5 cards cleanly in `360px` with `5px` gap.

  * Mobile Trick: `48 × 72 px` (`border-radius: 8px`).

  * Tablet Trick: `68 × 100 px` (`border-radius: 10px`).

  * Mini Chip (*Letzter Stich*): `28 × 22 px` (`border-radius: 5px`).

* **States:**

  * `.is-selected`: `transform: translateY(-14px); box-shadow: 0 0 0 3px var(--turn-glow), 0 12px 22px rgba(var(--shadow-tint), 0.24);`

  * `.is-dimmed` (unplayable): `opacity: 0.48; filter: grayscale(0.25); cursor: not-allowed;`

  * `.is-facedown`: `--accent` background with subtle radial highlight and centered `❄`.

### 2. Fever Indicators

* **Mobile Header Tube:** `6px` height flush to bottom of header; horizontal gradient from `--fever-hot` (`20 pts`, left) to `--fever-ice` (`0 pts`, right + `❄`). `14px` marker dot positioned at `left = 4 + ((20 - clamp(score, 0, 20)) / 20) * 92%`.

* **Score Badge / Chip (Mobile Opponents & Tablet Seats):** Pill shape (`min-width: 32px`), bold tabular number, background mapped to fever tier, appends `❄` at `0`.

* **Tablet Seat Thermal Bar:** `4px` height flush to bottom of `.seat-pill`, width `clamp(8%, score / 25 * 100%, 100%)`, colored by fever tier.

### 3. Buttons & Controls (`>= 44 px` Touch Targets)

* **Primary (`.btn-primary`):** `min-height: 48px`, `background: var(--accent)`, `color: var(--accent-ink)`, `border-radius: 14px`.

* **Secondary (`.btn-secondary`):** `min-height: 46–48px`, `background: var(--surface-solid)` (or `--surface-subtle` on tablet), `color: var(--ink)`.

* **Icon / Quiet (`.icon-btn`):** `44 × 44 px` circle, `background: var(--surface-subtle)`.

* **Danger (`.btn-danger`):** `min-height: 46px`, `background: var(--danger)`, `color: var(--danger-ink)`.

### 4. Notifications & Toasts

* **Mobile Toast (`.toast-slot`):** Floats inside the top of `.center-stage` (`top: 14px`) so it **never overlaps the header**. High-contrast pill (`background: var(--ink); color: var(--surface-solid)`), auto-dismisses after `2.6s`.

* **Tablet Trick Winner (`.trick-winner-pill`):** Centered over the felt (`22px` bold, `3px` `--turn-glow` ring) for `~1.2s` before cards sweep.

## 6. Motion & Reduced Motion

Animate only **3 meaningful moments**:

1. **Card Flight (`380ms` mobile / `420ms` tablet, `cubic-bezier(0.22, 1, 0.36, 1)`):** Played card flies from hand or seat into its tilted resting slot on the felt.

2. **Trick Completion (Tablet):** Winner pill fades/scales in (`280ms`), then all played cards sweep simultaneously toward the winning seat (`420ms`, scaling to `0.55` and fading out).

3. **Turn & Fever Feedback:** Subtle expanding amber pulse (`1.8s` loop) on the mobile status dot; smooth `260ms` glide of the Fieberglas marker when scores update.

### Reduced Motion Override

Respect both OS preferences (`@media (prefers-reduced-motion: reduce)`) and the in-app toggle (`.reduced-motion` on `<body>`):

```
.reduced-motion *,
.reduced-motion *::before,
.reduced-motion *::after {
  animation-duration: 0.01ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.01ms !important;
}

```

## 7. Accessibility & Preact Implementation Checklist

* **WCAG AA Contrast:** All text tokens meet `>= 4.5:1`. On `--fever-mild` (`#D4A017`), always use dark ink (`#122633`).

* **Keyboard Focus:** Apply `outline: 3px solid var(--focus-ring); outline-offset: 2px;` on `:focus-visible`.

* **Touch Targets:** Every clickable element (cards, header pills, lobby `↑`/`↓`/`×`, segmented controls, settings buttons) must be `>= 44 px`.

* **Screen Readers:** Every card button requires a full German `aria-label` (e.g., `aria-label="Kreuz König"`) and `aria-pressed` when selected. Toasts and trick-winner banners must use `role="status" aria-live="polite"`.
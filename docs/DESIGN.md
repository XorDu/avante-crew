# AVANTE Crew — Studio Design System & Architectural Specification (`DESIGN.md`)

> **Status:** Authoritative Visual & Interaction Spec (Pre-Implementation)  
> **Target Product:** AVANTE Crew (`avante-crew`) — Maritime Crew Recruitment, INEA & IMO/STCW-78/10 Compliance, and Fleet Relief Operations  
> **Benchmark Aesthetic:** Maersk Design System (MDS) × Swiss Architectural Grid × Awwwards Maritime Editorial × Linear/Stripe Data Precision

---

## 1. Executive Mandate: Eliminating "AI Slop"

Version 1 was rejected for looking synthetic and template-generated (*"se ve super IA todo, botones todo se ve demasiado IA, 0 realista"*). Every decision in this specification exists to eliminate those exact visual failure modes and replace them with authentic maritime corporate engineering grounded in AVANTE Bureau Shipping's real brand identity and field photography.

### Explicit Anti-Patterns (Strictly Banned)
1. **Card-on-Card-on-Card Nesting:** No dark-navy rounded boxes stacked inside dark-navy rounded boxes, no `box-shadow` elevation on static data containers, no decorative `.chart-panel::before/::after` corner crosshairs, and no `40px` sci-fi grid wallpaper on `.app-shell`.
2. **Dark Radial Gradients & Glowing HUD Chrome:** No `radial-gradient(...)` backdrops, no `backdrop-filter` neon glass cards, no `drop-shadow` red/cyan glows, and no pulsing sonar rings.
3. **Cartoon SVG Ship's Wheel & Canvas Wireframes:** Remove `#ship-helm-svg` (cartoon brass/red SVG wheel) and `#ocean-canvas` (synthetic sine-wave/sonar lines) completely.
4. **Fantasy / Gamer Typography:** Banned: `Cinzel`, `Plus Jakarta Sans`, `JetBrains Mono`, glowing `text-shadow`, and wide-tracked (`0.12em–0.2em`) all-caps headings.
5. **Rainbow Plastic Buttons & Neon `999px` Pills:** Banned: competing crimson/cerulean/emerald/teal solid plastic buttons on the same screen, radioactive green `#128C7E` solid WhatsApp blocks, and translucent glowing `999px` status pills.

---

## 2. Official Brand & Documentary Media Assets

All assets reside under `/data/data/com.termux/files/home/work/avante-crew/public/assets/` and are served at `/assets/...`:

| Asset Path | Dimensions / ViewBox | Authentic Visual Details | Authorized Usage |
| :--- | :--- | :--- | :--- |
| `/assets/brand/avante-logo.svg` | `viewBox="0 0 533.5 155"` | Crimson bow arrow (`#DA0202`), twin steel wake arrows (`#7E8080`), `AVANTE` cerulean (`#007CA3`), `BUREAU SHIPPING` (`#7E8080`). | **Default Light Theme** sidebar (`#rail-logo-img`), mobile topbar (`#mobile-logo-img`), PDF headers. |
| `/assets/brand/avante-logo-dark.svg` | `viewBox="0 0 533.5 155"` | Crimson bow arrow (`#DA0202`), cool slate wake arrows (`#CBD5E1`), crisp `#FFFFFF` `AVANTE` wordmark. | **Photorealistic Intro Overlay** (`#intro-stage`) and optional **Dark Mode** (`[data-theme="dark"]`). |
| `/assets/brand/avante-ship-mark.svg` | Compact mark | AVANTE bow symbol mark. | Favicon, PWA icon, compact badges where wordmark does not fit. |
| `/assets/media/ocean-bow-split.jpg` | `1344 × 756` (16:9) | Top-down nadir drone photograph: steel bulk carrier bow with crimson boot-top slicing straight up the vertical centerline (`x = 50%`), symmetrically parting white foam wakes left & right. | **Fullscreen Split-Curtain Intro (`#intro-stage`)** ONLY. |
| `/assets/media/avante-real-1.jpg` | `1024 × 576` (16:9) | Real AVANTE operational photo: crew member in bright orange life vest & blue coverall with VHF radio on deck against a rust-red bulk carrier hull. | **Crew Portal (`crewPortalView.js`)** editorial masthead strip. |
| `/assets/media/avante-real-2.jpg` | `1024 × 576` (16:9) | Real AVANTE operational photo: AVANTE engineer wearing white hard hat with official AVANTE logo facing a red-hull bulk carrier moored on the Orinoco River. | **Command Bridge / Dashboard (`dashboardView.js`)** editorial split masthead. |

### Photography Framing Rules
- **Never** stretch, distort, or slap noisy floating cards over photography.
- Always render photos inside clean `4px–6px` (`--radius-sm`) architectural frames with `object-fit: cover` and a `1px solid var(--border-hairline)` frame when bordered.
- Any text placed over `/assets/media/ocean-bow-split.jpg` or `/assets/media/avante-real-1.jpg` **must** sit over a controlled, directional gradient scrim ensuring `>= 4.5:1` WCAG AA contrast (`>= 7:1` for body copy).

---

## 3. Color System & Dual-Theme Tokens (`tokens.css`)

**Default Theme = Light (`light` / `daylight`).**  
Dark Mode (`dark` / `night`) is an optional secondary preference toggled quietly from the topbar.

> **Theme Value Compatibility:** `state.js` should default `theme` to `'light'` (if `localStorage.getItem('avante_theme')` is unset). CSS rules must target `[data-theme="light"]` (and `:root` fallback) for Light Mode, and `[data-theme="dark"]` (also matching `[data-theme="night"]` for smooth migration of any saved `localStorage` values) for Dark Mode. In `app.js`, `applyTheme()` selects `avante-logo.svg` whenever theme is `'light'` or `'daylight'`, and `avante-logo-dark.svg` when `'dark'` or `'night'`.

### 3.1 Light Theme (Default — Swiss / Maersk Architectural Surfaces)
| Token | Hex / Value | Role |
| :--- | :--- | :--- |
| `--bg-canvas` (`--bg-abyss`) | `#FFFFFF` | Primary workspace canvas |
| `--bg-surface` (`--bg-panel`) | `#FFFFFF` | Primary container / table / modal surface |
| `--bg-subtle` (`--bg-slate`) | `#F7F8FA` | Secondary band, sidebar rail, table headers, subtle strip |
| `--bg-hover` (`--bg-elevated`) | `#F2F4F7` | Hover row, active nav item fill, subtle tag background |
| `--bg-input` | `#FFFFFF` | Form inputs & selects (with `#D0D5DD` border) |
| `--text-primary` | `#0A182B` | Avante Naval Ink — primary headings, table values, primary CTA fill |
| `--text-secondary` | `#475467` | Slate body copy, secondary labels, table metadata |
| `--text-muted` | `#667085` | Technical captions, timestamps, axis labels |
| `--border-hairline` | `#E4E7EC` | Standard `1px` architectural section & row divider |
| `--border-subtle` | `#EAECF0` | Sidebar right edge, dock top edge, soft cell dividers |
| `--border-control` (`--border-strong`) | `#D0D5DD` | Secondary buttons, form inputs, focus base |
| `--glass-bg` | `rgba(255, 255, 255, 0.96)` | Sticky topbar & mobile dock background |

### 3.2 Brand & Semantic Accents (Shared Discipline)
| Token | Light Mode | Dark Mode | Strict Usage Rule |
| :--- | :--- | :--- | :--- |
| `--brand-ink` | `#0A182B` | `#F8FAFC` | Primary CTA background (Light), primary ink |
| `--cerulean` | `#007CA3` | `#0A93BE` | Strategic brand action ("Lanzar Red"), links, active focus ring |
| `--cerulean-hover` | `#006687` | `#22A8D2` | Hover state for `#007CA3` actions |
| `--cerulean-soft` | `rgba(0, 124, 163, 0.08)` | `rgba(10, 147, 190, 0.14)` | Subtle selection tint / info tag background |
| `--crimson` | `#DA0202` | `#EF4444` | **ONLY** 2px active nav indicator bar, urgent alerts, destructive confirm |
| `--crimson-soft` | `#FEF3F2` | `rgba(239, 68, 68, 0.14)` | Danger tag background (Light with `#FECDCA` hairline border) |
| `--status-valid` (`--emerald`) | `#067647` | `#34D399` | Compliant / Valid / Ready dot & text |
| `--status-valid-bg` | `#ECFDF3` | `rgba(52, 211, 153, 0.12)` | Flat tag background (`1px solid #ABEFC6` border in Light) |
| `--status-warn` (`--amber`) | `#B54708` | `#FBBF24` | Expiring `< 60d` / Warning dot & text |
| `--status-warn-bg` | `#FFFAEB` | `rgba(251, 191, 36, 0.12)` | Flat tag background (`1px solid #FEDF89` border in Light) |
| `--status-danger` | `#B42318` | `#F87171` | Expired / Missing mandatory cert dot & text |
| `--steel` | `#7E8080` | `#94A3B8` | Neutral brand secondary |

### 3.3 Optional Dark Mode (`[data-theme="dark"]` / `[data-theme="night"]`)
Linear / Vercel-grade slate charcoal — **never** glowing cyan HUD boxes:
- `--bg-canvas` (`--bg-abyss`): `#0B1220`
- `--bg-surface` (`--bg-panel`): `#111B2E`
- `--bg-subtle` (`--bg-slate`): `#0E1729`
- `--bg-hover` (`--bg-elevated`): `#17243D`
- `--bg-input`: `#0D1627`
- `--text-primary`: `#F1F5F9`
- `--text-secondary`: `#94A3B8`
- `--text-muted`: `#64748B`
- `--border-hairline`: `rgba(255, 255, 255, 0.08)`
- `--border-subtle`: `rgba(255, 255, 255, 0.06)`
- `--border-control`: `rgba(255, 255, 255, 0.14)`
- `--glass-bg`: `rgba(11, 18, 32, 0.94)`

### 3.4 Geometry & Elevation
- `--radius-xs`: `4px` (tags, table badges, inputs, small controls)
- `--radius-sm`: `5px` (buttons, nav links, image frames)
- `--radius-md`: `6px` (section frames, dropdowns, kanban columns)
- `--radius-lg`: `8px` (modals only)
- **Shadows:** `--shadow-panel: none;` (architecture relies on `1px solid var(--border-hairline)` and whitespace). Only floating overlays use restrained elevation:
  - `--shadow-modal: 0 20px 48px rgba(10, 24, 43, 0.16);` (dark: `0 24px 56px rgba(0, 0, 0, 0.55)`)
  - `--shadow-toast: 0 8px 24px rgba(10, 24, 43, 0.10);`

---

## 4. Typography System (`base.css` & `html/index.html`)

Replace the Google Fonts `<link>` in `public/html/index.html` with:
```html
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Instrument+Serif:ital@0;1&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
```

### Font Stacks & Scale
- `--font-editorial`: `'Instrument Serif', Georgia, serif;` — **ONLY** for the Intro hero headline (`h1.intro-title`) and top-level view masthead H1/H2 (`h2.view-title`) when editorial emphasis is desired, OR tight-tracked `Inter` (`font-weight: 600; letter-spacing: -0.025em`). Never use `Instrument Serif` in small UI labels, buttons, or tables.
- `--font-sans`: `'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;` — All UI chrome, navigation, buttons, forms, table cells, descriptions.
- `--font-mono`: `'IBM Plex Mono', ui-monospace, SFMono-Regular, monospace;` — `.mono` class with `font-variant-numeric: tabular-nums;` for IMO numbers, coordinates (`08°21'N 62°43'W`), expiry dates, `% Match` scores, and KPI counters.

### Typographic Hierarchy
| Element | Font | Size | Weight | Tracking / Line-height |
| :--- | :--- | :--- | :--- | :--- |
| Intro Hero Headline (`.intro-title`) | `Instrument Serif` | `clamp(2.25rem, 4.8vw, 3.75rem)` | `400` | `-0.02em` / `1.04` |
| View Masthead Title (`.view-title`) | `Inter` (or `Instrument Serif` on Dashboard/Portal mastheads) | `clamp(1.375rem, 2vw, 1.625rem)` | `600` (`400` if Serif) | `-0.025em` / `1.2` |
| View Kicker (`.view-kicker`) | `IBM Plex Mono` | `11px` | `500` | `0.06em` / `1.4`, muted `#667085` |
| Section Header (`.panel-title`) | `Inter` | `14px` | `600` | `-0.01em` / `1.3` |
| KPI Value (`.kpi-value`) | `IBM Plex Mono` | `clamp(1.5rem, 2.2vw, 1.875rem)` | `600` | `-0.02em` / `1.1`, `tabular-nums` |
| Table Header (`th`) | `Inter` | `11.5px` | `500` | `0.04em` uppercase, `#475467` |
| Body / Table Cell | `Inter` | `13.5px–14px` | `400–500` | `0` / `1.5` |
| Micro Status Text | `Inter` / `IBM Plex Mono` | `11.5px–12px` | `500` | `0.01em` |

---

## 5. Photorealistic Parting-Sea Intro (`#intro-stage`)

Replaces the dark radial gradient, canvas waves, and SVG helm with a single photorealistic nadir composition driven by `/assets/media/ocean-bow-split.jpg`.

### 5.1 Split-Curtain Architecture (Pixel-Accurate Centerline Alignment)
Inside `#intro-stage` (`position: fixed; inset: 0; z-index: 1000; overflow: hidden; background: #071322;`):
1. **Two Exact Half-Screen Ocean Curtains** (replacing `.wave-curtain-left` / `.wave-curtain-right` SVGs, preserving the exact class names `.wave-curtain.wave-curtain-left` and `.wave-curtain.wave-curtain-right` for JS/CSS continuity):
   - `.wave-curtain-left`: `position: absolute; top: 0; bottom: 0; left: 0; width: 50%; overflow: hidden; z-index: 2;`
   - `.wave-curtain-right`: `position: absolute; top: 0; bottom: 0; right: 0; width: 50%; overflow: hidden; z-index: 2;`
   - Inside each curtain, place `<img src="/assets/media/ocean-bow-split.jpg" alt="" class="ocean-split-img" />` sized to the full viewport width (`width: 100vw; max-width: none; height: 100vh; object-fit: cover; object-position: center center; pointer-events: none;`):
     - Left curtain image: `position: absolute; top: 0; left: 0;` (shows `0%..50%` of the centered image).
     - Right curtain image: `position: absolute; top: 0; left: -50vw;` (shows `50%..100%` of the exact same scaled image — guaranteeing **zero seam** along the crimson bow centerline at `x = 50%` across every desktop, tablet, and 360px mobile viewport!).
2. **Directional Editorial Scrim (`.intro-scrim`):**
   - `position: absolute; inset: 0; z-index: 3; pointer-events: none;`
   - `background: linear-gradient(180deg, rgba(10, 24, 43, 0.42) 0%, rgba(10, 24, 43, 0.06) 35%, rgba(10, 24, 43, 0.18) 60%, rgba(7, 17, 30, 0.82) 100%);`
   - Keeps the white foam wakes and steel bulk carrier bow crisp and unobstructed in the center while anchoring top navigation and lower-left typography.

### 5.2 Asymmetric Awwwards-Editorial Overlay Layout
- **Top Bar (`.intro-hud-top`, `z-index: 5`, `padding: 24px 32px` desktop / `16px 18px` mobile):**
  - **Top-Left:** `<img src="/assets/brand/avante-logo-dark.svg" alt="AVANTE Bureau Shipping" class="intro-brand-logo" />` (`height: 36px` desktop, `28px` mobile; no pill box behind it).
  - **Top-Right (`.intro-top-actions`):**
    - `#intro-lang-btn`: Quiet borderless/hairline text switcher (`ES / EN`, `12px` `IBM Plex Mono`, `rgba(255,255,255,0.85)`, hover `#FFFFFF`).
    - `#intro-skip-btn`: Subtle quiet text link (`Saltar →` / `Skip →`, `13px` `Inter` `500`, `rgba(255,255,255,0.78)` -> `#FFFFFF`).
- **Centerline Bow Handle (`#helm-interactive-zone`, `z-index: 5`):**
  - Positioned along the exact vertical centerline (`left: 50%; top: 50%; transform: translate(-50%, -50%);`) directly aligned with the ship's bow.
  - Visuals: A razor-thin `1px` vertical hairline (`height: 96px`, `rgba(255,255,255,0.45)`), a minimal `32px × 32px` circular split-arrow/course trigger (`1px solid rgba(255,255,255,0.65)`, `background: rgba(10,24,43,0.35)`), and a quiet micro-caption below (`#helm-drag-cue`: *"Desliza o pulsa para abrir rumbo"* / *"Drag or click to set course"*).
  - Interaction: Clicking or horizontally dragging `>= 36px` left/right (or pressing `Enter`/`Space`/`ArrowLeft`/`ArrowRight`) along the bow handle triggers `triggerPartOcean()`, updating `aria-valuenow` on `#helm-interactive-zone`. (Live drag subtly parts the two ocean curtains `0..24px` in real time before snapping open on release/threshold!)
- **Lower-Left Editorial Block (`.intro-centerpiece`, `z-index: 5`, anchored bottom-left `left: 32px; bottom: 36px; max-width: 560px; text-align: left;` on desktop; `left: 18px; right: 18px; bottom: 24px;` on mobile):**
  - Quiet kicker (`.intro-kicker.mono`): `08°21'N 62°43'W · RÍO ORINOCO · INEA / STCW` (`11px`, `rgba(255,255,255,0.72)`). *(Note: keep `.intro-coord-badge span:last-child` if `app.js` updates port coordinates, or update `app.js` selector cleanly.)*
  - Headline (`h1.intro-title`): `Instrument Serif`, `#FFFFFF`, e.g. *"Tripulación precisa para navegación segura."* / *"Precision crewing for global maritime operations."* (zero `text-shadow` glow).
  - Subtitle (`p#intro-subtitle.intro-subtitle`): 1 short crisp line in `Inter` (`14.5px`, `rgba(241, 245, 249, 0.84)`).
  - Action Row (`.intro-cta-row`, `justify-content: flex-start; gap: 14px; margin-top: 20px;`):
    - **Primary Solid White Button (`#intro-recruiter-btn` or `#intro-sail-btn`):** `background: #FFFFFF; color: #0A182B; padding: 11px 20px; border-radius: 5px; font-weight: 500; font-size: 13.5px;` — **Entrar al Puente · Reclutamiento** (hover `#F2F4F7`).
    - **Minimal Hairline Secondary Link (`#intro-seafarer-btn`):** `background: transparent; color: #FFFFFF; border: 1px solid rgba(255,255,255,0.38); padding: 10px 16px; border-radius: 5px; font-weight: 500; font-size: 13.5px;` — **Portal del Marino** (hover `background: rgba(255,255,255,0.10); border-color: rgba(255,255,255,0.75)`).
  - Remove the redundant 3rd center button and remove `.intro-hud-bottom` clutter.

### 5.3 Parting-Sea Transition (`#intro-stage.is-parting`)
When entry is triggered (button click, centerline drag/click, or skip):
1. `#app-shell` becomes `hidden = false` immediately underneath (crisp `#FFFFFF` workspace ready).
2. `#intro-stage` gets `.is-parting`:
   - `.wave-curtain-left` -> `transform: translateX(-100%); transition: transform 1.0s cubic-bezier(0.22, 1, 0.36, 1);`
   - `.wave-curtain-right` -> `transform: translateX(100%); transition: transform 1.0s cubic-bezier(0.22, 1, 0.36, 1);`
   - `.intro-scrim`, `.intro-hud-top`, `.intro-centerpiece`, `#helm-interactive-zone` -> `opacity: 0; transform: scale(1.02); transition: opacity 0.4s ease, transform 0.65s cubic-bezier(0.22, 1, 0.36, 1);`
3. After `1020ms`, `#intro-stage` gets `.is-hidden` (`display: none` or `visibility: hidden; pointer-events: none;`).
4. Respect `@media (prefers-reduced-motion: reduce)`: immediate cross-fade (`200ms`).

---

## 6. Human Button, Badge & Status Discipline

### 6.1 Button Hierarchy (Max 1 Primary Solid CTA per Section)
| Class | Visual Spec (Light Mode) | Usage |
| :--- | :--- | :--- |
| `.btn-primary` | `background: #0A182B; color: #FFFFFF; border: 1px solid #0A182B; border-radius: 5px; font-weight: 500; min-height: 38px; padding: 8px 15px;` Hover: `#152946`. | Primary section/modal action (`Guardar`, `Agregar Buque`, `Preseleccionar`, `Entrar`). |
| `.btn-brand` (replaces loud `.btn-crimson` on "Lanzar Red") | `background: #007CA3; color: #FFFFFF; border: 1px solid #007CA3; border-radius: 5px; font-weight: 500;` Hover: `#006687`. | Strategic AVANTE action (**Lanzar Red** / **Extract & Standardize**). |
| `.btn-outline` / `.btn-secondary` | `background: #FFFFFF; color: #1D2939; border: 1px solid #D0D5DD; border-radius: 5px; font-weight: 500;` Hover: `background: #F9FAFB; border-color: #98A2B3`. | Secondary view actions (`Ver Matriz INEA`, `Ver Ficha / CV`, `Comparar`). |
| `.btn-ghost` | `background: transparent; color: #475467; border: 1px solid transparent; border-radius: 5px; font-weight: 500;` Hover: `background: #F2F4F7; color: #0A182B`. | Tertiary & table row actions (`Ver Flota →`, `Ficha`, close `×`, edit notes). |
| `.btn-crimson` | `background: #DA0202; color: #FFFFFF; border-radius: 5px; font-weight: 500;` Hover: `#B80202`. | **ONLY** destructive confirmations or critical urgent relief confirmation. (Never as default CTA!) |
| `.btn-emerald` | Mapped to `.btn-primary` (`#0A182B`) or subtle `#067647` **only** inside final embarkation confirmation modal. | Avoid competing green plastic buttons in general views. |
| `.btn-whatsapp` | `background: #FFFFFF; color: #1D2939; border: 1px solid #D0D5DD; border-radius: 5px; font-weight: 500;` Icon tinted `#128C7E`. Hover: `background: #F9FAFB; border-color: #128C7E`. | Direct crew outreach on candidate cards & pipeline cards. |

### 6.2 Status Indicators (Zero Neon `999px` Translucent Pills)
All `.badge` and `.readiness-pill` elements drop `border-radius: 999px` and translucent neon styling. Choose one of two disciplined Swiss patterns:
1. **Inline Micro-Dot + Tabular Text (Preferred in tables, lists, topbar):**
   - `display: inline-flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 500; color: #1D2939; background: transparent; border: none; padding: 0;`
   - Leading `6px × 6px` solid circle (`border-radius: 50%`) with NO `box-shadow` pulse:
     - Valid / Ready: `#067647`
     - Warning / Expiring: `#B54708`
     - Danger / Expired / Urgent: `#B42318`
     - Info / Match: `#007CA3`
     - Muted / Unavailable: `#667085`
2. **Flat `4px` Hairline Tag (When pill containment is needed, e.g. missing cert code or urgency):**
   - `border-radius: 4px; padding: 2px 7px; font-size: 11px; font-weight: 500; border: 1px solid ...;`
   - `.badge-valid`: `bg #ECFDF3; color #067647; border-color #ABEFC6;`
   - `.badge-warning`: `bg #FFFAEB; color #B54708; border-color #FEDF89;`
   - `.badge-danger`: `bg #FEF3F2; color #B42318; border-color #FECDCA;`
   - `.badge-info`: `bg #F0F9FF; color #007CA3; border-color #BAE6FD;`
   - `.badge-muted`: `bg #F9FAFB; color #475467; border-color #E4E7EC;`

---

## 7. Shell Ergonomics: Desktop (`>= 960px`) & Mobile (`< 960px`)

### 7.1 Desktop Command Shell (`>= 960px`)
- **Left Sidebar (`#nav-rail`, width `232px`, `background: #FFFFFF`, `border-right: 1px solid #EAECF0`):**
  - `.rail-brand`: `padding: 20px 18px 16px; border-bottom: 1px solid #EAECF0;`. Displays `/assets/brand/avante-logo.svg` (`width: 158px; height: auto;`). Product tag `.rail-product-tag` in quiet `10px` `IBM Plex Mono` (`#667085`).
  - `#rail-nav`: `padding: 14px 10px; gap: 2px;`.
  - `.rail-link`: `padding: 9px 12px; border-radius: 5px; font-size: 13.5px; font-weight: 500; color: #475467; border: none; position: relative;`. Icons `17px × 17px` stroke `1.75` in `#667085`.
  - `.rail-link:hover`: `background: #F9FAFB; color: #0A182B;`.
  - `.rail-link.is-active`: `background: #F2F4F7; color: #0A182B; font-weight: 600;` with a razor-sharp `2px` Avante Crimson bar (`box-shadow: inset 2px 0 0 #DA0202;` — NO cerulean gradient fill, NO border box!). Active icon `#0A182B` (or subtle `#DA0202` only on bar).
  - `.rail-footer`: `padding: 12px 14px; border-top: 1px solid #EAECF0;`. Quiet `#rail-user-card` (`background: #F7F8FA; border: 1px solid #EAECF0; border-radius: 5px;`), compact `.rail-avatar` (`#0A182B` fill, `#FFFFFF` initials), `#rail-footer-meta` (`10.5px` `#667085`).
- **Topbar (`.bridge-topbar`, `height: 56px`, `background: #FFFFFF`, `border-bottom: 1px solid #EAECF0`, `padding: 0 24px`):**
  - Left: Active port selector (`#port-select`, compact `12px` `IBM Plex Mono`, `border: 1px solid #D0D5DD; border-radius: 5px; height: 34px;`) + quiet `#topbar-readiness-pill` rendered as inline micro-dot (`#067647`) + tabular `#topbar-readiness-text` (`READY 78%`).
  - Right (`.topbar-actions`, `gap: 6px`):
    - `#role-switch-btn`: `height: 32px; padding: 0 10px; border: 1px solid #D0D5DD; border-radius: 5px; background: #FFFFFF; font-size: 12px; font-weight: 500; color: #1D2939;` (no glowing cerulean fill!).
    - `#lang-toggle-btn`: Quiet `32px` text/outline button (`ES` / `EN`, `IBM Plex Mono`).
    - `#theme-toggle-btn`: Quiet `32px × 32px` icon button (`Claro / Oscuro` tooltip).
    - `#replay-intro-btn`: Quiet borderless link (`Intro` + subtle compass/bow icon, `#475467` -> `#0A182B`).
    - `#auth-btn`: Quiet `32px` outlined account button.

### 7.2 Mobile Layout (`< 960px`, Verified down to `360px` Zero Horizontal Overflow)
- **Sticky Topbar (`.bridge-topbar`):** `height: 54px; padding: 0 12px; background: #FFFFFF; border-bottom: 1px solid #EAECF0;`. Shows `#mobile-logo-img` (`avante-logo.svg`, `height: 24px`) on left; compact `#role-switch-btn`, `#lang-toggle-btn`, `#theme-toggle-btn`, `#auth-btn` (`min-height: 36px–40px`, `>= 44px` tap target area). Hide `#port-select` and `#topbar-readiness-pill` cleanly as already wired.
- **Sticky Bottom Navigation (`#mobile-dock`):** `height: 60px + env(safe-area-inset-bottom); background: #FFFFFF; border-top: 1px solid #EAECF0; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr));`.
  - `.dock-btn`: `min-height: 52px; font-size: 10px; font-weight: 500; color: #667085;`.
  - `.dock-btn.is-active`: `color: #0A182B; font-weight: 600;` with a razor-sharp `2px` Avante Crimson top bar (`.dock-btn.is-active::before { height: 2px; top: 0; left: 18%; right: 18%; background: #DA0202; border-radius: 0; }`).
- **Mobile Ergonomics:**
  - All interactive buttons and tabs enforce `min-height: 44px`.
  - Tables wrap in `.table-wrap` (`overflow-x: auto; -webkit-overflow-scrolling: touch;`) or collapse cleanly into hairline-separated rows (`border-bottom: 1px solid #E4E7EC`, zero nested cards).
  - Modals slide up as crisp white bottom sheets (`border-radius: 12px 12px 0 0; border-top: 1px solid #E4E7EC;`).

---

## 8. Architectural Surface Rules & View-by-View Layout Spec

### Core Structural Replacement for `.chart-panel`
Replace the v1 `.chart-panel` glowing card box (`background`, `box-shadow`, `::before/::after` corner crosshairs) with:
- **Section Container (`.chart-panel` kept as semantic hook):** `background: var(--bg-surface); border: 1px solid var(--border-hairline); border-radius: 6px; box-shadow: none;` — and where two sub-blocks sit in one section, separate them with a **`1px solid var(--border-hairline)` horizontal divider** instead of putting a card inside a card!
- **Editorial View Header (`.view-header`):** `padding-bottom: 18px; margin-bottom: 24px; border-bottom: 1px solid var(--border-hairline);` with crisp whitespace, `.view-kicker`, `.view-title`, `.view-subtitle`, and at most **1 primary** + **1–2 secondary/ghost** actions.

### 8.1 Puente / Command Bridge (`dashboardView.js`)
1. **Editorial Split Masthead:**
   - Two-column header band (`grid-template-columns: 1.35fr 1fr; gap: 24px; align-items: center; padding-bottom: 22px; border-bottom: 1px solid var(--border-hairline);`, collapses to 1 column on `< 960px`):
   - **Left:** Kicker (`AVANTE BUREAU SHIPPING · RÍO ORINOCO`), editorial `Instrument Serif` or tight `Inter` title (*"Puente de Mando · Flota AVANTE"*), concise subtitle, and clean action row (`Lanzar Red` in `.btn-brand`, `Registrar Marino` in `.btn-outline`, `Ver Matriz INEA` in `.btn-ghost`).
   - **Right:** Real documentary photograph `/assets/media/avante-real-2.jpg` (`aspect-ratio: 16/9; max-height: 210px; width: 100%; object-fit: cover; border-radius: 6px; border: 1px solid var(--border-hairline);`) with a quiet `IBM Plex Mono` micro-caption underneath (`RÍO ORINOCO · INSPECCIÓN DE FLOTA`).
2. **Stripe/Maersk-Style Hairline KPI Strip (`.kpi-grid`):**
   - **NO 4 separate bubbly icon cards!** Render `.kpi-grid` as a **single unified horizontal band** (`display: grid; grid-template-columns: repeat(4, 1fr); background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 6px;`) where each `.kpi-card` is separated purely by vertical `1px solid #E4E7EC` dividers (`border-right: 1px solid var(--border-hairline)` on desktop, `2×2` grid on tablet, stacked hairline rows on `< 420px`), with zero icons inside `.kpi-top`, crisp `12px` muted label, `28px` `IBM Plex Mono` `tabular-nums` value, and `11.5px` breakdown footer.
3. **Readiness & Pipeline Bar + Tables (`.two-col-grid`):**
   - Left column: Clean Readiness block (`renderSonarGauge` refactored into a clean flat `5px`-stroke SVG compliance ring without dashed sci-fi perimeter ticks) + horizontal segmented Pipeline distribution bar (`height: 6px; border-radius: 3px;`) + Upcoming Reliefs crisp `.naval-table` (white rows, `#F7F8FA` header, `1px solid #E4E7EC` row rules, Swiss micro-dot days-remaining indicator).
   - Right column: Critical STCW Expiry Radar as a clean **hairline-divided list** (NOT nested grey mini-cards with `border-radius: 8px`!) + Recent Bridge Log as a clean **timeline list** with `1px solid #E4E7EC` dividers and quiet timestamps.

### 8.2 Crew Portal (`crewPortalView.js`)
1. **Editorial Header Strip with Documentary Crew Photography:**
   - Clean banner (`border-radius: 6px; overflow: hidden; position: relative; min-height: 148px; border: 1px solid var(--border-hairline); margin-bottom: 20px;`) backed by `/assets/media/avante-real-1.jpg` (`object-fit: cover; object-position: center 30%;`).
   - Directional scrim (`linear-gradient(90deg, rgba(10, 24, 43, 0.88) 0%, rgba(10, 24, 43, 0.65) 55%, rgba(10, 24, 43, 0.25) 100%)`) ensures effortless legibility for white title/subtitle on the left, while `#crew-profile-switcher` and the compliance status tag sit cleanly on the right.
2. **Architectural Underline Tabs (`#crew-portal-tabs`):**
   - Keep `.pill-tab` class hook, but restyle `#crew-portal-tabs.filter-strip` as a **horizontal underline tab bar** (`border-bottom: 1px solid var(--border-hairline); gap: 20px; padding-bottom: 0;`).
   - `.pill-tab`: `border: none; border-bottom: 2px solid transparent; border-radius: 0; background: transparent; padding: 10px 2px; font-size: 13.5px; font-weight: 500; color: #667085;`
   - `.pill-tab.is-active`: `color: #0A182B; font-weight: 600; border-bottom-color: #DA0202;` (or `#007CA3`).
3. **Upload Dropzone & 8-Step Builder:**
   - `.dropzone`: Clean `#F7F8FA` background, `1px dashed #D0D5DD` border, `6px` radius (no thick glowing dashed lines).
   - `.step-card`: Clean `1px solid #E4E7EC` accordion rows (`border-radius: 6px; background: #FFFFFF;`) with numbered `22px` `#0A182B` step index (`font-family: var(--font-mono)`).

### 8.3 Cast a Net (`castNetView.js`)
- `.split-workbench` (`340px 1fr`): Left vacancy list uses crisp `1px solid #E4E7EC` hairline-separated `.vacancy-item` rows (active vacancy marked with `box-shadow: inset 2px 0 0 #DA0202; background: #F7F8FA;` — no gradient background!).
- Right candidate results (`.candidate-card`): Clean `#FFFFFF` rows/frames with `1px solid #E4E7EC` border, flat `5px` compliance ring (`renderSonarGauge`), tabular `.breakdown-grid` bars (`height: 4px; background: #EAECF0; fill: #007CA3;`), flat `4px` missing-doc tags, and disciplined action row (`.btn-primary` Shortlist, `.btn-outline` Dossier, `.btn-ghost` PDF, outlined `.btn-whatsapp`).
- `.compare-tray`: Sticky bottom bar on `#0A182B` Naval Ink with crisp white text (or `#FFFFFF` with `1px solid #0A182B`), `border-radius: 6px`, `--shadow-modal`.

### 8.4 Pipeline Kanban (`pipelineView.js`), Fleet (`fleetView.js`), INEA Matrix (`matrixView.js`)
- **Pipeline (`.kanban-board`):** Columns (`.kanban-col`) in `#F7F8FA` with `1px solid #E4E7EC`, `6px` radius; cards (`.kanban-card`) in `#FFFFFF` with `1px solid #E4E7EC`, `5px` radius, hairline divider between header, stage select, and footer actions. Mobile stage tabs use the same clean underline/compact control treatment.
- **Fleet (`.cards-grid`):** Clean `#FFFFFF` vessel frames (`1px solid #E4E7EC; border-radius: 6px;`), tabular IMO/flag metadata, flat `4px`-high relief countdown bar (`.countdown-bar` in `#EAECF0`, `.countdown-fill` in `#067647` / `#B54708` / `#B42318`), hairline-separated onboard crew list.
- **Matrix (`matrixView.js`):** Clean filter strip + high-legibility `.naval-table` (`#F7F8FA` sticky/flat header, `1px solid #E4E7EC` row rules, zero alternating neon highlights) + quiet right-hand INEA reference note (`background: #F7F8FA; border-left: 2px solid #007CA3;`).

### 8.5 Modals (`modal.js`, `authView.js`) & Toasts (`toast.js`)
- **Modal Overlay:** `background: rgba(10, 24, 43, 0.45); backdrop-filter: blur(2px);`
- **Modal Dialog (`.modal-dialog`):** `#FFFFFF`, `1px solid #E4E7EC`, `border-radius: 8px`, `--shadow-modal`, clean `1px` header divider.
- **Toasts (`.toast-item`):** `#FFFFFF`, `1px solid #E4E7EC`, `border-radius: 6px`, `--shadow-toast`, crisp `3px` left accent (`#067647` success, `#DA0202` error, `#007CA3` info).

---

## 9. DOM ID & JS Hook Preservation Matrix (Zero Regression Contract)

Implementers **must preserve** every ID, class selector, and JS module API below when updating `public/html/index.html`, `public/css/*`, `public/js/nautical-scene.js`, `public/js/app.js`, and views:

| Hook / Symbol | Location | Required Contract |
| :--- | :--- | :--- |
| `#intro-stage`, `.wave-curtain-left`, `.wave-curtain-right`, `.is-parting`, `.is-hidden` | `index.html`, `nautical-scene.js`, `nautical-fx.css` | Fullscreen split-curtain container & CSS parting states. |
| `#intro-lang-btn`, `#intro-skip-btn`, `#intro-subtitle`, `#helm-drag-cue`, `#helm-interactive-zone` | `index.html`, `nautical-scene.js`, `app.js` | Language sync, skip action, centerline drag/click/keyboard trigger (`aria-valuenow`). |
| `#intro-recruiter-btn`, `#intro-seafarer-btn`, `#intro-sail-btn` | `index.html`, `nautical-scene.js` | Note: if `#intro-sail-btn` is consolidated into `#intro-recruiter-btn` or hidden, guard `if (sailBtn)` safely in `nautical-scene.js` (`initIntroScene` already guards nulls). |
| `initIntroScene({ onEnter })`, `hasSeenIntro()`, `.show()`, `.skipImmediately()`, `.syncIntroTexts()` | `nautical-scene.js`, `app.js` | Exported function signatures & controller methods unchanged. |
| `#app-shell`, `#nav-rail`, `#rail-logo-img`, `#rail-nav`, `#rail-user-card`, `#rail-footer-meta` | `index.html`, `app.js`, `layout.css` | Desktop rail chrome, dynamic logo swap (`avante-logo.svg` vs `avante-logo-dark.svg`), `[data-nav]` buttons. |
| `#mobile-dock`, `#mobile-logo-img`, `.dock-btn` | `index.html`, `app.js`, `mobile.css` | Mobile 6-item bottom dock & sticky topbar logo. |
| `#port-select`, `#topbar-readiness-pill`, `#topbar-readiness-text`, `#role-switch-btn`, `#role-switch-label`, `#lang-toggle-btn`, `#theme-toggle-btn`, `#replay-intro-btn`, `#auth-btn` | `index.html`, `app.js`, `dashboardView.js` | Topbar interactive controls & readiness telemetry update. |
| `#view-root`, `#modal-root`, `#modal-close-btn`, `#toast-root` | `index.html`, `app.js`, `modal.js`, `toast.js` | View mount, modal portal, toast portal. |
| `.chart-panel`, `.panel-pad`, `.panel-head`, `.panel-title`, `.kpi-grid`, `.kpi-card`, `.naval-table`, `.badge-*`, `.btn-*`, `.pill-tab`, `.dropzone`, `.step-card`, `.kanban-*`, `.sonar-gauge` | `public/css/*`, `public/js/modules/*`, `public/js/components/*` | Keep class names intact while refactoring their visual CSS rules to flat Swiss/Maersk styling. |

---

## 10. Implementation Sequence Checklist
1. **Fonts & Shell HTML (`public/html/index.html`):** Switch `<html data-theme="light">`, `<meta name="theme-color" content="#FFFFFF">`, load `Inter` + `Instrument Serif` + `IBM Plex Mono`, replace SVG helm/wave curtains with twin `ocean-bow-split.jpg` curtains + asymmetric editorial intro DOM.
2. **Tokens & Base (`tokens.css`, `base.css`):** Define Light-first Swiss/Maersk tokens + Linear/Vercel `[data-theme="dark"]` (aliased with `night`), remove grid wallpaper, corner crosshairs, and neon glow shadows.
3. **Intro Scene (`nautical-fx.css`, `nautical-scene.js`):** Implement seamless 50/50 photo split curtains, directional scrim, centerline drag/click handler (`#helm-interactive-zone`), remove `#ocean-canvas` RAF loop.
4. **Shell & Components (`layout.css`, `components.css`, `mobile.css`):** Apply 2px crimson active bars, hairline KPI strip, flat buttons, micro-dot/4px status badges, underline tabs, crisp tables, and 360px mobile polish.
5. **Theme & View Updates (`state.js`, `app.js`, `gauge.js`, `dashboardView.js`, `crewPortalView.js`):** Default `state.theme = 'light'`, ensure `applyTheme()` treats `'light'`/`'daylight'` uniformly with `avante-logo.svg`, simplify `renderSonarGauge`, and integrate `avante-real-2.jpg` into Dashboard & `avante-real-1.jpg` into Crew Portal.

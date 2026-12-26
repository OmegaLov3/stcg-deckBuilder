# STCG: Ragnarok — Card Browser & Deck Builder (`v0.4`)

An unofficial, zero-dependency, offline-ready web application to browse all **120 cards** of **STCG: Ragnarok (*Dragon's Crystal*)**, manage your card collection, plan **DIY / NFC** card batches, and build valid decks for **Standard** and **BO3 Competition** formats.

- **Live Demo:** [https://stcg.michel.re/](https://stcg.michel.re/)
- **Official Game Website:** [https://s-tcg.com/](https://s-tcg.com/)
- **Official STCG Discord:** [discord.gg/DMY739WWPH](https://discord.gg/DMY739WWPH)

---

## Features

- **Bilingual Interface (EN / FR):** English by default with instant switching to French (persisted in `localStorage`).
- **100% Self-Hosted & Offline-Ready Assets:**
  - All **120 official `1st EDITION` card visuals** served locally in optimized `.webp` (`assets/cards/`) alongside self-hosted `Material Symbols Outlined` (`assets/fonts/`), with zero external runtime CDN dependencies.
- **Reconciled 120-Card Dataset (`data/cards.json`):**
  - Official card codes (`RD: 001` – `RD: 108` + `.1` variants), 5-digit hardware IDs (`numeric_id`), 16-bit Little-Endian NFC hex codes (`nfc_hex`), voice/SFX references (`voice_line`), initial power (`0`–`8`), rank (`1`–`3`, `Replace`, `Summon`), rarity (`Common` / `Legend`), skill text, and 5×5 relative effect zones `(-2..+2)`.
- **Advanced Filtering & Sorting:**
  - Search by card name, `RD` code, 5-digit ID, NFC hex code, or skill text.
  - Filter by **Rank / Type**, **Rarity**, **Initial Power**, **Skill Keyword**, and **Collection Readiness / Surplus**.
- **Multi-Deck, Multi-BO3 & Collection Manager:**
  - **Standard Library:** Create, duplicate, rename, and validate multiple **16-card Main Decks** (max 2 *Common*, max 1 *Legend*) + separate **Summon Deck** with automatic linked-summon management.
  - **4 Official Starter Decks (`data/starters.json`):** Preview *Odin*, *Thor*, *Blessing*, and *Dragon Knights* in Standard (read-only until duplicated into your library), load them directly into BO3 slots, or toggle their visibility from the Menu.
  - **5×5 Effect Zone Matrix & Interactive Rules:** Inspect card effect zones visually in `#card-dialog` (double-coded icons + colors + `sr-only` summary), explore the 4-tab Rules & Interactive Keyword Glossary modal, and follow the 5-step Guided Onboarding tour (EN/FR).
  - **BO3 Series & Triptych View:** Build multiple 3-deck tournament lineups with anti-duplicate deck locking, global BO3 copy limits (max 4 *Common* / max 2 *Legend* across 3 decks), and a 3-column Triptych overview modal.
  - **Collection Tracking & Feasibility:** Track owned card quantities, filter *Missing Cards* and *Trade Surplus* automatically, cap deckbuilding to owned stock, and check real-time deck buildability against your collection (optionally including DIY stock while keeping Trade Surplus strictly based on official cards).
- **DIY / NFC Allocation Plan & Local A4 Print Engine (`v0.4`):**
  - **120-Slot DIY Plan (`#diy-plan-dialog`):** Generate allocation plans from your active Standard deck, BO3 series, or Missing Cards, track `Planned` vs `Written` slots, copy NFC hex codes (`1A27`), export CSV, or toggle all DIY features globally (`#toggle-diy-features`).
  - **Local A4 Print Sheets:** Print 24-per-page technical labels (`RD`, `numeric_id`, `nfc_hex`, slot `#001..#120`) or 9-per-page proxies (`63×88 mm` or `60×86 mm`, pure or with DIY markers).
- **Granular Share Links, Backup & Security:**
  - **Compact Share Links (`#share=v4.` / `z4.`):** Select any combination of Standard decks, BO3 series, or Collection lists (Owned / Missing / Surplus) to share via compressed URL or formatted Discord text, opening in an isolated read-only preview without overwriting local data.
  - **Granular `.json` Import / Export & 1-Click Backup:** Export or merge strictly sanitized JSON profiles (`≤ 512 KB`) with selective bundle picking and last-backup tracking.
  - **RGAA 4.1 / WCAG 2.1 AA & CSP Hardening:** WCAG AA dark/light contrast ratios (`≥ 4.5:1`), full keyboard navigation across menus/modals, skip-links, `prefers-reduced-motion` support, and a production `.htaccess` with strict `'self'` `Content-Security-Policy`.

---

## Project Structure

```text
.
├── index.html        # Semantic SPA layout, skip-links, native <dialog> modals (?v=0.4.0)
├── styles.css        # Light/dark AA theme, 5-col desktop grid, A4 print CSS, mobile touch targets
├── app.js            # State v2, validation, collections, DIY stock, sanitized I/O, i18n (EN/FR)
├── modules/          # Dedicated ES Modules (zone-matrix, rules-modal, starters, onboarding,
│                     #   bo3-triptych, diy-helpers, diy-plan, diy-print, io-modal, share-modal)
├── tests/            # Node test suite (node --test tests/*.test.mjs)
├── .htaccess         # Apache / o2switch CSP ('self'), security headers, compression & cache rules
├── assets/
│   ├── cards/        # 120 local WebP card visuals (001.webp .. 108.webp)
│   └── fonts/        # Self-hosted Material Symbols Outlined (.woff2)
├── data/
│   ├── cards.json    # 120 reconciled cards (stats, skills, zones, numeric_id, nfc_hex, voice_line)
│   └── starters.json # 4 official Starter Decks (Odin, Thor, Blessing, Dragon Knights)
└── LICENSE
```

---

## Run Locally

Serve the folder over HTTP:

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

Run the test suite (Node.js 20+):

```sh
node --test tests/*.test.mjs
```

## Deployment

Upload the contents of this repository (including `.htaccess` and `assets/`) to any static HTTPS host (o2switch, GitHub Pages, Cloudflare Pages, Netlify).

---

*Unofficial community tool — card artwork and game rules belong to STCG ([s-tcg.com](https://s-tcg.com/)).*

# STCG: Ragnarok — Card Browser & Deck Builder

An unofficial, zero-dependency web application to browse all **117 cards** of **STCG: Ragnarok (*Dragon's Crystal*)** and build valid decks for **Standard** and **BO3 Competition** formats.

- **Live Demo:** [https://stcg.michel.re/](https://stcg.michel.re/)
- **Official Game Website:** [https://s-tcg.com/](https://s-tcg.com/)
- **Official STCG Discord:** [discord.gg/DMY739WWPH](https://discord.gg/DMY739WWPH)

---

## Features

- **Bilingual Interface (EN / FR):** English by default with instant switching to French (persisted in `localStorage`).
- **Complete 117-Card Catalog (`data/cards.json`):**
  - Official card codes (`RD: 001` – `RD: 108` + `.1` variants), initial power (`0`–`8`), rank (`1`–`3`, `Replace`, `Summon`), rarity (`Common` / `Legend`), skill text, and 5×5 effect zones in relative coordinates `(-2..+2)`.
- **Advanced Filtering & Sorting:**
  - Search by card name, `RD` code, or skill text.
  - Filter by **Rank / Type**, **Rarity**, **Initial Power**, and **Skill Keyword** (`Buff`, `Debuff`, `Shield`, `Bless / Dragonform`, `Eliminate / Destroy`, `Replace`, `Increase Ranks`, `Siphon / Drain`, `Return Damage`, `While in play`).
  - Sort by `RD` code, name, power, rarity, or rank.
- **Rule-Enforced Deck Builder:**
  - **Standard (1 Deck):** Enforces a **16-card Main Deck** (max 2 copies per *Common*, max 1 copy per *Legend*) plus an unlimited separate **Summon Deck**.
  - **BO3 Competition (3 Decks):** Manages 3 distinct 16-card decks, prevents duplicate decks, and enforces global BO3 limits (max 4 *Common* / max 2 *Legend* across all 3 decks).
  - **Auto-Summon Management:** Toggle to hide the 15 *Summon* cards (golden pentagram) from the main catalog and automatically add/remove linked *Summon* cards when their base card is added or removed from the deck.
  - **Rank Curve & Turn-1 Check:** Live bar chart (`R1`, `R2`, `R3`, `Rep`, `Sum`) with a warning if no Rank 1 card is included.
- **Sharing & Export:**
  - **Share Link:** Encodes your deck(s) into a shareable `#deck=...` URL.
  - **Discord Export:** Copies a formatted Markdown decklist ready to paste on Discord.
  - **JSON Import / Export:** Back up or restore your decks, plus automatic `localStorage` persistence.

---

## Project Structure

```text
.
├── index.html        # Semantic layout, filters, deck panel, native <dialog> modals
├── styles.css        # Responsive layout, automatic light/dark theme
├── app.js            # Filtering, deck validation, auto-summon, i18n (EN/FR), URL sharing
├── data/
│   └── cards.json    # 117 cards metadata, skills, and relative effect zones
└── LICENSE
```

---

## Run Locally

Because the app fetches `./data/cards.json`, serve the folder over HTTP (opening `file://` directly is blocked by browser CORS policies):

```sh
python3 -m http.server 8080
```

Then open `http://localhost:8080/`.

## Deployment

This is a 100% static site (`HTML` / `CSS` / `ES Modules`). Upload the contents of this repository to any static host (GitHub Pages, Netlify, Cloudflare Pages, o2switch, etc.) with **HTTPS** enabled so clipboard sharing works across all browsers.

---

*Unofficial community tool — card artwork and game rules belong to STCG ([s-tcg.com](https://s-tcg.com/)).*

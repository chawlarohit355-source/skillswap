# SkillSwap – Peer Skill Exchange & Time-Credit Platform

**Student Roll No. 2601040055**

A zero-build, static HTML + CSS + vanilla JavaScript peer skill-exchange and time-credit web application backed by `localStorage`.

## Stage 3 Highlights
- **Commercial Light-First UI**: Clean white/light blue-grey surfaces (`#F5F8FC` / `#FFFFFF`), deep navy (`#17365D`), and teal (`#16A89A`) accents, with optional Dark Mode in Settings.
- **Root-Cause Notification Panel Fix**: Moved the notification panel to a top-level portal directly under `<body>` and removed the `backdrop-filter` stacking trap on `.topbar`. Desktop displays a viewport-clamped `380px` panel with sticky header, `Mark all read`, and independent scroll; mobile (`<= 768px`) opens a full-width bottom sheet with dark backdrop.
- **Human Peer Marketplace**: Peer profile cards display mentor avatar, role, skill taught, skills they want to learn, rating, open slots / Fully Booked status, credit cost, and explicit `Book Session` controls.
- **Signature Navy & Teal Wallet**: Displays live computed balance (`10 start + ledger sum = balance`), Earned / Spent / Refunded tiles, type-filterable transaction table, and CSV export.
- **Responsive Navigation**: Collapsible left sidebar on desktop (`252px` ↔ `76px` with edge toggle & tooltips) and fixed bottom navigation bar + `More` sheet on mobile (`<= 900px`).

## Files
- `index.html` — Application shell, sidebar, topbar, mobile bottom nav, notification portal, and modals.
- `styles.css` — Light-first design tokens, optional dark theme, responsive breakpoints, and component styling.
- `seed.js` — 5 demo members, 14 offers across 6 categories, relative-to-now slots, and pre-seeded test bookings.
- `store.js` — Single source of truth for all business rules, atomic mutations, ledger-derived balances, and event-driven notifications.
- `ui.js` — Pure rendering and event wiring layer.
- `tests.js` — Automated Node.js test suite (`node tests.js`).

## Deployment
Deploy this folder directly to Netlify, Vercel, or GitHub Pages—no build step or backend required.

# Lamplighter Rota

A holiday on-call rota built from a multi-year burden-point ledger: a deterministic solver that spreads heavy holiday days fairly, a live rule check on every swap, and a manager view of who is carrying what.

![Screenshot](apps/lamplighter-rota/docs/screenshot.png)


## This repository

```text
apps/lamplighter-rota/   the app: React + Vite frontend, Rayfin data model (rayfin/), tests, demo walkthrough
shared/         shared package (@x10/shared): data store, sign-in runtime, UI kit, charts
tools/          deploy, seed, SQL and secrets-check scripts
```

Quick start (no Fabric tenant needed, runs in demo mode with sample data):

```bash
npm install
npm run dev
```

## The problem & standard

Holiday on-call rotas are often negotiated in team chat, where the same engineers end up on Christmas Eve every year and ad-hoc DM swaps quietly violate daily rest rules. Lamplighter Rota enforces the **EU Working Time Directive (2003/88/EC, Article 3)** minimum of **11 hours** consecutive daily rest, caps consecutive on-call days at **4**, respects recorded leave, and carries burden imbalance forward across years.

## What it looks like

- **Centrepiece (The Lamplighter's Lane):** A perspective snowy lane in SVG with one wrought-iron lamp post per day. Post height encodes day weight (Christmas Day 4.0× towers over a 1.0× weekday), two lanterns per arm hold primary and secondary shifts banded into day/evening/night glass, flame size encodes shift burden, unfilled shifts stay dark, and violations show a frost halo.
- **Lenses:** Person, Burden weight, Violations, Slot, and Carry-forward (keys `1`–`5`), plus `V` to toggle Manager / Engineer view.
- **Tools:** Lamplighter's round (`/round`), Swap post (`/swaps`), Rota desk (`/desk`), Burden ledger (`/ledger`), Leave book (`/leave`), and About (`/about`).
- **Fallbacks:** Pure SVG renderer works everywhere (including `?nowebgl`), respects `prefers-reduced-motion`, and toggles to an accessible Rota Grid + Burden Ledger list view.

## Prerequisites

- Microsoft Fabric Apps workload enabled in a workspace on a capacity with Edit permission.
- Node.js 20+.

## Run locally

```bash
# From repo root
npm install

# Demo mode (in-memory store with deterministic seed + persona switcher)
cd apps/lamplighter-rota
npm run dev

# Connected to Fabric
npm run dev:fabric
```

## Deploy

```bash
cd apps/lamplighter-rota
npx rayfin up --workspace-id <your-workspace-id>
```

## Seed

```bash
cd apps/lamplighter-rota
npm run seed:fabric -- --admin-email you@org.com
```

The first persona (`Elena Vance`, Rota manager) is the admin role.

## How it works

### Entities

| Entity | Key fields | Row-level security |
| --- | --- | --- |
| `Rota` | `name`, `team`, `startsOn`, `endsOn`, `managerSub`, `status` | Manager owns create/update/delete (`claims.sub.eq(item.managerSub)`) |
| `Member` | `rotaId`, `managerSub`, `personSub`, `personName`, `level`, `carry` | Manager owns create/update/delete |
| `Leave` | `rotaId`, `personSub`, `startsOn`, `endsOn`, `note?` | Engineer owns their own leave (`claims.sub.eq(item.personSub)`) |
| `HolidayDay` | `rotaId`, `managerSub`, `day`, `weight`, `label` | Manager owns create/update/delete |
| `Shift` | `rotaId`, `managerSub`, `day`, `slot`, `role`, `memberSub?` | Manager owns create/update/delete |
| `Swap` | `rotaId`, `shiftId`, `fromSub`, `toSub`, `at` | Append-only; creator must be `fromSub` |
| `SwapReply` | `swapId`, `rotaId`, `replierSub`, `accept`, `at` | Append-only; creator must be `replierSub` |

### Rules & security

- **Burden:** `slotHours × dayWeight × slotFactor × roleFactor` (`8/6/10h`, `1.0/1.2/1.5`, `1.0/0.4`).
- **Solver:** Pure seeded heuristic + up to 2,000 variance-reducing pair swaps respecting leave, 11h rest, max 4 consecutive days, and primary/secondary level.
- **Swap replay:** Accepted swaps are replayed chronologically onto `Shift` rows in `src/domain/rules.ts` so engineers never need write access to manager-owned `Shift` rows.

## Known limits

- Admin-only actions (editing weights, running the solver, publishing) and swap recipient checks are enforced in `src/domain/rota.ts` in addition to row-owner RLS policies.
- Supports scheduling fairness and rest checks; not legal or HR compliance advice.

## Later

- Multi-rota archive with automatic carry-forward rollover into next winter's rota.
- Calendar `.ics` export for each engineer's Lamplighter's round.

## Gallery

**Title:** 12 Days of Fabric Apps: Day 8.1 – Lamplighter Rota

**Blurb:** Built for AI at Work, Lamplighter Rota turns holiday on-call scheduling into a calm, fair winter ledger. Each day stands as a glowing street lamp sized by holiday weight, while a deterministic solver balances shifts against last year's carry-forward. Every swap is checked live against the 11-hour daily rest rule, leave dates, and consecutive-day limits, and accepted swaps replay cleanly without touching manager rows.

**Tags:** `Partner | 12 Days of Fabric Apps`

## License

MIT. See [LICENSE](LICENSE).

# Satoshi — The Endless Runner

A side-scrolling runner built by [0xMahesh](https://x.com/Mahakal95). Jump, slide, collect coins, clear Bitcoin-themed levels, and spend sats on runners and upgrades.

## Play

Open the app and pick how you want to run:

- **Play as guest.** Progress stays on this device.
- **Create account / Sign in.** Email and password. Sats, levels, and the equipped runner are saved to that account. Password must be at least 8 characters.

From the hangar, tap the email or **Guest** chip to switch.

## Controls

| Action | Touch | Keyboard |
|---|---|---|
| Jump | Swipe up or tap | Space, Arrow Up, W |
| Slide | Swipe down, or hold the slide button | Arrow Down, S |

Four of every ten coins sit on the running lane. The rest are in the air, so a jump still pays.

## Levels

| Level | Distance | First clear |
|---|---|---|
| Genesis | 200m | 40 sats |
| Halving | 320m | 60 sats |
| Mempool | 460m | 85 sats |
| Lightning | 620m | 110 sats |
| The Chain | 800m | 150 sats |
| Mainnet | Endless | 20 sats every 180m |

Only Genesis starts unlocked. Clearing a level opens the next one. Replaying a cleared level pays 40% of the first-clear reward. Coins still bank sats if you crash.

## Upgrades and runners

Spend sats in the hangar:

- **Jump, Slide, Magnet** — three ranks each
- **Shield** — one free hit
- **Runners** — Courier is free. Satoshi, Node, Ember, and Ghost unlock with sats.

Light and dark mode follow the theme toggle in the hangar.

## Develop

```bash
npm install
npm run dev
```

The dev server listens on port 8080. `npm run typecheck` and `npm run build` check the production bundle.

Stack: TanStack Start, React, Vite, Tailwind, canvas gameplay, email/password accounts, and Postgres (embedded in local preview, Neon when deployed).

Sats are in-game points. They are not Bitcoin.

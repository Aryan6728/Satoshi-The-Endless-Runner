# Satoshi — The Endless Runner

A side-scrolling runner by [0xMahesh](https://x.com/Mahakal95). Jump, slide, clear the blocks, and keep a score that can be proven on [QoreChain](https://docs.qorechain.io/introduction/what-is-qorechain) instead of living only in the browser.

Play: [satoshi-the-endless-runner.vercel.app](https://satoshi-the-endless-runner.vercel.app)

Guest mode stays. A wallet is optional.

## How to play

| Action | Touch | Keyboard |
|---|---|---|
| Jump | Swipe up or tap | Space, Arrow Up, W |
| Slide | Swipe down, or hold the slide button | Arrow Down, S |

Four of every ten coins sit on the running lane. The rest are in the air.

From the hangar you can switch runner, spend sats, pick a level, and toggle light or dark mode.

## Accounts

- **Guest.** Progress stays on this device.
- **Email.** Password is at least 8 characters. Sats, levels, and the equipped runner follow the account.
- **QoreX or an EVM wallet.** Sign in with the address. Connected players get a Verified tag and a personal high score keyed to that address.

QoreX is the Chrome wallet for the diana testnet: [install](https://chromewebstore.google.com/detail/qorex/cflpnggbnnifibblifgbeobogdpfjpcg). Test QOR comes from the [faucet](https://dashboard.qorechain.io/faucet).

## Levels

| Level | Distance | First clear |
|---|---|---|
| Genesis | 200m | 40 sats |
| Halving | 320m | 60 sats |
| Mempool | 460m | 85 sats |
| Lightning | 620m | 110 sats |
| The Chain | 800m | 150 sats |
| Mainnet | Endless | 20 sats every 180m |

Only Genesis starts unlocked. Clearing a level opens the next. Replaying a cleared level pays 40% of the first-clear reward. Coins still bank sats if you crash.

Sats are in-game points. They are not QOR and not Bitcoin. Spend them on jump, slide, magnet, shield, or a runner (Courier is free; Satoshi, Node, Ember, and Ghost cost sats).

## How QoreChain is used

Satoshi runs on the **diana** testnet (`qorechain-diana`). The point of the chain is one thing: a finished run is a signed record, not a row that only the browser can see.

QoreChain checks a hybrid signature. The usual secp256k1 key, plus a post-quantum ML-DSA-87 key. A score that has both is marked quantum-safe in the game.

### The game wallet

Players do not pay gas and do not sign every run. A relayer wallet holds test QOR and writes for everyone, including guests.

Address: `qor1u5g24dhtu2uvck9wdgmsw7hxdgceuzhl4ehqdn`

The server derives that account from `RELAYER_MNEMONIC`, connects with `@qorechain/sdk`, and registers the ML-DSA key once with `ensurePqcRegistered`. After that, every write is a `MsgSend` of 1 uqor back to the same wallet. The memo is the payload. The SDK attaches the hybrid signature.

Writes are queued so two finishes cannot race the same account.

### What gets written

| Event | Memo |
|---|---|
| Finished run | `satoshi score=1085 meters=240 level=Genesis name=Rider` |
| Weekly prize | `satoshi weekly prize week=2026-12-01 score=1085` |

A run is stored when the player crashes or clears a level. Guest runs are stored too. If the relayer has no test QOR, the game still plays and says the seal failed.

### Reading the chain back

The on-chain leaderboard does not trust the database. It asks the diana REST API for transactions sent by the game wallet:

`https://api-testnet.qore.host/cosmos/tx/v1beta1/txs?query=message.sender='qor1…'`

Each memo is parsed. A row counts only if:

- the transaction succeeded (`code` 0)
- the sender is the game wallet
- the memo matches the score format
- the hash is 64 hex characters

If the transaction body has a `PQCHybridSignature` extension with an ML-DSA signature and a secp256k1 signature, the row gets a **Quantum-safe** badge.

Anyone can paste a transaction hash. The game fetches that one transaction and checks the same rules, then links to the explorer. On the explorer, switch the network toggle to **Testnet**.

Explorer: `https://explore.qore.network/tx/<HASH>`

### Weekly prize

The best score of the current week is tracked in Postgres (`runner_weeks`). If that player signed in with a wallet, they can claim **1 test QOR**. The relayer sends it with `bankSend` and a prize memo. One claim per week. Guests get sats only.

### What stays off chain

Physics, coins, and the hangar are local. Sats, owned runners, and level progress live in `localStorage` and, for email accounts, in Postgres. The chain is the proof of a run, not the game save.

## Develop

```bash
npm install
npm run dev
```

The dev server listens on port 8080. `npm run typecheck` and `npm run build` check the production bundle.

Stack: TanStack Start, React, Vite, Tailwind, canvas gameplay, email and wallet sign-in, Postgres (embedded in local preview, Neon when deployed), `@qorechain/sdk` for diana.

Set `RELAYER_MNEMONIC` for the game wallet and `DATABASE_URL` for Neon before a production deploy.

## Roadmap

Shipped for the hackathon: guest play, email and wallet sign-in, six levels, sats and runners, hybrid-signed scores, an on-chain leaderboard, hash verification, a quantum-safe badge, a weekly 1 QOR claim, and a shareable score card.

Next, in order:

1. **Daily challenge.** One seeded track per UTC day. Same obstacles for everyone. Clearing the goal pays sats. First clear can write an achievement memo. No daily QOR, so the relayer is not drained.
2. **Level achievements and skin unlocks on chain.** A clear writes `satoshi achievement …`. The first time a runner is bought, an unlock memo is stored next to the local save.
3. **Difficulty from block height.** Read the latest diana height and raise obstacle density inside a 20,000-block window. Higher block, harder track.
4. **Same-track race.** Two players, one seed, compare time and score. Not a live socket game.
5. **Mainnet.** Same memo format on `qorechain-vladi` once the relayer is funded there. Guest mode stays.
6. **Live 1v1.** A room and a referee process. Not a Vercel function. After the seeded race works.

Not in this build: frame-synced multiplayer, matchmaking, voice, or a Play Store listing.

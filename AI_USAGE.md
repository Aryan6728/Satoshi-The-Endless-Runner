# AI usage

Satoshi — The Endless Runner was built with AI assistance. The game, the QoreChain integration, and the product decisions are the builder's. The tools below were used to write, review, and iterate on code.

## Tools

- **Grok (xAI)** — primary coding assistant. Used for the canvas runner, hangar, accounts, score sealing, on-chain leaderboard, and the README. Also used to draft the demo script and the project description.
- **Cursor / editor assistants** — local edits, type fixes, and small refactors while running the app.

## What the AI wrote

- Game loop, obstacle spawn, coin lanes, jump and slide, and the hangar UI.
- Server functions that derive the relayer account, call `ensurePqcRegistered`, and write score, achievement, and prize memos with `@qorechain/sdk`.
- Memo parser, hybrid-signature check, and the chain leaderboard query against the diana REST API.
- README sections on the QoreChain path and the roadmap.

## What the builder decided

- The product: a runner whose score is signed, not only saved. Guest mode stays.
- The chain design: one relayer wallet writes for every player, so guests do not sign or pay gas.
- The memo format, the weekly 1 QOR prize, the Verified tag, and the quantum-safe badge.
- Levels, sats economy, runners, and which features shipped for the fest.
- Every deploy, and the final text on the project page.

## Review

All chain writes were checked against a real diana transaction before the leaderboard and the verify button shipped. The relayer address and the memo format in this repo match the transactions on testnet.

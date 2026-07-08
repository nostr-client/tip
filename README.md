# tip

`<nostr-tip>` — **on-chain** bitcoin tips for any pubkey. Testnet-first.
No build step. One file: [`tip.js`](tip.js).

Part of [nostr-client](https://github.com/nostr-client) — a modular, composable
nostr client where each repo does one thing.

**Live demo:** https://nostr-client.github.io/tip/

## Why on-chain instead of zaps

NIP-57 zaps need an LNURL server, a lightning wallet with zap support, and a
relay round-trip for receipts — three services that can break or custodialize.
On-chain tips need an *address in your profile*. Slower and with fees, yes —
but sovereign, verifiable by anyone on the chain, and zero infrastructure.

## The convention

Two plain kind-0 profile fields (the
[profile-editor](https://github.com/nostr-client/profile-editor) exposes both):

```json
{ "btc": "bc1q…", "btc_test": "tb1q…" }
```

## Use

```html
<script type="module" src="https://nostr-client.github.io/tip/tip.js"></script>

<nostr-tip pubkey="<hex>"></nostr-tip>                    <!-- testnet (default for now) -->
<nostr-tip pubkey="<hex>" network="mainnet"></nostr-tip>
```

- BIP-21 QR (tiny pinned [uqr](https://github.com/unjs/uqr), rendered to
  canvas) + click-to-copy address + mempool.space watch link
- optional **announce**: paste the txid, and a kind-1 note tagged
  `['p', recipient]` + `['t', 'onchain-tip']` is published — tips become
  queryable on nostr with no receipt server
- if the page imported [profile](https://github.com/nostr-client/profile),
  profile cards grow a tip button automatically

**Status: testnet-first while the field convention settles.** Grab testnet
coins from any tb1 faucet and try the whole loop for free.

## License

AGPL-3.0-or-later

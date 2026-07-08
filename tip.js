/**
 * tip.js — <nostr-tip>, on-chain bitcoin tips for any pubkey. Testnet-first.
 * No build step; the QR encoder (uqr, ~3 KB) loads lazily from a pinned CDN URL.
 *
 * Part of https://github.com/nostr-client — one repo, one thing.
 * License: AGPL-3.0-or-later
 *
 * Usage:
 *   <script type="module" src="https://nostr-client.github.io/tip/tip.js"></script>
 *   <nostr-tip pubkey="<hex>"></nostr-tip>                      <!-- testnet -->
 *   <nostr-tip pubkey="<hex>" network="mainnet"></nostr-tip>
 *
 * The convention (documented, not invented lightly — plain kind-0 fields,
 * readable by any client, no zap servers, no LNURL infrastructure):
 *   profile.btc       — mainnet address  (bc1…)
 *   profile.btc_test  — testnet address  (tb1…)
 * The profile-editor exposes both fields.
 *
 * After paying, the tipper can optionally announce with the txid: a kind-1
 * note tagging the recipient (p) and ['t','onchain-tip'], so tips are visible
 * on nostr without any custodial receipt infrastructure.
 */

import { defaultPool } from 'https://nostr-client.github.io/pool/pool.js'
import { profiles } from 'https://nostr-client.github.io/note/note.js'
import { npubShort } from 'https://nostr-client.github.io/nip19/nip19.js'

const UQR_URL = 'https://esm.sh/uqr@0.1.2'
const HEX64 = /^[0-9a-f]{64}$/
const ADDR_RE = /^(bc1|tb1)[02-9ac-hj-np-z]{20,80}$|^[13mn2][1-9A-HJ-NP-Za-km-z]{25,39}$/

const EXPLORER = {
  mainnet: 'https://mempool.space',
  testnet: 'https://mempool.space/testnet',
}

const TEMPLATE = /* html */ `
<style>
  :host { display: inline-block;
    font-family: var(--nc-font, ui-sans-serif, system-ui, sans-serif);
    font-size: .85rem; color: var(--nc-ink, #201d26); }
  button { font: inherit; cursor: pointer; border-radius: 999px; padding: .4em 1.1em;
    font-weight: 600; border: 1px solid var(--nc-line, #e9e6e0);
    background: var(--nc-surface, #fff); color: var(--nc-ink, #201d26); }
  button:hover { border-color: #f7931a; color: #f7931a; }
  button:disabled { opacity: .45; cursor: default; }
  .panel { position: fixed; inset: 0; display: grid; place-items: center;
    background: rgb(32 27 51 / 30%); z-index: 50; }
  .card { display: grid; gap: .7rem; padding: 1.2rem 1.3rem; width: min(20rem, 92vw);
    background: var(--nc-surface, #fff); border: 1px solid var(--nc-line, #e9e6e0);
    border-radius: var(--nc-radius, 14px);
    box-shadow: var(--nc-shadow-pop, 0 2px 6px rgb(32 27 51 / 8%), 0 16px 48px -12px rgb(32 27 51 / 18%)); }
  .head { display: flex; justify-content: space-between; align-items: baseline; }
  .head strong { font-size: 1rem; }
  .net { font-size: .7rem; font-weight: 700; letter-spacing: .08em; text-transform: uppercase;
    padding: .2em .7em; border-radius: 999px; background: #fff3e2; color: #b26205; }
  .net.testnet { background: #e5f3e9; color: #1d7a3f; }
  canvas { width: 100%; image-rendering: pixelated; border-radius: 8px;
    border: 1px solid var(--nc-line, #e9e6e0); }
  .addr { font-family: var(--nc-mono, ui-monospace, monospace); font-size: .72rem;
    overflow-wrap: anywhere; background: var(--nc-inset, #f4f2ee);
    padding: .5em .6em; border-radius: 8px; cursor: pointer; }
  .addr:hover { outline: 1px solid var(--nc-accent, #7c3aed); }
  .row { display: flex; gap: .5rem; justify-content: space-between; align-items: center; }
  a { color: var(--nc-accent, #7c3aed); }
  input { font: inherit; font-family: var(--nc-mono, ui-monospace, monospace); font-size: .75rem;
    padding: .45em .6em; border-radius: 8px; border: 1px solid var(--nc-line, #e9e6e0);
    background: var(--nc-inset, #f4f2ee); color: inherit; width: 100%; box-sizing: border-box; }
  .status { font-size: .78rem; color: var(--nc-soft, #6d6a76); min-height: 1em; }
  .none { font-size: .8rem; color: var(--nc-faint, #a8a4b0); }
</style>
<span id="root"></span>
`

class NostrTip extends HTMLElement {
  static observedAttributes = ['pubkey', 'network']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).innerHTML = TEMPLATE
    this.root = this.shadowRoot.getElementById('root')
    this.profile = null
  }

  connectedCallback() { this._load() }
  attributeChangedCallback(_n, o, n) { if (o !== n && this.isConnected) this._load() }

  get _network() { return this.getAttribute('network') === 'mainnet' ? 'mainnet' : 'testnet' }
  get _pubkey() { return (this.getAttribute('pubkey') || '').toLowerCase() }

  _address() {
    const field = this._network === 'mainnet' ? 'btc' : 'btc_test'
    const addr = (this.profile?.[field] || '').trim()
    return ADDR_RE.test(addr) ? addr : null
  }

  _load() {
    if (!HEX64.test(this._pubkey)) return
    this.root.innerHTML = ''
    const btn = document.createElement('button')
    btn.textContent = '₿ tip'
    btn.disabled = true
    btn.title = 'on-chain tip (' + this._network + ')'
    this.root.append(btn)
    profiles().get(this._pubkey, (profile) => {
      this.profile = profile
      const addr = this._address()
      if (addr) {
        btn.disabled = false
        btn.onclick = () => this._open(addr)
      } else {
        btn.title = `no ${this._network === 'mainnet' ? 'btc' : 'btc_test'} address in this profile`
      }
    })
  }

  async _open(addr) {
    const network = this._network
    const uri = 'bitcoin:' + addr
    const panel = document.createElement('div')
    panel.className = 'panel'
    panel.onclick = (e) => { if (e.target === panel) panel.remove() }

    const card = document.createElement('div')
    card.className = 'card'

    const head = document.createElement('div')
    head.className = 'head'
    const title = document.createElement('strong')
    title.textContent = 'Tip ' + npubShort(this._pubkey)
    profiles().get(this._pubkey, (p) => {
      const display = p?.display_name || p?.name
      if (display) title.textContent = 'Tip ' + display
    })
    const net = document.createElement('span')
    net.className = 'net ' + network
    net.textContent = network
    head.append(title, net)

    const canvas = document.createElement('canvas')
    try {
      const { encode } = await import(UQR_URL)
      const qr = encode(uri)
      const scale = 4, margin = 2
      canvas.width = canvas.height = (qr.size + margin * 2) * scale
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.fillStyle = '#201d26'
      qr.data.forEach((row, y) => row.forEach((on, x) => {
        if (on) ctx.fillRect((x + margin) * scale, (y + margin) * scale, scale, scale)
      }))
    } catch { canvas.remove() }

    const addrEl = document.createElement('div')
    addrEl.className = 'addr'
    addrEl.textContent = addr
    addrEl.title = 'click to copy'
    addrEl.onclick = () => {
      navigator.clipboard?.writeText(addr)
      status.textContent = '✓ address copied'
    }

    const row = document.createElement('div')
    row.className = 'row'
    const watch = document.createElement('a')
    watch.href = EXPLORER[network] + '/address/' + addr
    watch.target = '_blank'
    watch.rel = 'noopener noreferrer'
    watch.textContent = 'watch on mempool.space'
    row.append(watch)

    // optional: announce the tip on nostr with the txid
    const txid = document.createElement('input')
    txid.placeholder = 'paste txid to announce the tip on nostr (optional)'
    const status = document.createElement('div')
    status.className = 'status'
    txid.onchange = async () => {
      const value = txid.value.trim().toLowerCase()
      if (!HEX64.test(value)) { status.textContent = '✗ a txid is 64 hex chars'; return }
      const signer = window.nostrSigner
      if (!signer) { status.textContent = '✗ log in to announce'; return }
      try {
        const event = await signer.signEvent({
          kind: 1,
          created_at: Math.floor(Date.now() / 1000),
          tags: [['p', this._pubkey], ['t', 'onchain-tip'], ['t', network]],
          content: `₿ on-chain tip (${network})\n${EXPLORER[network]}/tx/${value}`,
        })
        const results = await defaultPool().publish(event)
        const ok = results.filter((r) => r.ok).length
        status.textContent = ok ? '✓ announced on nostr' : '✗ no relay accepted it'
      } catch (err) {
        status.textContent = '✗ ' + (err.message || err)
      }
    }

    card.append(head, canvas, addrEl, row, txid, status)
    panel.append(card)
    this.shadowRoot.append(panel)
  }
}

if (!customElements.get('nostr-tip')) customElements.define('nostr-tip', NostrTip)

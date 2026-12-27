# GentleNotice Mesh

**Tell it once, gently.** A privacy-preserving bereavement-admin mesh for the
open agentic web.

After a death, a family must repeat the same painful story to the bank, the
phone company, the utility, the insurer and more — each with different
documents, steps and deadlines. GentleNotice Mesh lets the family describe the
situation **once, in categories only** (relationship, account categories,
country, whether a will and death certificate exist). Deterministic code —
never the language model — minimises the situation, strips names and numbers
from free-text notes, and builds each organisation's checklist from that
organisation's own published rules. Each organisation is contacted only after
the visitor approves a consent card showing its origin and the exact payload.
A preparation packet is made only after human confirmation; identity details
are entered only on the organisation's own site or at its desk, never through
the mesh.

> **Honest status:** live prototype at
> https://candaraz.github.io/gentle-notice-mesh/ — demo organisations are
> fictional and clearly labelled; guidance is generic, not legal advice, and
> nothing is submitted anywhere. The three demo desks each live on their own
> Cloudflare Pages origin (gentle-notice-bank / -telco / -utility .pages.dev),
> so consent, CORS and the action bridge run genuinely cross-origin in
> production. The official conformance checker (pinned to audited commit
> a5efcf5) runs in GitHub Actions against the public deployment on every
> push: **scripted-only PASS** — all file checks and page checks P1/P3/P4/
> P5/P6 pass. The real-model request is skipped in that mode, so this is
> **not a full conformance PASS claim**; the real-model check has not been
> run. Agent-to-agent interoperability is proven against the public
> deployment with a scripted local model (labelled as such; not a real
> model): consent card first, decline = zero peer requests, allow = peer
> manifest/network fetched cross-origin, peer agent runs in the caller's
> browser and calls its grounded `website_get_bereavement_rules` action
> through the bridge iframe on the desk origin, deterministic checklist
> returned. Evidence: `docs/evidence/agent-to-agent-production-*.log` (all three desks,
desktop + mobile, allow + decline). Consent cards show the complete payload
as a readable table — no raw JSON anywhere in the user interface. The
organisation kit is proven end-to-end (`tools/org-kit-proof.mjs`): one rules
JSON generates a fictional Example Insurance desk that joins the mesh from
its own origin. Screenshots: `docs/evidence/screenshots/`; video storyboard:
`docs/VIDEO-STORYBOARD.md`.

## How it works

```mermaid
flowchart LR
  F[Family tells situation once] --> M[Deterministic minimiser<br/>categories only, PII stripped]
  M --> C{Consent card<br/>origin + exact payload}
  C -->|deny| X[Nothing is sent]
  C -->|allow| B[Bank desk agent<br/>own manifest + rules]
  C -->|allow| T[Telco desk agent<br/>own manifest + rules]
  C -->|allow| U[Utility desk agent<br/>own manifest + rules]
  B --> K[Deterministic checklist<br/>documents, order, deadlines]
  T --> K
  U --> K
  K --> P[Preparation packet<br/>after human confirmation]
  P --> O[Family contacts organisation<br/>via official channel;<br/>identity entered there only]
```

Two honest paths share the same code:

1. **Deterministic demo (zero-key):** form → minimised situation → consent
   card per organisation → published rules → checklist → packet. No model is
   called and the UI says so.
2. **Agent conversation (BYOK):** the published `gentle_notice_mesh` network
   (guide + situation analyst + organisation scout + packet guardian) runs in
   the browser via the reference open-agentic-web runtime (Apache-2.0, see
   Attribution). The model coordinates and explains; code decides
   minimisation, consent payloads, checklists and packets. The visitor's key
   is stored by the runtime in this origin's local storage and sent only to
   the router they choose — never to an organisation.

## Open Agentic Web artifacts

The deploy root is `docs/` (GitHub Pages-ready, static, $0, zero npm
dependencies):

| File | Purpose |
|---|---|
| `docs/agent-manifest.json` | Network index, router (Otari, `mock: false`), closed peer policy, actions with effect marks |
| `docs/gentle_notice_mesh.network.json` | Neuro SAN data-model network: `gentle_notice_guide` front agent, 3 specialists, `website_*` toolbox entries, partner desk URLs as tools, explicit `sly_data` field allowlists |
| `docs/links.json` | Binds `bank_desk` / `telco_desk` / `utility_desk` to their peer network URLs on three separate Cloudflare Pages origins |
| `docs/runtime/` | Reference open-agentic-web browser runtime (Apache-2.0), one documented edit: minified LangChain bundle removed (see Attribution) |
| `docs/site.js`, `docs/site-actions.js`, `docs/state.js` | Assistant mount, grounded `website_*` actions, shared page state |
| `docs/bridge/` | Action bridge sharing a static public read with other agent sites |
| `docs/lib/gentle-notice-core.js` | Deterministic core: minimisation, PII stripping, checklist builder, consent payload, packet, hash-chained audit receipts, adversarial flagging |
| `docs/peers/{bank,telco,utility}/` | Demo organisation desks, each with its own manifest, network, `rules.json`, page and site actions |
| `docs/.well-known/nsdeploy.json` | Discovery metadata |

Demo desks are folders in this repo, deployed as three separate
Cloudflare Pages sites (gentle-notice-bank.pages.dev,
gentle-notice-telco.pages.dev, gentle-notice-utility.pages.dev), so
consent, CORS and the action bridge are exercised genuinely cross-origin
in production.
In production each organisation hosts its desk on its own origin; the
organisation kit (below) generates exactly that.

## Organisation kit (reusable contribution)

Any organisation can publish a bereavement desk from one rules JSON:

```sh
node tools/org-kit.mjs examples/org.example.json out/insurance-desk \
  --core docs/lib/gentle-notice-core.js
```

This generates `agent-manifest.json`, the network definition, `rules.json`,
`links.json`, a human page, grounded site actions and the action bridge.
Copy the reference runtime (`docs/runtime/`) into the folder as `runtime/`,
host it on any static HTTPS origin with CORS
(`Access-Control-Allow-Origin: *`), and it can join the mesh as a peer.
No server, no database, no identity data.

## Run locally

```sh
node tools/serve.mjs 8080 docs
# open http://127.0.0.1:8080/
```

The deterministic demo works immediately (it fetches desk rules from the
desk origins in `links.json`; add `?peer=local` to use the local peer folders
instead). For the agent conversation, add your own API key in the
assistant's AI model settings and chat.

## Testing

```sh
node --test                 # 18 tests: core, validator, org kit, runtime integration
node tools/validate.mjs docs
```

Tests cover PII stripping (email/phone/NIK/account numbers/names),
category-only minimisation, adversarial prompt-injection flagging,
deterministic conditional checklists with dependency ordering and
death-certificate blocking, exact consent payloads, packet contents,
SHA-256 test vectors, hash-chain tamper detection, structural validation of
the main site and all three peers, and org-kit generation. The validator is
our own structural self-check written from the spec text. The official
checker results and their limits are in the status note above and
`docs/evidence/`; the scripted page check passes in CI, and a full PASS
still needs the real-model request, which has not been run.

## Privacy and safety, briefly

- Categories only leave the page; notes never travel and are scanned for
  personal data and injection-like phrasing, then discarded.
- Consent per organisation, with origin and exact fields; deny = no fetch.
- `sly_data` allow rules name explicit fields only — never `true`/`"*"`.
- Packet preparation is a confirmed write (`effect: "irreversible"` in the
  action definition); the runtime, not the model, owns the confirmation
  dialog. Desk reads shared through the bridge name exact caller origins.
- Hash-chained audit receipts record minimisation, consent and packets.
- No keys in the repo; BYOK key only to the chosen router.

See `docs/ARCHITECTURE.md` and `docs/THREAT-MODEL.md`.

## Name

This project was renamed from "AfterLoss Mesh" to **GentleNotice Mesh** on
27 Dec 2026 after a name check found "AfterLoss" already used by a live UK
bereavement platform (with a registered UK trademark) and another Devpost
estate project. Exact-phrase searches for "GentleNotice" found no similar
bereavement/software product; that is a good-faith check, not a trademark
clearance.

## Attribution

The browser runtime in `docs/runtime/` and each desk's `runtime/` is the
reference runtime from
[cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web)
(commit `a5efcf59148eebb7f37a97874532f9f6d03637df`), Apache License 2.0 —
see `docs/runtime/LICENSE.txt` and `docs/runtime/README.md`, retained
unchanged. Our edits, made after a static security audit: (1) the minified
`generated/agent-runner.bundle.js` LangChain bundle (1.6 MB, not
line-auditable, disabled in static mode) was replaced with a small
fail-closed stub; (2) `langchain-runner.mjs` was removed. No other runtime
files were changed. A restrictive Content-Security-Policy is set on every
page and no third-party scripts run on these origins.

## Licence

MIT for our code. Demo organisation rules are fictional, generic guidance —
not any real organisation's policy and not legal advice.

Adversarial peer fixture, per-desk field relevance and accessibility are proven in `docs/evidence/adversarial-peer.log` and `docs/evidence/accessibility.log` (fictional fixture desk, never linked from production). A secret-gated real-model workflow (`.github/workflows/real-model-check.yml`, Otari priority, Groq free-tier staging fallback) is prepared but has not been run: no credential exists yet.

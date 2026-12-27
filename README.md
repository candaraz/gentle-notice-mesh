# AfterLoss Mesh

**Tell it once, gently.** A privacy-preserving bereavement-admin mesh for the
open agentic web.

After a death, a family must repeat the same painful story to the bank, the
phone company, the utility, the insurer and more — each with different
documents, steps and deadlines. AfterLoss Mesh lets the family describe the
situation **once, in categories only** (relationship, account categories,
country, whether a will and death certificate exist). Deterministic code —
never the language model — minimises the situation, strips names and numbers
from free-text notes, and builds each organisation's checklist from that
organisation's own published rules. Each organisation is contacted only after
the visitor approves a consent card showing its origin and the exact payload.
A preparation packet is made only after human confirmation; identity details
are entered only on the organisation's own site or at its desk, never through
the mesh.

> **Honest status:** working vertical-slice prototype. Demo organisations are
> fictional and clearly labelled; guidance is generic, not legal advice, and
> nothing is submitted anywhere. The official Open Agentic Web conformance
> checker has **not** been run yet, so no conformance PASS is claimed. A
> structural self-check (`tools/validate.mjs`) passes — see Testing.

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
2. **Agent conversation (BYOK):** the published `afterloss_mesh` network
   (guide + situation analyst + organisation scout + packet guardian) runs in
   the browser via our own runtime. The model coordinates and explains; code
   decides minimisation, consent payloads, checklists and packets. The
   visitor's key stays in `sessionStorage` and is sent only to the router
   they choose.

## Open Agentic Web artifacts

The deploy root is `docs/` (GitHub Pages-ready, static, $0, zero npm
dependencies):

| File | Purpose |
|---|---|
| `docs/agent-manifest.json` | Network index, router (Otari, `mock: false`), closed peer policy, actions with effect marks |
| `docs/afterloss_mesh.network.json` | Neuro SAN data-model network: `afterloss_guide` front agent, 3 specialists, `website_*` toolbox entries, peer link slots, explicit `sly_data` field allowlists |
| `docs/links.json` | Binds `bank_desk` / `telco_desk` / `utility_desk` to production peer network URLs |
| `docs/runtime.js` | Our browser runtime: validation, BYOK, tool dispatch, consent, confirmation, execution limits |
| `docs/lib/afterloss-core.js` | Deterministic core: minimisation, PII stripping, checklist builder, consent payload, packet, hash-chained audit receipts, adversarial flagging |
| `docs/peers/{bank,telco,utility}/` | Demo organisation desks, each with its own manifest, network, `rules.json`, page and site actions |
| `docs/.well-known/nsdeploy.json` | Discovery metadata |

Demo desks live as same-origin folders in this repo so the prototype runs
anywhere; in production each organisation hosts its desk on its own origin.
The organisation kit (below) generates exactly that.

## Organisation kit (reusable contribution)

Any organisation can publish a bereavement desk from one rules JSON:

```sh
node tools/org-kit.mjs examples/org.example.json out/insurance-desk \
  --core docs/lib/afterloss-core.js
```

This generates `agent-manifest.json`, the network definition, `rules.json`,
`links.json`, a human page and grounded site actions. Host the folder on any
static HTTPS origin with CORS (`Access-Control-Allow-Origin: *`) and it can
join the mesh as a peer. No server, no database, no identity data.

## Run locally

```sh
cd docs && python3 -m http.server 8080
# open http://localhost:8080/
```

The deterministic demo works immediately. For the agent conversation, open
**Model settings**, paste your own API key (session storage only), save, and
chat. On localhost the runtime reads the demo peer folders relatively; the
consent card always shows the production origin.

## Testing

```sh
node --test                 # 15 tests: core, validator, org kit
node tools/validate.mjs docs
```

Tests cover PII stripping (email/phone/NIK/account numbers/names),
category-only minimisation, adversarial prompt-injection flagging,
deterministic conditional checklists with dependency ordering and
death-certificate blocking, exact consent payloads, packet contents,
SHA-256 test vectors, hash-chain tamper detection, structural validation of
the main site and all three peers, and org-kit generation. The validator is
our own structural self-check written from the spec text — it is **not** the
official conformance checker, which still needs to be run against a public
deployment (including its page check and real-model request) before any
conformance claim.

## Privacy and safety, briefly

- Categories only leave the page; notes never travel and are scanned for
  personal data and injection-like phrasing, then discarded.
- Consent per organisation, with origin and exact fields; deny = no fetch.
- `sly_data` allow rules name explicit fields only — never `true`/`"*"`.
- Packet preparation is a confirmed write (`effect: "irreversible"` in the
  manifest); the runtime, not the model, owns the confirmation dialog.
- Hash-chained audit receipts record minimisation, consent and packets.
- No keys in the repo; BYOK key only to the chosen router.

See `docs/ARCHITECTURE.md` and `docs/THREAT-MODEL.md`.

## Licence

MIT. Demo organisation rules are fictional, generic guidance — not any real
organisation's policy and not legal advice.

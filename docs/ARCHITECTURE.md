# GentleNotice Mesh — Architecture

## Principle

The mesh coordinates; it never holds identity. Everything that decides an
outcome — what leaves the page, which documents an organisation asks for, in
what order, what a packet contains — is deterministic code with tests. The
language model only helps a grieving person phrase a situation and explains
results. If the model disappeared, the deterministic demo would still work.

```mermaid
flowchart TB
  subgraph Browser["Visitor's browser (coordinator origin)"]
    UI[Page UI<br/>form, consent cards, checklists, packet, audit]
    CORE[gentle-notice-core.js<br/>minimise, checklist, consent payload,<br/>packet, hash-chained receipts]
    RT[reference runtime<br/>manifest/network validation, BYOK,<br/>agent loop, tool dispatch, limits]
    ACT[site-actions.js<br/>website_build_checklist<br/>website_prepare_packet · website_get_state]
    UI --- CORE
    UI --- RT
    RT --- ACT
    ACT --- CORE
  end
  RT -->|model requests + visitor key<br/>only here| ROUTER[Chosen LLM router<br/>default Otari]
  RT -->|after consent: manifest + network + rules| BANK[Bank desk origin<br/>own manifest/network/rules.json]
  RT -->|after consent| TELCO[Telco desk origin]
  RT -->|after consent| UTIL[Utility desk origin]
  BANK -.->|checklist built by core<br/>from published rules| UI
```

## Components

- **`docs/lib/gentle-notice-core.js`** — dependency-free ES module (browser +
  Node). `extractSituation` minimises to categories and reports stripped PII
  types and adversarial flags; notes are discarded. `buildChecklist`
  evaluates an organisation's published rules (conditional documents,
  dependency-ordered steps, relative deadlines, blocked-until-death-
  certificate states). `buildConsentPayload` produces the exact fields and a
  ≤140-char summary. `buildPreparationPacket` makes a not-submitted packet
  with no identity details. Pure-JS SHA-256 + hash-chained audit receipts.
- **`docs/runtime/` (reference runtime)** — our browser runtime for the MVP Profile 0.3 data
  model: loads and validates manifest/network/links (duplicate names, front
  agent, reference resolution, `sly_data` field allowlists), BYOK settings in
  `local storage (runtime BYOK profile)`, OpenAI-compatible chat completions with tool calls,
  internal-agent delegation, grounded `website_*` dispatch, confirmation
  dialog before `website_prepare_packet`, consent card before any peer
  fetch (deny = no fetch), peer manifest → exact network selection →
  validation → local execution with the caller's router, and execution
  limits (12 steps, 24 tool calls, depth 3, 120 s).
- **`docs/site-actions.js`** — the coordinator's grounded actions.
- **Peer desks** (`docs/peers/*` in this repo; own origins in production) —
  each publishes manifest + network + `rules.json` + page + site actions.
  Their agent answers from `website_get_bereavement_rules`, which builds the
  checklist deterministically from the published rules.
- **`tools/org-kit.mjs`** — generates a complete desk from one rules JSON.
- **`tools/validate.mjs`** — structural self-check of all published
  artifacts plus a secret scan. Not the official conformance checker.

## Data flow, one organisation

1. Family fills the form (or chats). Core minimises: categories only.
2. Consent card shows organisation origin + exact fields. Deny → stop, no
   fetch, audit receipt records the denial.
3. Allow → fetch peer `agent-manifest.json`, select the exact named network,
   fetch and validate its definition, run its front agent locally (model
   path) or fetch `rules.json` directly (deterministic demo).
4. Core builds the checklist from the organisation's rules; UI renders
   documents, order, deadlines, blocked states.
5. Packet only after a confirmation dialog; packet is downloaded/shown, not
   submitted. Identity details are entered later, only via the
   organisation's official channel.

## What the model can and cannot do

Can: phrase questions, choose which desk to propose asking, summarise a
checklist, explain minimisation. Cannot: change categories that leave the
page (consent payload is built by code from the minimised situation), invent
documents or steps (checklist is code-built and rendered from code), contact
an organisation without consent, prepare a packet without confirmation, or
see the visitor's key anywhere except the router request it already rides on.

## Deployment shape

Static files, $0 hosting. Coordinator and each desk need HTTPS and
`Access-Control-Allow-Origin: *` on manifest/network/rules so peer browsers
can read them. Production peer URLs are bound in `links.json`; demo desks in
this repo are folders served to the coordinator via three different free CDN origins, which proves the data model but not
cross-origin behaviour — that needs the multi-origin deployment and the
official checker against it.

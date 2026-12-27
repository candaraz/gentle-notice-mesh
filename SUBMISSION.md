# Devpost Submission Draft — GentleNotice Mesh

> Draft only — nothing is submitted. Video and final screenshots are still
> pending; every claim below is reproducible from the repository evidence.

## Title
GentleNotice Mesh — tell it once, gently

## Tagline
A privacy-preserving bereavement-admin mesh: a family describes its
situation once, in categories only, approves each organisation before any
contact, and receives a deterministic checklist from each organisation's
own agent.

## Inspiration
After a death, the bereaved must repeat the same painful story to the bank,
the phone company, the utility, the insurer — each asking for different
documents, in a different order, through a different channel. Government
"Tell Us Once" services solved this for the public sector in some
countries; private organisations are still a maze of separate desks. The
open agentic web makes a kinder shape possible: each organisation
publishes its own bereavement desk agent and its own rules, and the
family's assistant asks those desks — with explicit consent, and without
ever handing over names or document numbers.

## What it does
1. **Intake once, categories only.** Relationship, kinds of accounts,
   country, whether a will and a death certificate exist. Deterministic
   code strips personal data from free-text notes and discards the notes.
2. **Consent per organisation.** A consent card shows the destination
   origin and the complete payload — every field, nothing hidden. Deny
   means the desk is never contacted (proved: zero requests).
3. **Each desk answers for itself.** The desk's agent runs in the family's
   browser and calls its grounded action through a bridge on the desk's
   own origin. Deterministic code — never the model — builds the
   checklist: documents, conditions, dependencies, blocked states,
   relative deadlines, official channel.
4. **Preparation packet, not submission.** Only after human confirmation.
   Identity details are entered only on the organisation's own site or at
   its desk, never through the mesh.
5. **Audit trail.** Minimisation, consent decisions and packets are
   hash-chained receipts containing categories only.
6. **Organisation kit.** One rules JSON becomes a complete publishable
   desk (manifest, network, rules, page, bridge) any organisation can
   host on its own origin.

Demo organisations are fictional and clearly labelled; guidance is
generic and is not legal advice.

## How we built it
A static site with zero dependencies and no server. The published
`gentle_notice_mesh` network (MVP Profile 0.3: manifest, Neuro SAN
network JSON, links, closed peer policy, explicit `sly_data` allowlists,
grounded `website_*` actions, irreversible-action confirmation) runs in
the browser via the reference open-agentic-web runtime (Apache-2.0; the
minified LangChain bundle was removed after a static audit). A
deterministic core library, shared by the browser and the Node test
suite, does minimisation, consent payloads, checklists, packets and
receipts. The coordinator is on GitHub Pages; each of the three demo
desks is on its own Cloudflare Pages origin, so cross-origin consent,
network loading and the action bridge are exercised for real. Visitors
bring their own key (BYOK); a zero-key deterministic demo is labelled as
such and never pretends to be an agent.

## Technological Implementation
- **Conformance evidence:** the official checker, pinned to the audited
  commit, runs in GitHub Actions against the public deployment on every
  push: scripted-only **PASS** — all file checks plus page checks P1
  (page runs its network), P3 (grounded capability called), P4 (asks
  before irreversible action), P5 (asks before contacting a partner),
  P6 (visitor key goes only to the router). Honest limit: the
  real-model request is skipped in scripted mode and has not been run
  yet, so we do not claim a full conformance PASS.
- **Interoperability evidence:** production agent-to-agent proof for all
  three desks, desktop and mobile, with a clearly labelled scripted
  local model (a test double, not a real model): consent card with the
  complete payload, decline = zero peer requests, allow = cross-origin
  manifest/network load, peer agent in the caller's browser, grounded
  bridge action on the desk origin, readable checklist back — no raw
  JSON shown to the user.
- **Code decides, model explains:** documents, steps, deadlines and
  packets come only from deterministic code over each organisation's
  published rules; prompt-injection-like text in notes is flagged as
  data and never followed. 20/20 unit tests, structural validator,
  secret scan clean, restrictive CSP, no third-party scripts.

## Design
Built for someone reading under stress: quiet paper-like layout, no
decoration competing with the words, one decision at a time. The consent
card is a readable table of exactly what will be shared, not JSON.
Checklists show status in plain words ("obtain this first", "waiting for
the death certificate"), conditions and dependencies. Mobile-first,
keyboard-focus visible, honest labels everywhere: fictional demo
organisations, deterministic demo vs agent conversation, scripted-model
evidence vs real model.

## Potential Impact
Bereavement admin is a universal, high-friction, emotionally costly
process that no single organisation can fix alone — which is exactly why
it needs a mesh rather than another portal. Organisations keep their own
rules, data and identity verification; families keep their story. The
organisation kit lowers adoption to publishing one JSON on a static
host, and the deterministic core, consent pattern and receipt chain are
reusable for other life events (moving house, new baby, hospital
discharge) where the same tell-it-once shape applies.

## Quality of the Idea
The non-obvious part is not "an AI that helps with paperwork" — it is
that the rules genuinely live with each organisation and change
independently, so a portable agent network per organisation, contacted
only with consent and answering with category-only data, is the
structural answer. Minimisation is the product: the mesh is designed so
that names and document numbers cannot travel, the model cannot invent
requirements, and a packet can never become a silent submission.

## Challenges
Keeping the model out of every decision that matters; consent UX a
grieving person can actually read; proving cross-origin bridge calls on
free static hosting (several no-account hosts block bridge HTML — the
desks now run on three separate Cloudflare Pages origins); and labelling
every demo, scripted model and fictional organisation honestly.

## What we learned
Evidence beats features: a consent card that shows the complete payload,
a decline that provably sends nothing, and a checklist rendered in plain
words did more for trust than any additional capability. We also learned
to treat our own proof harness as a user surface — raw JSON in a chat
transcript is a design failure even when the underlying call succeeded.

## What's next
Run the checker's real-model request; more organisation categories
(insurance desk already generated by the kit as an example, digital
legacy, pension, government); localisation; a malicious-peer fixture
published as a reusable adversarial test for other agentic sites.

## Links
- Demo: https://candaraz.github.io/gentle-notice-mesh/
- Desks: https://gentle-notice-bank.pages.dev/ ·
  https://gentle-notice-telco.pages.dev/ ·
  https://gentle-notice-utility.pages.dev/
- Repository: https://github.com/candaraz/gentle-notice-mesh
- Evidence: `docs/evidence/` in the repository (checker CI output,
  agent-to-agent logs and screenshots, organisation-kit proof)
- Video (<2 min, participant's own explanation): TODO — storyboard in
  `docs/VIDEO-STORYBOARD.md`

Update 27 Dec 2026 (evening): per-desk field relevance (telco/utility never receive will status), a live adversarial peer fixture whose injection text is withheld with a visible warning, and an accessibility pass (contrast, 44px targets, keyboard focus, 200% zoom, reduced motion) are proven in docs/evidence/. The real-model workflow is prepared and secret-gated; it has not been run yet.

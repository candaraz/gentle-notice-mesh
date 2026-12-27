# Devpost Submission Draft — GentleNotice Mesh

> Draft. Public deployment and the official scripted conformance run are
> done (see Accomplishments); screenshots and video still pending. Nothing
> here is submitted yet.

## Title
GentleNotice Mesh — tell it once, gently

## Tagline
A privacy-preserving bereavement-admin mesh: families describe their
situation once in categories only, approve each organisation before contact,
and get a deterministic checklist from each organisation's own agent.

## Inspiration
After a death, the bereaved must repeat the same story to every bank, telco,
utility and insurer — each asking for different documents in a different
order. The open agentic web makes a kinder shape possible: each organisation
publishes its own bereavement desk agent and rules; the family's assistant
asks them, with consent, without ever handing over names or document numbers.

## What it does
- Intake once, categories only; deterministic code strips PII from notes.
- Consent card per organisation: origin + exact payload; deny = no contact.
- Each organisation's agent shares its published rules; code builds the
  checklist (documents, order, dependencies, relative deadlines).
- Preparation packet only after human confirmation; identity details are
  entered only on the organisation's own site/desk.
- Zero-key deterministic demo plus BYOK agent conversation (small model).
- Reusable organisation kit: publish a desk from one rules JSON.
- Hash-chained audit receipts for minimisation, consent and packets.

## How we built it
Static site, zero dependencies, reference open-agentic-web browser runtime
(Apache-2.0, minified LangChain bundle removed) for the MVP Profile 0.3
data model (manifest, Neuro SAN network JSON, links, closed peer policy,
explicit sly_data allowlists, grounded website_* actions, irreversible-action
confirmation). Deterministic core library shared by browser and Node tests.
Coordinator on GitHub Pages; each demo desk on its own Cloudflare Pages
origin.

## Challenges
Keeping the model out of every decision that matters; consent UX that a
grieving person can actually read; honest demo labelling.

## Accomplishments
- Live multi-origin deployment: coordinator plus three desk origins.
- Official conformance checker (pinned commit a5efcf5) in GitHub Actions
  against the public deployment: scripted-only PASS, all file checks and
  page checks P1/P3/P4/P5/P6 pass. Real-model request skipped in scripted
  mode and not yet run — no full PASS claimed.
- Production agent-to-agent proof with a scripted local model (labelled):
  consent gate, decline = zero peer requests, allow = cross-origin peer
  network load, peer grounded bridge action, deterministic checklist back.

## What we learned
TODO.

## What's next
Multi-origin deployment of desks, more organisation categories (insurance,
digital legacy, pension, government), localisation.

## Links
- Demo: https://candaraz.github.io/gentle-notice-mesh/
- Desks: https://gentle-notice-bank.pages.dev/ ·
  https://gentle-notice-telco.pages.dev/ ·
  https://gentle-notice-utility.pages.dev/
- Repository: https://github.com/candaraz/gentle-notice-mesh
- Video (<2 min, participant explanation): TODO

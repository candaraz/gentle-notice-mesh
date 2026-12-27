# Devpost Submission Draft — GentleNotice Mesh

> Draft skeleton. Final text, screenshots, video and links are completed
> after public deployment and the official conformance run. Nothing here is
> submitted yet.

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
Static site, zero dependencies, our own browser runtime for the MVP Profile
0.3 data model (manifest, Neuro SAN network JSON, links, closed peer policy,
explicit sly_data allowlists, grounded website_* actions, irreversible-action
confirmation). Deterministic core library shared by browser and Node tests.

## Challenges
Keeping the model out of every decision that matters; consent UX that a
grieving person can actually read; honest demo labelling.

## Accomplishments
TODO after deployment + official checker run (report exact result, including
whether the real-model request ran).

## What we learned
TODO.

## What's next
Multi-origin deployment of desks, more organisation categories (insurance,
digital legacy, pension, government), localisation.

## Links
- Demo: TODO (public URL)
- Repository: TODO
- Video (<2 min, participant explanation): TODO

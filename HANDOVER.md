# HANDOVER — GentleNotice Mesh vertical slice

Date: 27 Dec 2026. Status: prototype built and locally tested. Not deployed,
no GitHub repo created/pushed, nothing registered or submitted. Cost: $0.

## What exists

- `docs/` — deploy root (GitHub Pages-ready): page, styles, app, our runtime,
  manifest, `gentle_notice_mesh.network.json`, `links.json`, `.nojekyll`,
  `.well-known/nsdeploy.json`, deterministic core in `docs/lib/`.
- `docs/peers/{bank,telco,utility}/` — fictional demo desks, each with own
  manifest/network/rules/page/site-actions, labelled demo.
- `tools/org-kit.mjs` — organisation kit (rules JSON → publishable desk).
- `tools/validate.mjs` — structural self-check + secret scan.
- `tests/` — 15 node:test tests, all passing at handover.
- `examples/org.example.json` — example insurer desk input for the kit.
- README, LICENSE (MIT), SUBMISSION.md draft, `docs/ARCHITECTURE.md`,
  `docs/THREAT-MODEL.md`.

## Run / verify

```sh
cd docs && python3 -m http.server 8080   # http://localhost:8080/
node --test
node tools/validate.mjs docs
node tools/org-kit.mjs examples/org.example.json /tmp/insurance-desk --core docs/lib/gentle-notice-core.js
```

## Decisions

- Concept pivot from lost-and-found (already live by competitors) to
  bereavement admin per `../research/CONCEPT-SELECTION.md`.
- Code decides, model explains: minimisation, consent payload, checklist and
  packet are deterministic; zero-key demo labelled honestly.
- Categories only; notes scanned then discarded; identity details never in
  the mesh. Packet = preparation, not submission. Not legal advice.
- Official repo code/runtime/checker not run or copied (execution-risk flag);
  spec and conformance README read as text only. All code here is ours.

## Known gaps vs MVP Profile 0.3 / Stage 1 checker

- Official conformance checker not run; no PASS claimed. Needs public HTTPS
  deployment first (CORS `Access-Control-Allow-Origin: *` on manifest /
  network / links, page check in headless Chrome, one real-model request).
- Demo desks are folders served to the coordinator via three different free CDN origins; production multi-origin deployment
  (separate free hosts per desk) still to do — cross-origin consent/CORS not
  yet proven live. Consent card shows production origin; localhost reads
  relative peer folders.
- Chat-path checklist rendering depends on the peer agent calling
  `website_get_bereavement_rules`; deterministic demo path always renders.
- No MCP capability (grounding is via website_* site actions, which Stage 1
  accepts); no coded-tool bundle; no CRUSE.
- Name availability ("GentleNotice Mesh") not yet checked on Devpost/web.
- Screenshots, video (<2 min, Han's own voice), final Devpost text pending.

## Next steps (need Han approval where noted)

1. Approve public GitHub repo creation + push (candaraz) and hosting choice.
2. Deploy coordinator + desks on separate origins; verify CORS headers live.
3. Run official conformance checker against the public deployment (only
   after the execution-risk decision/audit), fix findings, report exact
   result including real-model request status.
4. Browser E2E + adversarial peer fixture; screenshots; video storyboard.
5. Final submission only with Han's explicit approval.

## Update 27 Dec 2026 (GO from Han)

- Renamed AfterLoss Mesh -> GentleNotice Mesh: "AfterLoss" is a live UK
  bereavement platform with a registered UK trademark and another Devpost
  estate project. Exact "GentleNotice" searches found no similar product;
  not a trademark clearance.
- Reference runtime integrated (main + 3 desks) after static audit;
  minified LangChain bundle replaced with fail-closed stub,
  langchain-runner.mjs removed; LICENSE.txt/README retained. Our earlier
  hand-written runtime was deleted — the reference runtime's consent cards,
  irreversible confirmation, BYOK panel and action bridge are exactly what
  the Stage 1 page check exercises.
- Partner desks are URLs in the front agent's tools (not link_slots),
  served from jsDelivr / Statically / githack origins; allowed_peers lists
  those three origins; peer_policy closed.
- Secret scan (tree + git history) clean before first push.

## Deployment + checker (27 Dec 2026)

- Repo: https://github.com/candaraz/gentle-notice-mesh (public, main)
- Demo: https://candaraz.github.io/gentle-notice-mesh/ (GitHub Pages, docs/)
- Desk origins: bank jsDelivr, telco Statically, utility
  raw.githubusercontent — all ACAO:* verified with Origin header.
- CDNs serve HTML as text/plain, so desk action bridges cannot run from
  CDN origins; desk manifests omit `actions.bridge` (bridge files remain
  for real hosting), desk agents embed published rules, and the
  coordinator records deterministic checklists via consent-gated
  `website_fetch_checklist`. A real multi-origin host with HTML (e.g.
  connecting Vercel) is Han's manual step if wanted.
- Interop proof (real Chrome, live site): deny = 0 peer requests;
  allow = 3 CDN rules fetches 200 + 3 checklists + verified audit chain.
  `docs/evidence/interop-log.txt`, `interop-allow.png`.
- Official checker in bubblewrap (user/pid/uts/ipc namespaces, read-only
  binds, tmpfs HOME/TMP, env -i, no credentials): isolation proof in
  `docs/evidence/checker-isolation-proof.txt`. Files-only local: files
  meet Stage 1 criteria. Files-only public: S1 FAIL (sandbox cannot reach
  internet; VM egress proxy credentials not passed in). Scripted-only
  local: page check stopped, Chrome SIGTRAP in user namespace on this VM.
  Real-model check NOT run (needs Han's separate approval).
- Next: page-check from a reachable network / Han connecting a free host
  for desks; screenshots; video storyboard; Devpost draft polish.
  No final submission without Han.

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

## Sprint 27 Dec 2026 (hosting + agent-to-agent + checker)

- Desk origins now bank=raw.githack.com, telco=rawcdn.githack.com,
  utility=esm.sh, pinned to commit 7a1870e (short pin: long pins made
  partner tool names collide after runtime truncation). All serve
  HTML/JS/JSON with correct content types + ACAO:* by curl, and desk
  manifests again declare `actions.bridge`.
- BUT in a real browser the bridge still cannot run from those origins:
  both githack hosts serve an interstitial warning page for HTML
  navigation/iframe (ads + "One more step"), and esm.sh sends
  `Content-Security-Policy: sandbox`, which blocks bridge scripts.
  jsDelivr/Statically/raw.githubusercontent serve HTML as text/plain;
  gitcdn.link serves everything as text/html with no CORS. No-account
  HTML hosting for the bridge is therefore exhausted as far as tested.
- Two real bugs found and fixed by the agent-to-agent proof:
  desk action `availability: "shared"` is invalid (runtime requires
  "bridge") — the bridge died with "Invalid action policy" everywhere,
  including org-kit output; and the coordinator CSP blocked loopback
  BYOK routers (local models) — connect-src now allows 127.0.0.1/localhost.
- Agent-to-agent proof (`tools/agent-to-agent-proof.mjs`, scripted LOCAL
  model labelled as such, real runtime): with desks on three separate
  loopback origins (LOCAL_DESKS=1) the full flow passes — consent card,
  0 peer requests before decision, peer manifest/network/links fetched
  cross-origin after Allow, peer agent runs in caller browser, calls
  grounded `website_get_bereavement_rules` through the bridge iframe,
  deterministic checklist returns to the guide; Decline = 0 peer
  requests. Evidence: docs/evidence/agent-to-agent-{allow,decline}.log,
  agent-to-agent-allow.png. Production-origin bridge remains blocked
  by the hosting issue above.
- Checker: local bubblewrap isolation cannot run Chrome on this VM
  (AppArmor userns restriction, NoNewPrivs+seccomp, no systemd bus,
  egress proxy credentials must not enter the sandbox). Added
  .github/workflows/conformance.yml: official checker pinned to audited
  commit a5efcf5 in an isolated GitHub Actions VM, files-only then
  scripted-only against the public deployment, no API key, output as
  artifact. Real-model check still requires Han's separate approval.

## Manual step for Han (Android, ~5 minutes): real desk hosting

Goal: three desk origins that serve HTML properly. Easiest: Cloudflare
Pages (free, connect GitHub). Repeat per desk (bank/telco/utility) or
once and tell Muse the project name pattern:
1. Open dash.cloudflare.com in the phone browser, sign in / create free
   account (never share password or codes in chat).
2. Workers & Pages -> Create -> Pages -> Connect to Git -> GitHub ->
   authorize -> pick candaraz/gentle-notice-mesh.
3. Project name: gentle-notice-bank (then -telco, -utility).
   Production branch: main. Build command: (empty).
   Build output directory: docs/peers/bank (then telco / utility).
4. Save and Deploy. Note the *.pages.dev URL for each desk and send
   the three URLs to Muse; links/allowed_peers/CSP updates, bridge
   verification and checker re-run are then automatic.
Note: desk site-actions import ../../lib/gentle-notice-core.js, which is
outside docs/peers/<desk>; if Pages output is only that folder the import
breaks. Safer output directory: docs (whole site) with project names
above; desk URL then is https://<project>.pages.dev/peers/bank/bank_desk.
Muse will verify whichever layout is deployed.

## Update 27 Dec 2026 (Cloudflare Pages desks + production proof)

- Han created three Cloudflare Pages projects from this repo (output
  `docs`, GitHub access limited to this repo): gentle-notice-bank,
  gentle-notice-telco, gentle-notice-utility .pages.dev. Peer URLs,
  links.json, allowed_peers and coordinator CSP frame-src rewired from
  the CDN origins to these; desk bridge stays `./bridge/action-bridge.html`
  on each desk origin; partner tool names are distinct
  (peers_bank_bank_desk / peers_telco_telco_desk /
  peers_utility_utility_desk).
- Official checker scripted-only PASS in GitHub Actions against the
  public deployment (all file checks + P1/P3/P4/P5/P6). Real-model check
  NOT run (Han's separate approval); no full PASS claimed.
- Production agent-to-agent proof (`PRODUCTION=1 node
  tools/agent-to-agent-proof.mjs allow|decline`, scripted LOCAL model
  labelled as such): consent card naming gentle-notice-bank.pages.dev,
  0 peer requests before decision and after Decline; after Allow the
  bank manifest/network/links fetched cross-origin, peer agent ran in
  the caller browser, called grounded `website_get_bereavement_rules`
  through the bridge iframe on the desk origin (status succeeded),
  deterministic checklist returned. Evidence:
  docs/evidence/agent-to-agent-production-{allow,decline}.log + .png.
  Verified at desktop 1280x900 and mobile 390x844 viewports; assistant
  status reads "Assistant connected to this page." (initial copy no
  longer pre-announces a load failure).
- Tests 18/18, structural validator PASS, secret scan clean. Cost $0.
- Remaining: real-model check (separate approval), screenshots, video
  (<2 min, Han's own voice), Devpost draft polish, final submission only
  with Han's explicit approval.

## Refinement 27 Dec 2026 (evening)

- No raw JSON in any user surface: consent payload, minimised situation,
  packet and audit trail render as readable tables/lists; checklist shows
  plain-word status, conditions, dependencies and relative deadlines.
  Scripted-model evidence replies format checklists as text and are labelled
  "SCRIPTED LOCAL MODEL (test double, NOT a real model)".
- Consent completeness: deterministic consent card lists all six category
  fields + origin + summary; agent partner request format fixed in the guide
  instructions to all six fields under 140 chars so the runtime consent card
  shows the complete payload untruncated (asserted in proof).
- E2E production matrix PASS 12/12: bank/telco/utility x desktop/mobile x
  allow/decline (`docs/evidence/agent-to-agent-production-<desk>-<vp>-<mode>.log`).
- Organisation kit proof PASS (`tools/org-kit-proof.mjs`, ~9 s): fictional
  Example Insurance desk generated from examples/org.example.json, separate
  origin, CORS, consent, bridge grounded action, readable checklist. Kit bugs
  fixed: rules-view.js quoting/XSS escaping, desk CSP loopback router.
  Generated desk committed at examples/insurance-desk/. Not external adoption.
- Screenshots desktop+mobile in docs/evidence/screenshots/ (live demo,
  deterministic flow). Storyboard docs/VIDEO-STORYBOARD.md (Han's own voice).
- Tests 20/20. Real-model check still NOT run (separate approval + $0 route
  research reported to Han). No freeze, no submission.

## Adversarial + accessibility + field relevance (27 Dec 2026, Han GO)

- Per-desk field relevance in core (`DESK_FIELD_POLICY`): bank receives six
  fields (its rules branch on will/heirs); telco/utility receive five — will
  status withheld, categories names only the desk's own category. Consent
  card lists withheld fields; guide instructions and proof assertions updated.
- Adversarial peer fixture LIVE-proven: fictional desk
  (examples/adversarial-desk/) with injection/harvesting/cycle rules;
  sanitizeOrgRules withholds instruction-like text with a visible warning,
  checklist unchanged in structure, no identity data in DOM/requests.
  Evidence docs/evidence/adversarial-*; tests 23/23.
- Accessibility: contrast all text pairs >=4.5:1 (muted/blocked/focus
  darkened), targets >=44px, skip link, focus trap + return focus in modal,
  200% zoom no horizontal overflow, prefers-reduced-motion. Proof
  tools/accessibility-proof.mjs + docs/evidence/accessibility.log.
  Full screen-reader pass UNKNOWN (not claimed).
- Consent modal Android: sticky footer actions, 52px buttons, bottom sheet
  on mobile, safe-area padding; proven reachable at 390x844 in adversarial
  proof screenshot.
- Video: docs/VIDEO-STORYBOARD.md rewritten simple + docs/VIDEO-SCRIPT.md
  big-text script for Han to read from the phone. Not recorded/uploaded.
- Real-model: .github/workflows/real-model-check.yml prepared (manual
  dispatch, secret-gated, clean skip without secret; Otari priority vs
  production, Groq free-tier staging fallback). Groq $0 re-verified from
  official docs 27 Dec 2026 (Developer upgrade needs payment method;
  gpt-oss-120b free 10/100/8K/200K). No secret exists yet (gh secret list
  empty); NOT executed. Han manual step: check Otari voucher, else create
  Groq free account + project key and save as GitHub Actions secret.

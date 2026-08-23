# Progress

## 2026-08-23

- Started implementation of the v0.1.1 image-to-question locking workflow.
- Read mechanical-drawing-import and planning-with-files instructions.
- Requested and received write permission for the v0.1.1 project.
- Confirmed the current matcher sends all candidates to the vision model and that Coze is not part of image matching.
- Confirmed several repeated-shape pairs in the imported catalog; the later entries are now retained as the standard versions.
- Baseline decision: filter recognition candidates by the source exercise's declared view pair, then surface selectable candidates when the model cannot decide.
- Scope expanded after user testing: Q005 images were also recognized as Q006, so the workflow must treat every single-model match as provisional rather than only handling Q005/Q014.
- Architecture adjustment: image parsing/feature extraction must precede question retrieval; the current candidate-confirmation change is a safety layer, not the final recognition engine.
- Implemented the structured image-analysis stage in `server/imageFeatureParser.ts`: the vision call now returns controlled shape/line/centerline/slot tokens without a question ID.
- The match endpoint feeds those features into deterministic catalog re-ranking and then a second, constrained vision review. Parser failure falls back safely; service failure is not hidden by a second timeout.
- Replaced generic `scene.v1` descriptions for Q013–Q021 with geometry-specific retrieval signatures, including the V-slot/cutout, pyramid, cylinder/cone/sphere/half-ring/revolved/tilted-cylinder distinctions.
- Candidate fallback expanded to eight options so near matches such as Q005/Q006 remain visible for manual confirmation.
- Verification: 17 test files / 61 tests passed, `npm run typecheck` passed, and `npm run build` passed (existing large-bundle warning only).
- Tightened confirmation policy per review: high-confidence unique matches now open directly; medium/low-confidence or ambiguous matches alone surface confirmation, capped at three candidates. Verification now passes with 62 tests.
- Regression revealed the source-view filter was too strict: it treated the uploaded pair as the exercise's `given_views`, which excluded Q005 for front+left and top+left uploads. Removed that hard exclusion; arbitrary two-view uploads now remain eligible and are matched by per-view geometry.
- Corrected Q014 catalog signatures to match its actual files (front rectangle + hidden horizontal line, left V-notch + centerline), and changed retrieval ranking to compare each parsed feature with the corresponding declared view. Retrieval now narrows to the top 10 only when parsing succeeds.
- Added Q005 front+left and top+left regression cases; full verification passes with 63 tests, typecheck, and build.
- Replaced the stale v0.0.5 README with v0.1.1 documentation covering the two-stage matcher, arbitrary two-view uploads, candidate-confirmation policy, Q005/Q014 distinction, current commands, directories, and known limitations.
- Diagnosed the long-running recognition report: the matcher performs two serial vision requests (up to 60 seconds each), while the frontend had no total timeout; the dev log also showed a stale duplicate server repeatedly failing with `EADDRINUSE` on port 3001. Added a 100-second frontend timeout and restarted the verified port owner with the current server.
- Verification after the timeout change: 63 tests passed, typecheck passed, and `/api/health` returned the configured Qwen vision service.
- Fixed the development-server failure mode by changing `dev:server` from `tsx watch` to a stable single-process `tsx server/index.ts`; the current server was restarted and `/api/health` is responding again.
- Follow-up diagnosis confirmed the user's upload error was backend-down, not image recognition: Vite logged `ECONNREFUSED` for `/api/uploads/question-image`, `/api/questions/match`, and `/api/health`. Relaunched the stable server as a background process; port 3001 health check now returns 200 with Qwen vision configured.
- The first background wrapper still exited, so the server is now launched directly through `node` + `tsx` with `server-runtime.log`/`server-runtime-error.log`; it remained listening after a 10-second check. A PNG upload smoke test returned HTTP 201. Runtime logs are ignored by `.gitignore`.
- Root-cause fix: the image-feature parser previously rethrew `QwenError` outside the route's main try/catch; a DashScope `fetch failed` therefore crashed Express. It now logs the parser failure, lets the matching stage return a controlled 502, and keeps the upload service alive. A probe returned 502 while `/api/health` stayed 200, confirming the process no longer crashes.
- Removed old Q003, Q004, Q005, Q007 and Q008 from the active catalog, retained the later duplicate-shape entries, and renumbered the remaining 16 questions sequentially as Q001–Q016. Frontend data IDs, server matching IDs, tests and README were synchronized.

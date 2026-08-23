# Findings

## Existing matching architecture

- `server/index.ts` receives two uploaded image IDs and declared view names, then sends every candidate in `questionMatchCatalog` to `visionCompletion`.
- `server/qwenClient.ts` defaults to `qwen-vl-max`, with temperature `0.1` and a single JSON result.
- Coze is used by the tutor/chat endpoints, not the image matcher.
- The frontend opens the returned question whenever the response is `matched` and confidence is not `low`.
- The current `isTwoViewPairSupported` check is a geometric-solvability check after matching, not a source-candidate filter.

## Repeated-shape entries

- Q005 front is a V-slot outline; Q005 left is a rectangle with a hidden horizontal line.
- Q014 front is a rectangle with a hidden horizontal line; Q014 left is a V-slot outline plus a centerline.
- Therefore Q014 front+left is visually close to Q005 front+top after view-role swap/rotation.
- The later catalog entries are retained as the standard versions; old Q003, Q004, Q005, Q007 and Q008 are removed from the active catalog.
- The remaining questions are renumbered sequentially as Q001–Q016 so the page list and recognition IDs stay aligned.

## Broader instability report

- The user also observed a Q005 image pair being recognized as Q006.
- This confirms the failure mode is not limited to one geometric collision: a single model-selected ID is unsafe as the final lock decision.
- The workflow therefore needs a human-confirmable candidate stage and should not auto-open solely from one `matched` response.

## Exercise-set-2 catalog weakness

- Q013-Q021 currently share generic `scene.v1` structure summaries and generic per-view signatures in the server match catalog.
- The model therefore has little textual evidence to distinguish those questions.

## View-pair regression correction

- Uploaded images may be any two of front/top/left; they are not limited to the original exercise's `given_views`.
- The former hard filter incorrectly removed Q005 for front+left and top+left uploads, causing false Q014/Q017 matches.
- Candidate retrieval now keeps the full catalog, compares parsed features against the declared view's own signature, and only narrows the vision-review prompt after successful parsing.
- Q014's server signatures now reflect the supplied geometry: front rectangle + hidden horizontal line, left V-notch + centerline.

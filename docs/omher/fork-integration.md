# omher fork integration — 2027-01-01

`integration/omher` tracks the desktop build independently of the fork's `main` and the upstream release channel. The [PR manifest](fork-pr-manifest.json) records exact source, upstream and port revisions. The build uses `11e071cec` (app tree `95c6234a3ffb6878f70cdf943651c1fe612ca0f5`); the accompanying documentation does not change that tree.

## What to keep when refreshing

- Upstream `b5405a729` includes the original heads and merges for #4134 (reconnect), #4312 and #4313 (live GenUI cards and local rendering), #4330 (composer highlighting), #4352 (chat-switch cleanup) and #4395 (template readiness).
- Reply buttons originated in #4310, carried through #4324, with thread Reply restored in `7fb7b1cdc`. #4361 was closed, not merged as submitted. Upstream carried the selection work as `051f30c38` and integrated it with #4352 in `45d04d14a`. `SelectionQuote.tsx` and its CSS match the original head; do not replay it over the newer thread safeguards. A selected excerpt stays separate from the draft.
- `c81de6104` ports historical Squad cards; `2fb47556c` adds streaming previews. The card, parser and CSS match the two-step release repair. The local Bot Chat scope passes separately from GenUI, including the live writing row. Provisional cards make no task reads. Explicit boards stay authoritative; historical references can resolve on another board without changing the selected board. The mixed-card regression checks both renderers in one reply.
- `11e071cec` carries validated Obsidian note activation. Only user-activated note navigation is eligible; the renderer and native opener independently check the shared cases. Write actions remain inert.

## Build and checks

From `apps/omher` with the frozen pnpm lockfile:

- `pnpm typecheck`, `pnpm protocol:schema` and `pnpm test --maxWorkers=6 --minWorkers=1`: 5,415 passed, 3 skipped. The release renderer regression first failed four cases on upstream; only the two streaming cases still failed after the historical port.
- `pnpm exec playwright test 'e2e/(squad-task|message-reply|genui|links|reconnect-truth|mention|lead)\.spec\.ts$'`: 38 passed against isolated Vite and mock bridge ports. This checks UI interactions, not native production state.
- Python 3.12 bridge discovery: 1,972 tests, 12 skipped, two positive desktop background-task tests rejected the delegated environment on both base and integration. With desktop context simulated only in those two FakeGateway fixtures, 1,960 passed and 12 skipped. An intermediate run also saw a transient Git maintenance lock; the folder suite passed on rerun. No runtime guard changed. Seven targeted reply bridge tests passed unmodified.
- From the repository root, `PYTHONPATH=src:tests uv run -q --python 3.12 python -m unittest tests.test_omher_boundary`: 419 passed. From `src-tauri`, `cargo test --locked --release --target aarch64-apple-darwin --lib obsidian_uri::tests::note_navigation_policy`: one passed.
- `pnpm tauri build --target aarch64-apple-darwin --bundles app --config '{"bundle":{"createUpdaterArtifacts":false}}'` built the local 1.4.0 arm64 app. Strict deep signature verification passed; ad hoc, not notarized. The executable contains the desktop asset name `index-CnYm2III.js`. Rebuild and relaunch to change embedded web assets. Do not infer activation from the version string or bundle replacement.

On future updates compare `git rev-parse HEAD:apps/omher` with the manifest, check ancestry and carried features, then rerun these tests and refresh the manifest. No upstream merge, release, hosted CI result, cross-platform validation or production UI acceptance is claimed.

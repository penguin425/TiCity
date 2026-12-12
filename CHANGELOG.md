# Changelog

All notable TiCity changes are documented here. The inherited PGSimCity
history remains available in Git before the TiCity derivation baseline
recorded in `NOTICE`.

## [Unreleased]

## [0.16.0] — 2026-12-12

- Move, resize and minimize City panels with a mouse, touch or keyboard.
  Restore a panel by name, or hide all panels to see the city on its own.
- Remember panel positions, sizes and minimized states in the browser.
  Keep panels within the viewport when it changes and offer a layout reset.
- Keep movement keys, lab details and trace controls accessible on small
  screens. The simulation and model 10 are unchanged.

## [0.15.1] — 2026-12-12

- Shorten the English and Japanese READMEs and link all three views to
  the same TiKV leader election. Clarify how to run the release archive
  and the source checkout. Application behavior and model 10 are unchanged.

## [0.15.0] — 2026-12-12

- Move to `tidb-v8.5-model-10`. Diagnose now shows the selected event's
  topology, transaction activity and GC state. Machine links follow each step.
- Keep TiFlash's 57 event IDs in order, join each ReadIndex with its learner
  apply and correct causal prerequisites in Lock, Protocol and GC labs.
  Compact writes resolve a live leader before showing successful requests.
- Restore City after back/forward navigation. Keep controls synchronized
  across scenarios, playback changes and resets. Reject edits over 64 KiB
  in UTF-8 and keep Workbench receipts out of cross-page links.
- Bind the development server to loopback and apply a production content
  security policy to all three pages. Fail offline checks on search errors.
- Route representative keys by range. Let background writes split Regions
  and feed eligible learners. Bound version queues, measure pending age,
  respect GC retention and remove fixed-step drift on long updates.
- Reuse Machine timeline elements, skip unchanged projections and shadow
  invalidations, release selection references and reduce render-target memory.
  Leave time for native keyboard scrolling when software rendering is slow.
- Extract the TiFlash trace builder, diagnostic projections, control schema
  and version queues. Record read policy and latency in privacy-safe metadata.

## [0.14.1] — 2026-12-12

- Update Vite to 7.3.8 and Vitest including its mocker to 4.1.12.
- Refresh the development lockfile including nanoid 3.3.20 and source-map-js
  1.3.0 to resolve the five packages flagged by npm audit. The Three.js
  runtime and educational model remain unchanged.

## [0.14.0] — 2026-10-07

- Add a bilingual City dashboard inspired by PGSimCity's compact metric strip.
  Show background statement/commit/Raft-entry rates, healthy Regions, GC backlog
  and TiFlash model lag, with bounded model-time sparklines.
- Derive rates from observed model-counter changes over up to five model seconds;
  exclude synchronous trace jumps and never invent latency or WAL measurements.
  Freeze history during pause and clear it on isolated scenarios and reset.
- Keep Fresh/Classic and day/night styling, accessible explanatory controls,
  remembered visibility, and scrollable mobile metrics. Reserve measured space
  around navigation, lab panels, movement controls and local building labels.
- Include the dashboard guide and reviewed captures in the static archive.
  The deterministic educational model remains `tidb-v8.5-model-9`.

## [0.13.0] — 2026-10-06

- Add TiDB Fresh: white architecture, aqua/mint campus surfaces and the official
  TiDB red accent. Retain the existing Classic palette and independent day/night
  lighting, with shared settings across City, Machine and Diagnose.
- Keep palette switching in place, without replacing the WebGL context,
  materials, textures, model state or an active immutable trace. Preserve
  transaction 2PC and Raft semantic colours and the existing graphics budgets.
- Persist visual settings safely and preserve explicit shared URL choices after
  selecting a different palette or time of day, including restricted storage.
- Keep the palette selector visible on mobile, retain keyboard focus during
  trace navigation, and verify readable Fresh panels in both languages. Avoid
  mobile toolbar/lab overlap, make the Transaction Lab keyboard-scrollable,
  and keep movement shortcuts out of focused interface regions.
- The deterministic educational model remains `tidb-v8.5-model-9`.

## [0.12.0] — 2026-10-05

- Refine the pinned TiDB 8.5 teaching model as `tidb-v8.5-model-9`, with
  independent tests of legal interleavings, failure boundaries and live state
  continuity after guided scenarios.
- Validate SQL comments, projections, assignments, clauses, demo schema and
  primary-key literal types. Preserve clustered key-prefix range scans and
  residual Selection; label KV writes separately from coprocessor reads.
- Require a voter quorum before split admin apply and fresh compact TiFlash
  ReadIndex gates. Recover background writes through leader election without
  reviving unavailable Stores or replaying a previous detailed fixture.
- Distinguish Raft voting term, last-log term, proposal, persistence and apply;
  accumulate independent ACKs and permit PD observation before leader apply.
- Derive GC filtering and cleanup from complete logical chains, protect every
  retained MVCC snapshot, enforce one filter pass per round and preserve
  DEFAULT CF cleanup and separate GcKeys marker deletion.
- Validate protocol timestamp floors and inclusive optimization bounds, MVCC
  scan gates, MPP task placement and tunnels. Return the first MPP chunk while
  another root stream remains pending; keep replication independent of query
  waits and distinguish causal edges from display fences.
- Add a bilingual, keyboard-accessible shared inspector on City, Machine and
  Diagnose for causal navigation, critical/background paths, implementation
  references and explicit model scope.
- Give raised TiKV decks supported service stairs and correctly sized cooling
  machinery, seat SQL roof plants on their terraces, and complete TiFlash
  supports, service galleries and front entry. Preserve selectable Regions
  and the existing rendering budgets.
- Publish the refinement evidence and refreshed graphics in the static archive.
- Count complete rendered presentation frames during verification, independently
  of the multiple WebGL passes submitted by postprocessing.

## [0.11.0] — 2026-10-05

- Correct eight source-audited flow families against the pinned TiDB v8.5.0,
  client-go, TiKV, raft-rs, PD and TiFlash implementations; advance the
  deterministic replay contract to `tidb-v8.5-model-8`.
- Separate live Raft voters from current log progress, allow an up-to-date
  candidate to receive lagging voters' votes, and gate follower reads on
  quorum-confirmed ReadIndex and local apply readiness.
- Reject negated key predicates, comma joins and window expressions outside
  the conservative SQL subset. Distinguish scalar from grouped aggregation
  in model plans, replay metadata and detailed MPP scenario selection.
- Separate SQL data routes, PD timestamp/metadata control, transaction commit
  and Raft replication in the bilingual workbench. Identify automatic
  threshold splits as TiKV-initiated and separate PD observation from the
  current-term apply gate.
- Prepare optimization timestamp floors before Region batching, preserve
  latestTS on an optimization-enabled fixture that ultimately uses 2PC, and
  derive compact 1PC/Async timestamps from modeled TiKV responses rather than
  assigning PD timestamps as their results.
- Plan MPP tunnels before dispatch and register them during TiFlash task
  preparation. Dispatch compact MPP tasks before their learner read gates.
- Keep the latest eligible Delete marker during the first Compaction Filter
  pass and show its later GC-key cleanup separately. Align coordinator,
  visibility, compaction and cleanup explanations across all three pages.
- Add the source audit, deterministic regression coverage and an offline
  reproduction tool; include the audit in the downloadable release archive.
- Rework the campus massing around three raised TiKV rack decks with open
  service floors, braced supports and visible cooling machinery; preserve
  Region selection, role markers and the deterministic educational model.
- Give the SQL buildings rectangular proportions, offset upper floors and
  mechanical roofs, add a PD clock dial, lower the perimeter scenery, and
  use a lower establishing camera to make the architectural depth readable.

## [0.10.2] — 2026-10-05

- Require Node.js 26 or later for local development and update CI, GitHub Pages,
  and release workflows to Node.js 26.
- Explicitly approve the locked esbuild 0.28.1 install script for newer npm
  versions while preserving existing dependency resolutions.
- Update bilingual development requirements. The deterministic educational
  model remains `tidb-v8.5-model-7`.

## [0.10.1] — 2026-09-07

- Make daytime data/control routes readable with theme-appropriate blending,
  and replace indoor studio reflections with cached, locally generated outdoor
  day/night radiance that keeps glass, metal and Region racks legible.
- Add world-scale architectural panel, grain and roughness maps plus roof-plant
  details without adding scene drawables or changing the campus topology.
- Localize component selection, trace events, playback/control choices and
  accessibility labels; keep the model-disclosure text and mobile return links.
- Match displayed Region IDs to the model, synchronize locale and theme controls,
  and retain protocol-, GC-round- and replica-specific details in translated traces.
- Centralize scenery geography in `world/layout.ts` while preserving the
  existing road, garden, tree, lamp and skyline coordinates.
- Refresh the graphics reference captures and add localization, reflection and
  high-DPI browser coverage. The deterministic model remains `tidb-v8.5-model-7`;
  the withdrawn experimental City view remains excluded.

## [0.10.0] — 2026-09-07

- Rebuild the campus graphics with layered architecture, visible Region racks,
  landscaped streets, restrained night lighting and a portrait overview.
- Fix missing vertex colours and submerged status lights; give leaders and
  unavailable voters distinct roof markers and keep hotspot selection aligned.
- Extract shared geometry, instanced rack projection, environment dressing,
  label layout, lab projection and rendering lifecycles from the large factories.
- Share and batch static geometry, cache shadows, add local reflection lighting
  and multisampled night output, and release rendering resources explicitly.
- Add dimension-aware bevels, dense glass facades, roof plant, cabinet doors,
  layered gardens and locally textured stone/asphalt/timber surfaces.
- Add desktop depth-based contact shading, 4096px shadows and 2× high-DPI output;
  retain the compact direct-render path and frame the campus with a longer lens.
- Keep motion preferences, bilingual district labels and touch controls usable;
  add graphical regression checks and reproducible day/night/detail captures.
- Give queued input a short processing window after exceptionally slow frames,
  verify actual rendered frames and stop/restart behavior, and shard full-quality
  browser checks across independent CI runners.
- Keep the educational overview and its data-flow presentation as the default;
  exclude the experimental decorative City view from this release.
- Include the graphics documentation and reference captures in the downloadable
  static archive. The deterministic model remains `tidb-v8.5-model-7`.

## [0.9.0] — 2026-07-31

- Complete the model-7 TiFlash/MPP Lab vertical slice across exact-event City,
  Machine, and Diagnose, with every surface reading the same selected snapshot
  from one deterministic 56-event immutable receipt.
- Replace query-driven node-global `resolved_ts` catch-up with per-Region
  safe-ts or ReadIndex/applied-index gates and keep persistent learner
  replication separate from ephemeral MPP Exchange data.
- Keep `AVAILABLE`/`PROGRESS` provisioning separate from snapshot readiness
  and present one scheduled learner replica per selected query Region rather
  than claiming a complete table or Store replica inventory.
- Pin the TiDB, TiKV, TiFlash, TiFlash proxy, client-go, and PD v8.5.0 source
  profile while labeling topology, indexes, counts, timing, optimizer choice,
  and the successful no-retry/no-fallback path as synthetic teaching fixtures.
- Include bilingual release documentation and the TiFlash/MPP Lab screenshot
  in the release archive, with deterministic, accessibility, responsive,
  fixed-capacity, reduced-motion, privacy, source-provenance, and
  production-build gates.

## [0.9.0-beta.1] — 2026-07-31

- Extend Machine with a persistent learner-replication rail and a separate
  fragment/task/Exchange semantic graph without replacing its causal event
  DAG.
- Extend Diagnose with exact-event learner replication, per-Region read gates,
  four TiFlash tasks, six Exchange tunnels, and the distinct TiDB root stream.
- Preserve the selected `scenario` and exact `event` among City, Machine, and
  Diagnose for all 56 snapshots, including each learner catch-up branch and
  client-streaming stage.
- Add browser coverage for the shared snapshot, immutable looping, bilingual
  accessibility, privacy, responsive layouts, fixed capacities, and the
  replication-versus-Exchange boundary.
- Keep the successful baseline at zero retries and no fallback while
  documenting wait-index, Region/storage reconstruction, Exchange connection,
  dispatch/root-stream, and configured query-level fallback as different
  failure boundaries.

## [0.9.0-alpha.2] — 2026-07-31

- Add a fixed-capacity 3D TiFlash/MPP Lab cutaway with two scenario-local
  TiFlash Stores, three selected-query learner projections, four tasks, and
  six tunnels.
- Project each immutable snapshot into an accessible bilingual City inspector
  with per-Region safe-ts, ReadIndex, apply, DeltaMerge, task, tunnel, result,
  retry, and fallback state synchronized to the Trace Dock.
- Keep persistent learner replication and ephemeral MPP Exchange on separate
  visual rails, with Regions, fragments, tasks, and the TiDB root represented
  as distinct concepts.
- Reuse the same immutable 56-event receipt during playback and looping
  without reapplying learner commands, allocating another query TSO,
  reconstructing tasks, or rerunning the aggregate.

## [0.9.0-alpha.1] — 2026-07-31

- Introduce the model-7 `tiflash-mpp` mechanism slice with 56 deeply frozen
  exact-event snapshots and nonempty typed deltas. The receipt begins with a
  fixed steady-state learner backlog and completes one successful two-stage
  MPP aggregate.
- Replace the old query-driven node-global `resolved_ts` catch-up shortcut in
  this scenario with per-Region `self_safe_ts` and
  ReadIndex-to-learner-applied-index gates; a Region either passes the safe-ts
  fast path or waits for the exact required applied index, never returns a
  stale teaching result.
- Keep TiKV Region commit, proxy learner-command delivery, TiFlash apply,
  committed DeltaMerge write, and learner applied-index notification on a
  persistent replication plane distinct from ephemeral MPP Exchange blocks.
- Use a scenario-local two-TiFlash-Store fixture with one learner projection
  for each of three selected query Regions, two fragments, four tasks, four
  all-to-all HashPartition tunnels, and two PassThrough root streams. The
  projection is not a complete table or Store replica inventory and does not
  equate Regions, fragments, or tasks.
- Keep the successful baseline at `retryCount=0` and
  `fallbackToTiKV=false`; document terminal wait-index timeout, bounded
  Region/storage reconstruction, pre-data Exchange connection retry,
  non-independent dispatch/root-stream retry, and configured query-level
  fallback before client-visible output as distinct failure boundaries.
- Pin TiDB, TiKV, TiFlash, TiFlash proxy, client-go, and PD implementation
  commits and retain only synthetic tokens, indexes, enum state, and bucketed
  counts.

## [0.8.0] — 2026-07-31

- Complete the model-6 GC/Storage Lab vertical slice across exact-event City,
  Machine, and Diagnose, with every surface reading the same selected snapshot
  from one deterministic 43-event, two-round immutable receipt.
- Keep candidate calculation, `minStartTS - 1`, service-safe-point selection,
  `mysql.tidb` staging, Region ScanLock, saved visibility and its pinned
  100-second cache barrier, Delete Ranges, PD global publication, asynchronous
  Store detection, and Compaction Filter as separate mechanism boundaries.
- Pin implementation claims to exact TiDB/TiKV v8.5.0, client-go, and PD source
  commits while labeling synthetic timestamps, counts, bottommost-compaction
  placement, and durations as non-benchmark teaching fixtures.
- Include bilingual release documentation and the GC/Storage Lab screenshot in
  the release archive, with deterministic, accessibility, responsive,
  fixed-capacity, reduced-motion, privacy, source-provenance, and
  production-build gates.

## [0.8.0-beta.1] — 2026-07-31

- Extend Machine with a two-round semantic GC pipeline kept separate from its
  causal DAG, plus exact safe-point, ResolveLock, Delete Range, Store filter,
  retained-anchor, Delete-chain, and DEFAULT CF cleanup state.
- Extend Diagnose with exact-event candidate, active-transaction and service
  bounds, all three safe-point storage boundaries, ResolveLock outcomes,
  Delete Range state, Store detection/filter state, and logical MVCC
  retention/cleanup projections.
- Preserve the selected `scenario` and exact `event` among City, Machine, and
  Diagnose for all 43 snapshots, including each parallel Store branch and
  both Compaction Filter rounds.
- Add browser coverage for the shared snapshot, causal fork/join structure,
  immutable looping, bilingual accessibility, privacy, responsive layouts,
  fixed resource capacity, and cross-view mechanism boundaries.
- Keep ResolveLock's internal Raft detail outside this bounded slice, classic
  raftstore-v1 `UnsafeDestroyRange` explicitly no-Raft, and Compaction Filter
  distinct from Raft log GC.

## [0.8.0-alpha.2] — 2026-07-31

- Add a fixed-capacity 3D GC/Storage Lab cutaway and accessible bilingual DOM
  inspector synchronized with the City Trace Dock and exact selected event.
- Project the coordinator gate, two-round state, three distinct safe-point
  values, Region ScanLock/lock outcomes, classic Delete Range fan-out, three
  Store detectors/filters, and four logical MVCC chains without retaining key
  material.
- Reuse the same immutable 43-event receipt during playback and looping
  without rerunning GC, recomputing a candidate, advancing PD, or changing
  filter results.

## [0.8.0-alpha.1] — 2026-07-31

- Introduce the model-6 `gc-safe-point` vertical slice with 43 deeply frozen
  exact-event snapshots and typed deltas across two deterministic GC/storage
  rounds.
- Cap round 1 to global `minStartTS - 1` without killing the within-max-wait
  teaching blocker, then advance round 2 only after an explicit fixture
  boundary completes that blocker.
- Model service-point selection, `mysql.tidb` staging, Region ScanLock and
  commit/rollback ResolveLock outcomes, saved visibility plus the pinned
  100-second cache barrier, one classic raftstore-v1
  `UnsafeDestroyRange` fan-out, PD publication, and asynchronous TiKV
  detection.
- Pin the v8.5.0 default Compaction Filter path with logical chains counted
  once, retained Put anchors, old Delete-chain removal, long DEFAULT CF value
  cleanup, zero modeled compaction Raft entries, and no SQL text, real or
  encoded keys, values, rows, or live observations.

## [0.7.0] — 2026-07-31

- Complete the model-5 Protocol Lab vertical slice across exact-event City,
  Machine, and Diagnose views, with every surface reading the same selected
  snapshot from one deterministic 74-event immutable receipt.
- Compare one-Region 1PC, two-Region Async Commit, and regular 2PC using three
  independent representative optimistic fixtures rather than executions of
  the displayed SQL or a latency benchmark.
- Keep eligibility, timestamp authority, client-response/background cleanup,
  conceptual MVCC, and nine independent per-Region Raft mutation chains
  explicit without presenting transaction commit optimizations as Raft modes.
- Separate declared fixture outcomes from exact-event temporal state and use a
  non-causal presentation fence so independent sibling Region branches remain
  visually monotonic during deterministic replay.
- Add bilingual release documentation and the Protocol Lab screenshot to the
  release archive, with deterministic, accessibility, responsive,
  fixed-capacity, privacy, source-provenance, and production-build gates.

## [0.7.0-beta.1] — 2026-07-31

- Extend Machine with the three protocol lanes, their exact causal
  fork/join/background paths, timestamp authorities, eligibility outcomes,
  client boundaries, and separate per-Region Raft/MVCC state.
- Extend Diagnose with exact-event 1PC, Async Commit, and regular 2PC
  projections, including feature flags, aggregate fixture limits, commit
  timestamp sources, outstanding locks, and background-completion state.
- Preserve the selected `scenario` and exact `event` among City, Machine, and
  Diagnose for all 74 snapshots, including each client response and
  post-response commit-record cleanup.
- Add responsive, accessibility, privacy, event-cursor, deterministic DAG,
  immutable-loop, and transaction-versus-Raft boundary regression coverage.

## [0.7.0-alpha.2] — 2026-07-31

- Add a fixed-capacity 3D Protocol Lab cutaway with three distinct protocol
  lanes, two Region slots per lane, three voters per Region, conceptual MVCC
  cells, timestamp signals, client boundaries, and background paths.
- Project each immutable Protocol Lab snapshot into an accessible bilingual
  DOM inspector with exact eligibility, timestamp provenance, Raft quorum,
  MVCC, client-response, and cleanup state synchronized to the Trace Dock.
- Keep Transaction, Lock, Raft Failure, and Protocol Labs mutually exclusive
  while sharing Inspect focus, theme, reduced-motion, replay, looping,
  responsive layout, and disposal lifecycle.
- Reuse the same immutable receipt during playback and looping without
  rerunning a fixture, changing its selected protocol, or allocating another
  timestamp.

## [0.7.0-alpha.1] — 2026-07-31

- Introduce the model-5 `commit-protocols` vertical slice with 74 immutable
  events across three independent representative optimistic transactions.
- Model a one-Region `TryOnePc` Prewrite returning TiKV
  `one_pc_commit_ts`, two-Region Async Commit deriving `commit_ts` from the
  maximum TiKV-returned `min_commit_ts`, and regular 2PC obtaining PD
  `commit_ts` after all prewrites.
- Pin Async Commit eligibility fixtures to the target client's 256-key and
  4,096-byte implementation defaults while labeling them as non-stable,
  non-prescriptive values; model no runtime fallback.
- Put all nine TiKV mutations behind independent four-step Region Raft chains,
  place client/background boundaries per protocol, deep-freeze every snapshot
  and delta, and retain no SQL text, literal, real key, secondary-key list,
  value, or result row.

## [0.6.0] — 2026-07-31

- Complete the model-4 Raft Failure Lab vertical slice across exact-event
  City, Machine, and Diagnose views, with every surface reading the same
  selected snapshot from one 27-event immutable receipt.
- Keep the cached old-leader attempt, process-unreachable failure, TiDB
  backoff/cache invalidation, Pre-Vote, Vote, leader confirmation, PD
  observation/routing, same-logical-request retry, and background follower
  apply boundaries explicit.
- Document and visibly label the deterministic 13-tick elapsed and candidate
  selection as TiCity model policies within the configured 10–20 tick window,
  not live timing or TiDB winner guarantees.
- Add the bilingual release documentation and Raft Lab screenshot to the
  release archive, with deterministic, accessibility, responsive,
  fixed-capacity, privacy, and production-build gates.

## [0.6.0-beta.1] — 2026-07-31

- Extend Machine with a separate Pre-Vote/Vote semantic graph and peer
  role, health, term, vote, log, commit, apply, policy, PD, and retry state
  without turning election messages into causal dependencies.
- Extend Diagnose with exact-event failure, election, leader-confirmation,
  routing, retry, severity, and completion projections.
- Preserve the selected `scenario` and exact `event` among City, Machine, and
  Diagnose for all 27 snapshots, including the client response and background
  follower apply.
- Keep PD observer/routing-only and the same logical Region request's
  TiDB-internal retry distinct from application retry and client-visible error.

## [0.6.0-alpha.2] — 2026-07-31

- Add a fixed-capacity 3D Raft Failure Lab cutaway and accessible bilingual DOM
  inspector synchronized with the City Trace Dock and exact selected event.
- Project three peers with role, health, term, vote, log, commit, and apply
  state; distinguish failure, Pre-Vote, Vote, no-op, PD, routing, and retry
  phases with redundant shape and text cues.
- Keep Transaction, Lock, and Raft Labs mutually exclusive while sharing the
  authored cutaway location, Inspect focus, theme, reduced-motion, replay,
  looping, responsive layout, and disposal lifecycle.
- Reuse the same immutable 27-event receipt without re-running the request or
  producing a different election outcome when playback loops.

## [0.6.0-alpha.1] — 2026-07-31

- Introduce the model-4 `tikv-failover` vertical slice with 27 immutable
  events spanning a cached old-leader request, TiKV process loss,
  TiDB-internal backoff/cache invalidation, election, route refresh, and
  recovery of the same logical point read.
- Model a configured 10–20 tick election window, deterministic 13-tick
  elapsed/candidate policy, separate Pre-Vote and Vote 2-of-3 quorums, and a
  new leader current-term no-op that is persisted, committed, and applied
  before serving.
- Keep PD limited to observing elected leader metadata and serving routing
  information; it does not select a candidate, grant votes, or elect a leader.
- Record no SQL text, key, value, or result row; the read creates no user-data
  Raft entry, the retry is internal rather than application-originated, and
  no transient failure is client-visible in this deterministic trace.

## [0.5.0] — 2026-07-31

- Complete the Lock Lab vertical slice across City, Machine, and Diagnose,
  with every surface reading the same immutable event-time model snapshots.
- Teach a non-retryable pessimistic deadlock without conflating it with
  lock-wait timeout Error 1205, retryable single-statement deadlocks,
  transaction 2PC, or Region Raft.
- Keep exact-event URLs, same-receipt looping, bilingual accessibility,
  reduced-motion behavior, privacy boundaries, and fixed-capacity rendering
  under deterministic unit, browser, and production-build gates.
- Document the TiKV detector-leader and PD lookup boundary and label the
  deterministic cycle-closing victim and smallest-`start_ts` wake rules as
  TiCity model policies rather than TiDB guarantees.

## [0.5.0-beta.1] — 2026-07-31

- Extend Machine with the Lock Lab event-time state and a cyclic semantic
  waiter-to-holder graph kept separate from its acyclic causal event DAG.
- Extend Diagnose with separate active lock-wait, retained deadlock-history,
  and application-retry projections, including detector scope, Error 1213,
  whole-transaction rollback, and the new retry transaction.
- Preserve the selected `scenario` and exact `event` when navigating among
  City, Machine, and Diagnose, including parallel causal siblings.
- Add responsive, accessibility, privacy, event-cursor, and immutable-loop
  regression coverage for the new vertical slice.

## [0.5.0-alpha.2] — 2026-07-31

- Add a fixed-capacity 3D Lock Lab cutaway with three transaction slots for
  the two original transactions and the retry, two opaque resources,
  lock-owner and wait-queue state, directed wait edges, detector state,
  deadlock history, rollback, survivor wake-up, and retry.
- Project each immutable Lock Lab snapshot into an accessible bilingual DOM
  inspector synchronized with the City Trace Dock and exact selected event.
- Keep Transaction Lab and Lock Lab mutually exclusive while sharing the same
  authored cutaway location, Inspect focus, theme, reduced-motion, replay,
  looping, and disposal lifecycle.
- Show resource identity without keys or values and visibly distinguish
  TiCity victim/wake model policies from TiDB behavior guarantees.

## [0.5.0-alpha.1] — 2026-07-31

- Introduce the model-3 `lock-deadlock` scenario with two explicit
  pessimistic transactions, two synthetic lock resources, immutable wait
  queues, and waiter-to-holder wait-for edges.
- Model a classic non-retryable two-transaction cycle, a TiKV-side detector
  handoff, a visibly labeled deterministic TiCity victim policy, Error 1213,
  full victim rollback, survivor wake-up, and an application-originated retry
  with a new transaction ID and `start_ts`.
- Keep leader-memory lock, wait, rollback, and retry operations separate from
  Region Raft indexes and use an explicit handoff for the already-documented
  transaction commit pipeline.
- Deep-freeze every Lock Lab projection and typed delta, retain no SQL text,
  literal, real key, or value, and distinguish whole-transaction application
  retry from TiDB's retryable statement-deadlock path and lock-wait timeout.

## [0.4.0] — 2026-07-31

- Complete the first Transaction Lab vertical slice: one deterministic
  two-Region pessimistic transaction can be inspected from coordinator
  routing through parallel prewrite, per-Region Raft quorum/apply, conceptual
  MVCC state, primary response, and background secondary cleanup.
- Keep the 3D cutaway and Trace Dock synchronized to City playback, and let
  Machine and Diagnose share a stable selected-event URL.
- Add bilingual and accessible Inspect controls, shareable event URLs,
  fixed-capacity rendering, reduced-motion behavior, release documentation,
  and a current Transaction Lab screenshot.
- Preserve compact traces for the other seven scenarios and explicitly bound
  their current level of detail.

## [0.4.0-beta.1] — 2026-07-31

- Make Machine draw explicit causal fork/join edges instead of inventing a
  serial predecessor chain, with dashed background-cleanup paths.
- Let Machine and Diagnose share a stable `scenario` + `event` URL cursor.
- Project event-time transaction, Raft, leader-memory lock, and MVCC state in
  Diagnose while retaining the final-state view.
- Add browser coverage for the detailed cutaway, dynamic event counts, shared
  event URLs, transport controls, accessibility, and immutable looping.

## [0.4.0-alpha.2] — 2026-07-31

- Add an Inspect-mode Transaction Lab cutaway with a TiDB coordinator,
  two mutation slots, PD timestamp pulse, two Regions with three voters each,
  Raft quorum/apply indicators, leader-memory locks, and conceptual
  `LOCK`/`DEFAULT`/`WRITE` MVCC cells.
- Project the same immutable event snapshot into the 3D cutaway and an
  accessible bilingual DOM inspector, including shape-based primary/secondary
  markers and reduced-motion behavior.
- Keep the cutaway fixed-capacity and resource-stable across repeated updates,
  theme changes, replay, and disposal.

## [0.4.0-alpha.1] — 2026-07-31

- Introduce the model-2 causal event graph with immutable post-event snapshots
  and typed state deltas.
- Model a two-Region pessimistic 2PC transaction with different Region
  leaders, leader-memory pessimistic locks, parallel prewrite branches,
  independent 2-of-3 Raft quorum/apply paths, conceptual MVCC column families,
  and background secondary cleanup after the client response.
- Preserve overlapping causal branches on the renderer teaching clock and
  expose stable active/completed event IDs without re-executing a receipt.
- Document and test the TiDB v8.5 model boundary, deterministic DAG,
  transaction/Raft separation, immutable projections, and privacy invariants.

## [0.3.4] — 2026-07-30

- Make English the default GitHub project README while preserving the complete
  Japanese documentation as `README.ja.md` with reciprocal language links.
- Include both language versions and their linked screenshot and model boundary
  document in GitHub Release archives.
- Keep the TiDB model and application behavior unchanged.

## [0.3.3] — 2026-07-30

- Keep the current pose when entering Fly, move along the full view vector,
  reset stuck input on blur, and restore the last Orbit view on return.
- Start Walk from a collision-free street with a level view, add the missing
  TiKV and PD collision geometry, and hide overview labels at pedestrian height.
- Add responsive hold-to-move controls for Fly and Walk on touch layouts,
  including Fly altitude controls and bilingual accessible labels.

## [0.3.2] — 2026-07-30

- Expand the orbit overview from a nearly fixed 620-unit ceiling to a
  PGSimCity-scale 1,650-unit range, with matching camera, fog, and
  camera-following atmosphere limits.
- Fade overview labels at long distance so the complete topology remains
  readable instead of becoming a stack of fixed-size signs.
- Loop the same immutable `TraceReceipt` after a readable final-state hold,
  with an explicit Loop toggle, iteration state, pause/resume support, and no
  model or transaction re-execution.
- Keep looping opt-in for reduced-motion users, suppress repeated live-region
  narration, and preserve usable controls from 320 px mobile layouts through
  narrow panel-open desktop layouts.

## [0.3.1] — 2026-07-29

- Replace sub-second overlapping City traffic with a renderer-only teaching
  clock that preserves the original deterministic `TraceReceipt` timestamps.
- Add a persistent Trace Dock with the current event, source and target,
  event rail, progress, pause, previous/next step, and replay controls.
- Highlight the active route with moving directional chevrons, a larger data
  pod, source/target rings, local-operation pulses, and dimmed background links.
- Keep the causal route readable on mobile and with reduced-motion preferences,
  with regression gates for timing, controls, accessibility, and render budgets.

## [0.3.0] — 2026-07-29

- Rebuild the 3D City presentation with a procedural sky, clouds, stars,
  finite ground plate, road grid, street furniture, skyline, district pulses,
  and persistent collision-aware labels.
- Give TiProxy, TiDB, PD, TiKV, GC, and TiFlash distinct layered architecture,
  facade details, semantic lighting, and clearer daytime and night-time themes.
- Add adaptive desktop bloom, capped pixel ratios, reduced night shadow cost,
  a collapsible control panel, and guarded scene-rendering budgets.
- Enrich Machine with a temporal execution rail and Diagnose with compact
  model-health telemetry while preserving responsive and accessible layouts.
- Add a current product screenshot and social-preview image.

## [0.2.0] — 2026-07-29

- Rename the project from TiDB City to TiCity.
- Move the package, browser API, storage keys, Pages URL, repository URL,
  release tag namespace, and archive names to the TiCity identity.

## [0.1.0] — 2026-07-29

- Fork PGSimCity under Apache-2.0 and introduce the initial TiDB City release.
- Replace the PostgreSQL model with a deterministic TiDB v8.5 LTS topology.
- Separate transaction 2PC, Region Raft, KV apply, and TiFlash learner traces.
- Add eight guided scenarios and conservative, non-executing SQL classification.
- Add immersive 3D City, 2D Machine, and model-only Diagnose surfaces.
- Add Japanese-first and English interfaces with an explicit accuracy boundary.
- Remove PGlite, analytics, and all runtime network requests.
- Add deterministic, browser, accessibility, license, and static build checks.

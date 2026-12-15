# Campus graphics

The campus uses procedural geometry and deterministic, locally generated surface
maps. There are no external image, font, HDR, analytics or cluster requests.
The educational scene follows the model's topology and keeps architectural
details separate from the state-driven database explanation.

## Metropolis

Choose **Layout → Metropolis** (**配置 → メトロポリス**) in 3D City, or open
`?view=metropolis&lang=en` or `?view=metropolis&lang=ja`. Select a building or its
sign to see an animated example of the work inside. The five tabs switch
between districts. Select a numbered marker, press 1–4 or use the previous
and next buttons to pause at a particular step. Play resumes the example.

Drag or use the arrow keys to orbit. Pinch, scroll or use + and − to zoom.
**Exterior** shows the district in its surroundings. **Inside** reopens the
example. **Overview** or Home restores the opening view. **Labels** hides
the annotations. Esc returns to the campus with its existing panel layout.

![Metropolis at dusk, with five labelled districts](graphics/metropolis.png)

A highlighted sign or a dot on a district tab follows the current trace target.
The four steps in each interior are illustrative loops, independent of trace
playback. They use no submitted SQL, result rows or measured timing.

| District | Example in the model | TiDB v8.5 reference |
| --- | --- | --- |
| TiProxy | Route a new connection to an available backend and relay its session | [Load balancing](https://github.com/pingcap/docs/blob/release-8.5/tiproxy/tiproxy-load-balance.md) |
| TiDB | Parse a SELECT, rewrite its logical plan, select a physical plan and execute it | [SQL optimization](https://github.com/pingcap/docs/blob/release-8.5/sql-optimization-concepts.md) |
| PD | Allocate a timestamp using physical milliseconds and a logical counter | [TSO](https://github.com/pingcap/docs/blob/release-8.5/tso.md) |
| TiKV | Replicate a current-term log entry, confirm a majority and apply the entry in one Region | [Raft persistence and apply](https://github.com/pingcap/docs/blob/release-8.5/latency-breakdown.md) |
| TiFlash | Replicate changes, scan two columns, redistribute subtotals and aggregate by key | [MPP exchange](https://github.com/pingcap/docs/blob/release-8.5/explain-mpp.md) |

The TiKV example illustrates Region replication. Atomic transaction commit
across Regions is a separate protocol. PD beams
illustrate timestamp and placement metadata only. Each illuminated TiKV trio
represents the three voting peers of an example Region. TiFlash is a non-voting
learner. The island count and vehicle traffic are scenery. The animation control
freezes the scenery while the model and trace keep their own playback settings.

The view loads on demand and shares the campus WebGL context. Water ripples
sample a reflection cached until the camera or viewport changes. Reduced motion
starts with the scenery and examples paused and makes camera jumps instantaneous.
Only the selected interior is built. Switching districts or leaving the
interior releases its geometry and materials.

## Educational campus

TiDB Fresh is the default appearance, combining white architecture and pale
aqua/mint landscaping with TiDB's official red accent. Use **Palette / 配色**
to select the original Classic appearance. Day/night lighting remains an
independent choice. See [appearance choices and colour sources](APPEARANCE.md).

![TiDB Fresh daytime campus](graphics/tidb-fresh-day.png)

![TiDB Fresh nighttime campus](graphics/tidb-fresh-night.png)

The following Classic captures document the v0.12 architecture, also retained
by the new selectable appearance:

![Classic daytime campus](graphics/city-day.png)

![Nighttime campus](graphics/city-night.png)

## What changed

The massing now takes its cues from PGSimCity's large exposed structures and
recognizable machinery. Three independently supported TiKV decks establish
the storage district's silhouette. Their open lower service floors expose
concrete piers, diagonal steel braces, cooling cabinets and fan housings;
the Region racks stay fully visible on the upper level. Each store retains
its own selectable group. Deck, rack footing, ports, colliders and selection
anchors use the same height datums. This architecture represents independent
storage nodes; it does not introduce a shared buffer pool or new model state.

The three stateless SQL buildings have different rectangular proportions,
offset upper wings, broad entrance podiums and flat mechanical roofs. Their
58/76/64-metre roof heights, solid cores and instanced curtain walls use the
same authored dimensions. A vertical dial gives the PD drum a recognizable
clock silhouette. The lower camera exposes more of the buildings' sides;
lower, wider side scenery gives the main facilities more prominence.

The v0.12 refinement gives each deck a supported service stair, bridge landing,
handrails and continuous cooling headers. Fans and guards use their authored
world dimensions, without inheriting the cabinet's nonuniform scale. Small fan
guards share a dedicated smooth-normal mesh sized for the part, saving 6,912
triangles while preserving the existing rendering budgets. Another 9,740
triangles are removed from backs and sides of 974 panes hidden by their opaque
cores and window frames. Their visible fronts retain position, UVs, normals,
reflection and emission; exposed entrance and gallery glass retain box geometry.
SQL roof plants sit
on the terrace deck, inside its parapet. TiFlash gains grounded supports,
continuous service galleries and a front entry. Local colliders cover the new
stair footprints, and instancing keeps construction details batched.

The shared event inspector begins folded in City. Expanding it shows causal
parents/children, the separate display fence and fixed reference sources.
Keyboard focus pauses trace presentation so the selected explanation remains
stable. Mobile keeps one full-width column and scrolls only the expanded details.

The earlier Region racks were mostly buried in their decks and rendered black.
The deck top, rack footing, roof and route ports now share authored height
constants. Instanced colours no longer depend on a missing vertex-colour
attribute. That same material defect is also fixed in Transaction and Lock Labs.
Roof triangles identify leaders and crosses identify unavailable voters, while
status strips retain the separate Raft/KV semantic colours. Hotspot height,
roof details and selection anchors move together without sinking the footing.

SQL towers have dense curtain-wall bays, inset spandrels, slim mullions, offset
cornices and roof machinery. A fixed subset of windows lights up at night rather
than making the entire facade emissive. Ivory concrete, charcoal metal, reflective
teal glass and brushed trim have distinct surface responses. Large masses and
rack cabinets use dimension-aware bevels, so edges catch highlights without
stretching the corner radius along a tall tower.

Shared world-scale colour, roughness and bump maps add panel joints, fine grain
and subtle glass variation without creating a material for each building.
The reflection environment now describes an outdoor sky and perimeter horizon,
not an indoor studio. Day and night HDR maps are generated locally, baked once,
and reused when switching themes; the night fill preserves readable metal racks.
Daytime data/control lines use normal blending so they remain visible on pale
paving, while the night theme retains luminous additive routes. Direction arrows
and endpoint markers still identify the selected transfer independently of colour.

PD has a ribbed glass drum and layered terraces; TiFlash has framed glass ends,
metal louvers, service rails and roof plant. Rack doors, bezels and roof vents
remain aligned with the state-driven enclosures. These fittings are instanced,
not separate objects per window or rack.

![Curtain walls and mechanical crowns](graphics/architecture-detail.png)

The [2× nighttime close-up](graphics/architecture-night-2x.png) was captured at a
1440 × 1000 CSS viewport with a 2880 × 2000 rendering buffer. Desktop and compact
policies retain the 2×/1.25× pixel-ratio caps and 4096px/2048px shadow maps.

![TiFlash entrance, bracing and service galleries](graphics/tiflash-detail.png)

World-scale stone paving, asphalt grain and turf replace the ground grid.
Raised planting islands, multilobed trees, hedges, timber benches/pergolas and
still reflecting basins add scale. The perimeter skyline has chamfered towers,
setbacks, floor bands and equipment. All surface maps are generated locally.

![Region racks and leader markers](graphics/region-detail.png)

The 38-degree architectural lens compresses perspective so rear buildings stay
readable; the camera backs away to retain the campus. Portrait widens the view and
opens with the control panel collapsed, leaving the canvas at full height.
District labels follow the current camera matrix, localize their descriptions,
and resolve small collisions near the building with short leader lines.

![Portrait overview](graphics/city-mobile.png)

At intermediate desktop widths, the Lab and replay dock remain side by side.
The dock uses one column with five touch-sized controls, retains the status
label, and keeps the Lab clear with its Inspector both open and closed.

## Rendering boundaries

- `world/layout.ts`: authored geography, including roads, gardens, trees, lamps,
  deterministic skyline sites and Region height constants.
- `world/geometry.ts`: shared primitives and static sibling batches that retain
  their selectable district parents, plus dimension-keyed beveled masses.
- `world/sql-architecture.ts`: shared SQL volumes and facade dimensions.
- `world/building-detail.ts`, `world/storage-architecture.ts`,
  `world/region-peers.ts`: architectural fittings, open service floors and
  the state-driven rack projection.
- `world/environment-streets.ts`, `world/environment-skyline.ts`: instanced scenery.
- `world/environment-surfaces.ts`: deterministic texture maps and world-scale UVs.
- `world/architectural-surfaces.ts`: shared panel/grain maps and world-scale
  architectural shading for regular and instanced meshes.
- `engine/rendering.ts`: lighting, local reflection environment, cached shadows,
  multisampled desktop output, night bloom and resource disposal.
- `engine/reflections.ts`: deterministic outdoor HDR radiance, cached day/night
  PMREM environments and their disposal.
- `engine/ambient-occlusion.ts`: half-resolution contact shading reconstructed
  from the colour pass's depth, without drawing the campus a second time.
- `engine/lab-projections.ts`: exclusive projection of the six detailed labs.
- `engine/label-layout.ts`, `engine/label-copy.ts`: label layout and bilingual copy.

Reduced motion stops sky movement and keeps static trace presentation; it does
not remove the nighttime lighting. Desktop uses 4096px shadows, up to 2× pixel
ratio and contact shading in both themes. Compact displays use direct rendering,
2048px shadows and a 1.25× pixel-ratio cap. AO runs at half resolution while scene
colour remains full-size and multisampled. The resolved full-screen composite
uses a single-sample target. Rack height is quantized for display to 1/1000 of
a rack height so unchanged geometry can reuse the existing shadow map.
Diagram lines retain depth testing
but do not write depth, so faint topology does not become a solid AO occluder.
Renderer counters include the complete frame, including postprocessing.
The shell's `renderedFrames` counts completed presentation renders, including
a compositor's multiple passes as one frame. Browser checks and image capture
wait on this counter; Three.js `renderer.info.render.frame` counts individual
render calls and is unsuitable for that wait.
After a frame takes more than 100 milliseconds of main-thread work, the renderer
leaves a short input-processing window before submitting the next one (at most
100 milliseconds). Normal frames have no extra delay. This does not change the
resolution, materials, lighting or deterministic model steps.

At a 1440 × 1000 Chromium software-WebGL viewport, the reviewed daytime overview
uses 173 draw calls, 125,351 triangles and 66 uploaded geometries. The
preceding v0.11 overview used 165 calls, about 120,000 triangles and 64
geometries. The
preceding surface/reflection version used 159 calls, about 115,000 triangles
and 58 geometries. Before
the outdoor-reflection/surface correction, it used 159 calls and about 112,000
triangles. The preceding polish used 168 calls, about 60,000 triangles and
49 geometries; the original overview used 225 calls, about 45,000 triangles
and 182 geometries.
These are scene counters, not an FPS benchmark; camera framing, shadow updates,
driver and selected lab affect the values. More visible detail increases triangle
count while shared primitives and instancing reduce calls and buffers.

The complete educational campus, including hidden labs, remains within 270 drawables,
225 unique geometries and 55 shadow casters. The material ceiling is 72 to
accommodate the separate instanced status lights and architectural glass.
The v0.10.0 graphics upgrade raised the steady-frame triangle ceiling from
80,000 to 140,000 for real bevels, facade bays and layered vegetation. Live
frames that refresh the shadow map have a separate 180,000 ceiling. The current
reflection/surface corrections keep these limits and the 280-call ceiling
unchanged. Pixel fill cost also increases at desktop high DPI:
these improvements trade some GPU work for visibly finer surfaces and shading,
not a claim of faster frame rates.
These budgets and frame counters are not an FPS claim. Tests additionally cover
the campus geometry, local texture generation, picking boundaries and camera
transitions.

Regression checks cover missing vertex colours, fixed rack footing, moving
selection anchors, borrowed depth-buffer swaps, exactly-once disposal, reduced motion, portrait controls,
offline operation and the existing model/cross-view invariants.
Additional checks cover cached reflection reuse, theme-dependent route blending,
unchanged scenery coordinates, Japanese/English event and selection copy, and
mobile navigation back from Machine and Diagnose.

Browser tests use one worker per machine because software WebGL rendering is
CPU-heavy. CI and Pages validation split the complete suite across four
independent runners and allow 300 seconds per test (60 seconds locally), including
long lab/transport cases and their recorded retries. CI also
allows 15 seconds for assertions (5 seconds locally), since a software-rendered
frame can delay even a successful browser response beyond five seconds. This
keeps the production graphics and expected results unchanged; every shard must
pass before the required CI check or Pages packaging can succeed. Screenshots
are retained on failure, while detailed traces and videos are recorded on the
first retry to avoid continuous GPU readbacks in passing runs. To record a
local diagnostic run explicitly, use `npm run test:e2e -- --trace on`.

## Reproduce the views

With the built preview running:

```bash
npm run build
npm run preview
```

In another terminal:

```bash
npm run capture:graphics
npm run capture:graphics -- --labs
npm run capture:graphics -- --base-url https://penguin425.github.io/TiCity/
```

To use an installed system browser, add
`--executable-path /usr/bin/chromium` to the capture command.

Captures include campus day/night/detail/mobile and go to the ignored
`artifacts/graphics/` directory. Use `--base-url` to
select a server and `--output` to select another destination. The lab set uses
fixed event IDs for primary commit, deadlock, election, Async Commit response,
GC compaction and learner apply. Settling waits for actual rendered frames, not
just animation callbacks. The script freezes each settled frame during
capture, then resumes rendering, and fails on runtime or WebGL errors.

The visual inspiration remains PGSimCity's layered building silhouettes and
machinery. Attribution and the upstream base commit remain in [NOTICE](../NOTICE).

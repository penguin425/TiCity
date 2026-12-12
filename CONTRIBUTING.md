# Contributing

Thank you for improving TiCity. Start with [AGENTS.md](AGENTS.md), especially
the accuracy boundary between an educational model and observed TiDB behavior.

## Development

```bash
npm install
npm run dev
```

Before opening a pull request:

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e
```

Browser tests build a fresh preview at port 4173. If it is busy, set
`TICITY_PREVIEW_PORT` to a free port. Only set `TICITY_REUSE_PREVIEW=1`
when you intend to test an existing local build. CI always builds its own.

For architecture corrections, link to primary TiDB documentation or source and
explain which model invariant changes. For visible work, include before/after
screenshots in both day and night themes. Keep Japanese and English catalog keys
in sync and preserve Apache-2.0 attribution.

Do not submit telemetry, live-cluster credentials, SQL execution, copied brand
assets, or generated result data.

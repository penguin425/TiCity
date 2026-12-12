# TiCity

English | [日本語](README.ja.md)

TiCity models TiDB v8.5 LTS as a 3D city. Walk between nodes and follow SQL requests and data replication step by step.

**[Try the demo](https://penguin425.github.io/TiCity/?lang=en)** · [Download the latest release](https://github.com/penguin425/TiCity/releases/latest)

![TiCity skyline and dashboard](docs/graphics/dashboard-day.png)

## Explore a TiKV failure

See the same moment in a leader election from three perspectives.

- [3D City](https://penguin425.github.io/TiCity/?lang=en&scenario=tikv-failover&event=trace-1-event-16) shows which node went down.
- [2D Machine](https://penguin425.github.io/TiCity/machine/?lang=en&scenario=tikv-failover&event=trace-1-event-16) shows how the Raft votes flow.
- [Diagnose](https://penguin425.github.io/TiCity/diagnose/?lang=en&scenario=tikv-failover&event=trace-1-event-16) shows the vote count and the state of each node.

All values are simulated. TiCity never connects to a live cluster. It classifies SQL in your browser without executing, saving, or sending it.

## Run locally

Use a browser with WebGL2 support. For the release archive, serve `site/` with a local HTTP server.

To run from source, use Node.js 26 or later and run these commands from the repository root.

```sh
npm ci
npm run dev
```

[Model scope](docs/MODEL_BOUNDARY.md) · [Dashboard](docs/DASHBOARD.md) · [Changelog](CHANGELOG.md)

TiCity is a fork of [PGSimCity](https://github.com/NikolayS/PGSimCity) and is independent of PingCAP. [Apache 2.0](LICENSE) · [NOTICE](NOTICE)

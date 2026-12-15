// SPDX-License-Identifier: Apache-2.0

import type { Locale } from './catalog'
import type { District } from '../world/metropolis'

interface MetropolisCopy {
  launch: string
  title: string
  loading: string
  error: string
  exit: string
  home: string
  labels: string
  pause: string
  play: string
  help: string
  node: string
  voters: string
  disclosure: string
  districts: Record<District, readonly [string, string, string, string]>
}

export const METROPOLIS_COPY: Record<Locale, MetropolisCopy> = {
  ja: {
    launch: 'メトロポリス', title: 'THE DISTRIBUTED DATABASE METROPOLIS',
    loading: '水上都市を描画中…', error: '水上都市を表示できませんでした。',
    exit: '3D City に戻る', home: '全景', labels: '案内板',
    pause: '街の動きを止める', play: '街の動きを再開',
    help: 'ドラッグで回転、ピンチまたはホイールでズーム。建物か案内板で内部を開き、1〜4で工程を選びます。Homeで全景へ。矢印キーで回転、＋と－でズーム、Escで戻ります。',
    node: 'ノード', voters: '投票権を持つ3ピア', disclosure: 'MODEL / SIMULATED',
    districts: {
      tiproxy: ['TiProxy', '接続ゲートウェイ', 'セッションの振り分け', 'クライアントの接続を利用可能なTiDBサーバーに振り分けます。'],
      tidb: ['TiDB', '分散SQLの計算層', '複数のSQLノード', 'SQLを解析して実行計画を立て、TiKVやTiFlashに処理を依頼します。トランザクションの調整も担います。'],
      pd: ['PD (Placement Driver)', '時刻の払い出し', '配置制御・スケジューリング', 'PDはタイムスタンプを発行し、Regionの配置を調整します。青い光線は制御用で、SQLの行データは通りません。'],
      tikv: ['TiKV', '分散ストレージ', 'RegionごとのRaft複製', '円筒の3本組は1つのRegionの投票ピアを表します。このモデルでは3ピアのうち2ピア以上の合意でログをコミットします。'],
      tiflash: ['TiFlash', '列指向の分析処理', 'リアルタイム分析・OLAP', 'TiKVのRaft learnerとしてデータを複製し、列指向の分析処理を担います。TiKVの多数決には参加しません。'],
    },
  },
  en: {
    launch: 'Metropolis', title: 'THE DISTRIBUTED DATABASE METROPOLIS',
    loading: 'Building the metropolis…', error: 'The metropolis could not be displayed.',
    exit: 'Back to 3D City', home: 'Overview', labels: 'Labels',
    pause: 'Pause city animation', play: 'Resume city animation',
    help: 'Drag or use the arrow keys to rotate. Pinch, scroll or use + and − to zoom. Choose a building or label to look inside. Use 1–4 to inspect a step and Home for the overview. Esc returns to City.',
    node: 'Node', voters: '3 voting peers', disclosure: 'MODEL / SIMULATED',
    districts: {
      tiproxy: ['TiProxy', 'Connection gateway', 'Session routing', 'Accepts client connections and routes sessions to available TiDB servers.'],
      tidb: ['TiDB', 'Distributed SQL', 'Compute nodes', 'Parses SQL, builds a plan and coordinates transactions and requests to TiKV or TiFlash.'],
      pd: ['PD (Placement Driver)', 'Timestamp oracle', 'Placement & scheduling', 'The beams represent control links. PD issues timestamps and coordinates Region placement. SQL rows never pass through PD.'],
      tikv: ['TiKV', 'Distributed storage', 'Raft groups per Region', 'Each trio represents the voting peers of one Region. In this model, two of the three voters form a quorum to commit a Raft log entry.'],
      tiflash: ['TiFlash', 'Real-time analytics', 'Columnar OLAP', 'Replicates data as a Raft learner for columnar analytics. It does not count toward the TiKV voting quorum.'],
    },
  },
}

// SPDX-License-Identifier: Apache-2.0

import type { District } from '../world/metropolis'
import type { Locale } from './catalog'

type Step = readonly [pin: string, title: string, explanation: string]
interface InteriorCopy {
  inside: string
  outside: string
  pause: string
  resume: string
  previous: string
  next: string
  choose: string
  example: string
  diagrams: Record<District, {
    title: string
    steps: readonly [Step, Step, Step, Step]
  }>
}

export const INTERIOR_COPY: Record<Locale, InteriorCopy> = {
  ja: {
    inside: '内部を見る', outside: '外観', pause: '処理例を一時停止', resume: '処理例を再生',
    previous: '前の工程', next: '次の工程', choose: '内部を見る地区', example: '処理例',
    diagrams: {
      tiproxy: {
        title: 'セッションの振り分け',
        steps: [
          ['接続', '新しい接続を受け付ける', '左のゲートにクライアントからの接続要求が届きます。'],
          ['稼働確認', '接続先の状態を確認する', '各TiDBサーバーからの情報をもとに、接続できる候補を絞ります。'],
          ['経路選択', '接続先を決める', '負荷などを考慮して、この例では中央のTiDBサーバーを選びます。'],
          ['中継', 'セッションを中継する', '選んだ経路を通って、SQLの要求と応答が両方向に流れます。'],
        ],
      },
      tidb: {
        title: 'SELECTの実行計画',
        steps: [
          ['構文解析', 'SQLを構文木に変換する', 'SELECT文を解析し、参照するテーブルや列を確認します。'],
          ['論理計画', '処理の順序を組み立てる', '絞り込みを早い段階に移すなど、論理計画を書き換えます。'],
          ['物理計画', '実行方法を選ぶ', '統計情報を使って候補のコストを見積もり、使う索引や読み方を決めます。'],
          ['実行', 'タスクを送り、結果を集める', '実行計画に従ってストレージに処理を依頼し、応答をまとめます。'],
        ],
      },
      pd: {
        title: 'タイムスタンプの発行',
        steps: [
          ['要求', 'TiDBから時刻の要求が届く', 'TiDBがPDのTSOにタイムスタンプを要求します。SQLの行データは通りません。'],
          ['物理時刻', 'ミリ秒単位の時刻を使う', 'タイムスタンプの上位46ビットは、Unix時刻をミリ秒で表します。'],
          ['論理時計', '同じミリ秒の要求に順序を付ける', '物理時刻が同じ間は、下位18ビットの論理カウンターを進めます。'],
          ['応答', 'タイムスタンプを返す', '物理時刻と論理カウンターを組み合わせ、単調に増加する値をTiDBに返します。'],
        ],
      },
      tikv: {
        title: '1つのRegionのRaft複製',
        steps: [
          ['Leader', 'リーダーがログを追加する', '中央のリーダーが書き込みを受け取り、現在の任期のRaftログに記録します。'],
          ['複製', 'フォロワーにログを送る', '左右のフォロワーに同じエントリーを送り、それぞれのログに追加します。'],
          ['過半数', '3ピア中2ピアで永続化を確認', '左のフォロワーから応答が届き、リーダー自身と合わせて過半数に達します。'],
          ['適用', 'ログをコミットして適用する', 'リーダーがコミット位置を進め、確定した変更をこのRegionの状態に反映します。'],
        ],
      },
      tiflash: {
        title: 'MPPによるグループ別集計',
        steps: [
          ['複製', 'TiKVから変更を受け取る', 'TiFlashはRaftのlearnerとして非同期に複製し、投票には参加しません。'],
          ['列スキャン', '必要な列だけを読み取る', '指定時点のデータがそろうと、グループのキーと合計する値の2列を読みます。'],
          ['交換', '部分集計を振り分ける', '並列に求めた小計を、同じキーが同じ集計先に届くように転送します。'],
          ['集計', 'キーごとに合計する', '届いた小計をキーごとに足し合わせ、集計結果をTiDBに返します。'],
        ],
      },
    },
  },
  en: {
    inside: 'Inside', outside: 'Exterior', pause: 'Pause example', resume: 'Play example',
    previous: 'Previous step', next: 'Next step', choose: 'Choose a district to inspect', example: 'Example',
    diagrams: {
      tiproxy: {
        title: 'Session routing',
        steps: [
          ['Connect', 'Accept a new connection', 'A client connection request arrives at the gateway on the left.'],
          ['Health', 'Check backend health', 'TiProxy uses status information to identify available TiDB servers.'],
          ['Route', 'Choose a backend', 'TiProxy considers factors such as load and selects the middle server in this example.'],
          ['Relay', 'Relay the session', 'SQL requests and responses travel in opposite directions along the selected path.'],
        ],
      },
      tidb: {
        title: 'Planning a SELECT',
        steps: [
          ['Parse', 'Build the syntax tree', 'TiDB parses the SELECT statement and checks its table and column references.'],
          ['Logical plan', 'Rewrite the logical plan', 'Rules can move a filter earlier in the plan to reduce the number of rows processed.'],
          ['Physical plan', 'Choose a physical plan', 'TiDB uses statistics to estimate costs and choose an access path.'],
          ['Execute', 'Dispatch tasks and gather results', 'TiDB sends work to storage nodes and combines their responses.'],
        ],
      },
      pd: {
        title: 'Timestamp allocation',
        steps: [
          ['Request', 'Receive a timestamp request', 'TiDB contacts the timestamp oracle in PD. SQL rows never pass through PD.'],
          ['Physical', 'Read physical time', 'The upper 46 bits of a timestamp represent Unix time in milliseconds.'],
          ['Logical', 'Order requests within a millisecond', 'While physical time stays the same, the 18-bit logical counter advances.'],
          ['Reply', 'Return the timestamp', 'PD combines both parts and returns monotonically increasing timestamps to TiDB.'],
        ],
      },
      tikv: {
        title: 'Raft replication in one Region',
        steps: [
          ['Leader', 'Append a log entry', 'The leader in the middle records a write in its Raft log for the current term.'],
          ['Replicate', 'Send the entry to both followers', 'Each follower appends the same entry to its own log.'],
          ['Quorum', 'Confirm persistence on two of three peers', 'The left follower acknowledges the entry. Together with the leader, it forms a majority.'],
          ['Apply', 'Commit and apply the entry', 'The leader advances its commit index and applies the change to this Region’s state.'],
        ],
      },
      tiflash: {
        title: 'Grouped sums with MPP',
        steps: [
          ['Replicate', 'Receive changes from TiKV', 'TiFlash replicates data asynchronously as a non-voting Raft learner.'],
          ['Scan', 'Read only the required columns', 'Once the snapshot is ready, workers scan the grouping key and the value to sum.'],
          ['Exchange', 'Redistribute partial sums', 'Workers compute subtotals in parallel and send matching keys to the same destination.'],
          ['Aggregate', 'Sum each group', 'Workers combine the subtotals by key and send the grouped results to TiDB.'],
        ],
      },
    },
  },
}

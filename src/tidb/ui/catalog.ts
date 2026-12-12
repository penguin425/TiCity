// SPDX-License-Identifier: Apache-2.0

export type Locale = 'ja' | 'en'

export const DEFAULT_LOCALE: Locale = 'ja'
export const LOCALE_STORAGE_KEY = 'ticity:lang'

export interface LocaleStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface NavigationMessages {
  city: string
  machine: string
  diagnose: string
  source: string
  day: string
  night: string
  model: string
  ariaLabel: string
  openGuide: string
  relatedSurfaces: string
  switchToDay: string
  switchToNight: string
  appearance: string
  appearanceTiDB: string
  appearanceClassic: string
}

export interface CityCopy {
  skip: string
  qps: string
  txn: string
  regions: string
  trace: string
  protocol: Readonly<Record<'1pc' | 'async_commit' | '2pc', string>>
  protocolSummary: string
  none: string
  succeeded: string
  committed: string
  rolledBack: string
  failed: string
  playing: string
  paused: string
  orbit: string
  fly: string
  walk: string
  sound: string
  inspect: string
  showInspect: string
  hideInspect: string
  panel: string
  showPanel: string
  hidePanel: string
  canvas: string
  hint: Readonly<Record<'orbit' | 'fly' | 'walk', string>>
  selected: string
  noWebgl: string
  startupError: string
  movement: Readonly<Record<
    'flyControls' | 'walkControls' | 'forward' | 'backward' | 'left' |
    'right' | 'ascend' | 'descend' | 'sprint',
    string
  >>
  legend: Readonly<Record<'sql' | 'tso' | 'txn2pc' | 'raft' | 'kv' | 'tiflash', string>>
  legendLabel: string
}

export interface DashboardCopy {
  title: string
  ariaLabel: string
  show: string
  hide: string
  showAria: string
  hideAria: string
  help: string
  modelTime: string
  running: string
  paused: string
  history: string
  unavailable: string
  awaitingWindow: string
  tiflashUnavailable: string
  rateWindow: (seconds: string) => string
  regionsHealthy: string
  versions: string
  metric: Readonly<Record<'statements' | 'commits' | 'raft' | 'regions' | 'gc' | 'tiflash', string>>
  metricHelp: Readonly<Record<'statements' | 'commits' | 'raft' | 'regions' | 'gc' | 'tiflash', string>>
  boundary: string
  sampling: string
}

export interface Messages {
  appName: string
  citySubtitle: string
  language: string
  japanese: string
  english: string
  sqlTitle: string
  sqlHelp: string
  sqlPlaceholder: string
  analyze: string
  clear: string
  route: string
  routePlanes: Readonly<Record<'data' | 'control' | 'transaction' | 'replication', string>>
  routeHelp: string
  modelPlan: string
  warning: string
  supported: string
  unsupported: string
  invalid: string
  noAnalysis: string
  noResultRows: string
  sqlMemoryOnly: string
  sqlTooLong: string
  tourTitle: string
  previous: string
  next: string
  chapter: string
  modelBadge: string
  modelDisclosure: string
  legalTitle: string
  legalAttribution: string
  legalIndependence: string
  legalPrivacy: string
  projectLicense: string
  projectNotice: string
  thirdPartyLicenses: string
  machineTitle: string
  machineSubtitle: string
  emptyTrace: string
  play: string
  pause: string
  step: string
  reset: string
  event: string
  simulatedTiming: string
  diagnoseTitle: string
  diagnoseSubtitle: string
  modelLabel: string
  noRows: string
  symptomGuides: string
  realClusterCheck: string
  navigation: NavigationMessages
  city: CityCopy
  dashboard: DashboardCopy
}

const ja: Messages = {
  appName: 'TiCity',
  citySubtitle: '分散SQLデータベースの内部を歩いて学ぶ',
  language: '言語',
  japanese: '日本語',
  english: 'English',
  sqlTitle: 'SQL経路ラボ',
  sqlHelp: '対応する単一statementを分類し、モデル上の経路と計画だけを表示します。',
  sqlPlaceholder: 'SELECT * FROM accounts WHERE id = 42;',
  analyze: '経路を解析',
  clear: 'クリア',
  route: 'モデル経路',
  routePlanes: {
    data: 'SQL・KV要求と応答',
    control: 'TSO・Regionメタデータ制御',
    transaction: 'トランザクションcommit protocol',
    replication: 'Raft・learner複製',
  },
  routeHelp: '矢印は個々のイベントの送信元と送信先です。制御・commit・複製はデータ要求と別の経路で、表示順は通信の直列接続を意味しません。',
  modelPlan: 'モデル計画',
  warning: '注意',
  supported: '対応',
  unsupported: '未対応',
  invalid: '無効',
  noAnalysis: 'SQLを入力して経路を解析してください。',
  noResultRows: '結果行は生成しません。この画面はSQL実行環境ではありません。',
  sqlMemoryOnly: 'SQLはこのタブのメモリだけに保持され、保存・送信されません。',
  sqlTooLong: '64 KiBを超えたため、入力を受け付けませんでした。編集するかクリアしてください。',
  tourTitle: 'ガイドツアー',
  previous: '前へ',
  next: '次へ',
  chapter: '章',
  modelBadge: 'MODEL / SIMULATED',
  modelDisclosure: 'これはTiDBの学習用モデルです。実クラスタやエミュレーターではありません。',
  legalTitle: '帰属とモデルの範囲',
  legalAttribution: 'Apache-2.0のPGSimCityから派生し、同じライセンスで提供します。',
  legalIndependence: 'PingCAP, Inc.とは独立した教育プロジェクトで、公式製品・承認・後援を示すものではありません。',
  legalPrivacy: '入力SQLを保存・外部送信せず、実データへ接続しません。',
  projectLicense: 'Apache-2.0ライセンス',
  projectNotice: 'NOTICE / 帰属',
  thirdPartyLicenses: '第三者ライセンス',
  machineTitle: 'TiCity Machine',
  machineSubtitle: '同じtraceを層ごとに再生し、2PCとRaft commitを分けて観察します。',
  emptyTrace: '再生できるイベントはありません。',
  play: '再生',
  pause: '一時停止',
  step: '1ステップ',
  reset: '先頭へ',
  event: 'イベント',
  simulatedTiming: '時間軸は説明用に縮尺されたモデル値です。',
  diagnoseTitle: 'TiCity Diagnose',
  diagnoseSubtitle: '同じシミュレーション状態を、運用診断に近い表へ投影します。',
  modelLabel: 'MODEL / SIMULATED',
  noRows: '該当するモデル行はありません。',
  symptomGuides: '症状から調べる',
  realClusterCheck: '実クラスタで確認するSQL例',
  navigation: {
    city: '3D俯瞰',
    machine: '2D構成図',
    diagnose: '診断',
    source: 'GitHub',
    day: '昼',
    night: '夜',
    model: 'TiDB v8.5 LTS 教育モデル',
    ariaLabel: '主要ナビゲーション',
    openGuide: 'ガイドを開きます。自由入力したSQLは引き継ぎません。',
    relatedSurfaces: '関連画面',
    switchToDay: '昼テーマに切り替える',
    switchToNight: '夜テーマに切り替える',
    appearance: '配色',
    appearanceTiDB: 'TiDB フレッシュ',
    appearanceClassic: 'クラシック',
  },
  city: {
    skip: 'メインコンテンツへ移動',
    qps: 'QPS',
    txn: '取引',
    regions: 'Region数',
    trace: '再生位置',
    protocol: { '1pc': '1PC', async_commit: 'Async Commit', '2pc': '2PC' },
    protocolSummary: '1PC / Async / 2PC',
    none: 'なし',
    succeeded: '成功',
    committed: 'コミット完了',
    rolledBack: 'ロールバック',
    failed: '失敗',
    playing: '再生中',
    paused: '一時停止中',
    orbit: '俯瞰',
    fly: '飛行',
    walk: '歩行',
    sound: '音',
    inspect: '内部',
    showInspect: '現在の詳細ラボを開く',
    hideInspect: '現在の詳細ラボを閉じる',
    panel: '操作',
    showPanel: '操作パネルを開く',
    hidePanel: '操作パネルを閉じる',
    canvas: 'TiCityの対話型3Dアーキテクチャ。画面上の表示切替またはキーボードで探索できます。',
    hint: {
      orbit: 'ドラッグ: 回転 · ホイール: ズーム · 建物をクリック: 詳細',
      fly: 'ドラッグ: 視点 · WASD: 移動 · スペース/E: 上昇 · Q: 下降 · ホイール: 速度',
      walk: 'ドラッグ: 視点 · WASD: 歩行 · Shift: 高速移動',
    },
    selected: '選択したコンポーネント',
    noWebgl: 'WebGL2を開始できませんでした。モデルと解説UIは引き続き利用できます。',
    startupError: 'TiCityを起動できませんでした。ブラウザコンソールを確認してください。',
    movement: {
      flyControls: '飛行移動',
      walkControls: '歩行移動',
      forward: '前へ移動',
      backward: '後ろへ移動',
      left: '左へ移動',
      right: '右へ移動',
      ascend: '上昇',
      descend: '下降',
      sprint: '高速移動',
    },
    legend: {
      sql: 'SQL / データ経路',
      tso: 'TSO / メタデータ制御',
      txn2pc: 'トランザクション commit',
      raft: 'Region Raft',
      kv: 'KV / MVCC',
      tiflash: 'TiFlash / MPP',
    },
    legendLabel: '意味を表す色',
  },
  dashboard: {
    title: 'ダッシュボード',
    ariaLabel: 'モデルダッシュボード',
    show: '指標を表示',
    hide: '指標を隠す',
    showAria: 'モデルダッシュボードの指標を表示する',
    hideAria: 'モデルダッシュボードの指標を隠す',
    help: '指標の読み方',
    modelTime: 'モデル時刻',
    running: '進行中',
    paused: '一時停止',
    history: 'モデル時間の履歴',
    unavailable: '—',
    awaitingWindow: '集計中',
    tiflashUnavailable: 'TiFlash 未利用',
    rateWindow: (seconds) => `背景負荷 · ${seconds} / 5 モデル秒`,
    regionsHealthy: '正常 / 全Region',
    versions: 'GC待機バージョン',
    metric: {
      statements: 'SQL · statement/秒',
      commits: 'COMMIT · 件/秒',
      raft: 'Raft log · entry/秒',
      regions: '正常なRegion',
      gc: 'GC backlog · バージョン',
      tiflash: 'TiFlash lag · モデル秒',
    },
    metricHelp: {
      statements: '背景負荷による直近5モデル秒のstatement増分を、観測したモデル時間で割った値です。設定QPSや明示的なシナリオの実行回数とは別の値です。',
      commits: '背景負荷による直近5モデル秒のcommit増分を、観測したモデル時間で割った値です。明示的なシナリオの実行やRaft commitとは別のカウンターです。',
      raft: '背景負荷による直近5モデル秒のRaft log entry増分を、観測時間で割った値です。明示的なシナリオの実行やWALのバイト量は含みません。',
      regions: '同じモデル状態にある正常なRegion数と、全Region数です。',
      gc: '同じモデル状態にあるGC backlogのバージョン数です。PostgreSQLのdirty bufferとは別の指標です。',
      tiflash: 'TiFlash learnerで最古の未適用バッチが待ったモデル秒数です。TiKV voterのquorumとは別の状態です。',
    },
    boundary: 'MODEL / SIMULATED — 学習用モデルの値です。実クラスタの監視値やベンチマークではありません。',
    sampling: '小さなグラフは、このページで観測したモデル時間の履歴です。一時停止するとモデル時間の履歴も止まり、リセットすると履歴を消去します。',
  },
}

const en: Messages = {
  appName: 'TiCity',
  citySubtitle: 'Walk through the internals of a distributed SQL database',
  language: 'Language',
  japanese: '日本語',
  english: 'English',
  sqlTitle: 'SQL route lab',
  sqlHelp: 'Classifies one supported statement and shows only its model route and plan.',
  sqlPlaceholder: 'SELECT * FROM accounts WHERE id = 42;',
  analyze: 'Analyze route',
  clear: 'Clear',
  route: 'Model route',
  routePlanes: {
    data: 'SQL and KV requests / responses',
    control: 'TSO and Region metadata control',
    transaction: 'Transaction commit protocols',
    replication: 'Raft and learner replication',
  },
  routeHelp: 'Each arrow shows one event source and target. Control, commit, and replication use separate paths from data requests; list order does not connect these hops into one pipeline.',
  modelPlan: 'Model plan',
  warning: 'Notice',
  supported: 'Supported',
  unsupported: 'Unsupported',
  invalid: 'Invalid',
  noAnalysis: 'Enter SQL to analyze its route.',
  noResultRows: 'No result rows are generated. This surface does not execute SQL.',
  sqlMemoryOnly: 'SQL stays only in this tab’s memory. It is neither saved nor sent.',
  sqlTooLong: 'Input over 64 KiB was rejected. Edit or clear the SQL before analyzing.',
  tourTitle: 'Guided tour',
  previous: 'Previous',
  next: 'Next',
  chapter: 'Chapter',
  modelBadge: 'MODEL / SIMULATED',
  modelDisclosure: 'This is an educational TiDB model, not a real cluster or emulator.',
  legalTitle: 'Attribution and model limits',
  legalAttribution: 'Derived from Apache-2.0 PGSimCity and distributed under the same license.',
  legalIndependence: 'An independent educational project; it is not affiliated with, endorsed by, or sponsored by PingCAP, Inc.',
  legalPrivacy: 'Entered SQL is never persisted or sent, and this site does not connect to real data.',
  projectLicense: 'Apache-2.0 license',
  projectNotice: 'NOTICE / attribution',
  thirdPartyLicenses: 'Third-party licenses',
  machineTitle: 'TiCity Machine',
  machineSubtitle: 'Replay one trace by layer and keep 2PC separate from Raft commit.',
  emptyTrace: 'There are no events to replay.',
  play: 'Play',
  pause: 'Pause',
  step: 'Step',
  reset: 'Reset',
  event: 'Event',
  simulatedTiming: 'The timeline uses scaled model timing for explanation.',
  diagnoseTitle: 'TiCity Diagnose',
  diagnoseSubtitle: 'Project the same simulation state into operations-oriented tables.',
  modelLabel: 'MODEL / SIMULATED',
  noRows: 'There are no matching model rows.',
  symptomGuides: 'Start from a symptom',
  realClusterCheck: 'Example SQL for a real cluster',
  navigation: {
    city: '3D City',
    machine: '2D Machine',
    diagnose: 'Diagnose',
    source: 'GitHub',
    day: 'Day',
    night: 'Night',
    model: 'TiDB v8.5 LTS teaching model',
    ariaLabel: 'Primary navigation',
    openGuide: 'Open a guided scenario. Workbench SQL stays on this page.',
    relatedSurfaces: 'Related surfaces',
    switchToDay: 'Switch to day theme',
    switchToNight: 'Switch to night theme',
    appearance: 'Palette',
    appearanceTiDB: 'TiDB Fresh',
    appearanceClassic: 'Classic',
  },
  city: {
    skip: 'Skip to main content',
    qps: 'QPS',
    txn: 'Txn',
    regions: 'Regions',
    trace: 'Trace',
    protocol: { '1pc': '1PC', async_commit: 'Async Commit', '2pc': '2PC' },
    protocolSummary: '1PC / Async / 2PC',
    none: 'none',
    succeeded: 'success',
    committed: 'commit',
    rolledBack: 'rollback',
    failed: 'failed',
    playing: 'Playing',
    paused: 'Paused',
    orbit: 'Orbit',
    fly: 'Fly',
    walk: 'Walk',
    sound: 'Sound',
    inspect: 'Inspect',
    showInspect: 'Open the active detail lab',
    hideInspect: 'Close the active detail lab',
    panel: 'Panel',
    showPanel: 'Open control panel',
    hidePanel: 'Close control panel',
    canvas: 'TiCity interactive 3D architecture. Use the view controls or keyboard to explore.',
    hint: {
      orbit: 'Drag: orbit · wheel: zoom · click a building: inspect',
      fly: 'Drag: look · WASD: move · Space/E: ascend · Q: descend · wheel: speed',
      walk: 'Drag: look · WASD: walk · Shift: move faster',
    },
    selected: 'Selected component',
    noWebgl: 'WebGL2 could not start. The model and explanatory interface remain available.',
    startupError: 'TiCity could not start. See the browser console for details.',
    movement: {
      flyControls: 'Fly movement',
      walkControls: 'Walk movement',
      forward: 'Move forward',
      backward: 'Move backward',
      left: 'Move left',
      right: 'Move right',
      ascend: 'Ascend',
      descend: 'Descend',
      sprint: 'Move faster',
    },
    legend: {
      sql: 'SQL / data route',
      tso: 'TSO / metadata control',
      txn2pc: 'Transaction commit',
      raft: 'Region Raft',
      kv: 'KV / MVCC',
      tiflash: 'TiFlash / MPP',
    },
    legendLabel: 'Semantic colours',
  },
  dashboard: {
    title: 'Dashboard',
    ariaLabel: 'Model dashboard',
    show: 'Show metrics',
    hide: 'Hide metrics',
    showAria: 'Show model dashboard metrics',
    hideAria: 'Hide model dashboard metrics',
    help: 'About these metrics',
    modelTime: 'Model time',
    running: 'Running',
    paused: 'Paused',
    history: 'Model-time history',
    unavailable: '—',
    awaitingWindow: 'Collecting',
    tiflashUnavailable: 'TiFlash unavailable',
    rateWindow: (seconds) => `Background load · ${seconds} / 5 model s`,
    regionsHealthy: 'healthy / total Regions',
    versions: 'versions awaiting GC',
    metric: {
      statements: 'SQL · statements/s',
      commits: 'COMMIT · commits/s',
      raft: 'Raft log · entries/s',
      regions: 'Healthy Regions',
      gc: 'GC backlog · versions',
      tiflash: 'TiFlash lag · model s',
    },
    metricHelp: {
      statements: 'Background-load statement-counter growth during up to five observed model seconds, divided by the observed interval. Configured QPS and explicit scenario execution are separate.',
      commits: 'Background-load commit-counter growth during up to five observed model seconds, divided by the observed interval. Explicit scenario execution and Raft commits are separate.',
      raft: 'Background-load Raft-log-entry growth during up to five observed model seconds, divided by the observed interval. Explicit scenario execution and WAL byte counts are excluded.',
      regions: 'Healthy and total Region counts from the same model state.',
      gc: 'GC-backlog version count from the same model state. This is a different metric from PostgreSQL dirty buffers.',
      tiflash: 'TiFlash learner lag measures the age of the oldest pending batch in model seconds. It is separate from TiKV voter quorum.',
    },
    boundary: 'MODEL / SIMULATED — Educational model values, not live-cluster monitoring or a benchmark.',
    sampling: 'Sparklines show model-time history observed on this page. Pausing freezes the model-time history; resetting clears it.',
  },
}

export const CATALOG = { ja, en } satisfies Record<Locale, Messages>

export function isLocale(value: unknown): value is Locale {
  return value === 'ja' || value === 'en'
}

function browserSearch(): string {
  return typeof window === 'undefined' ? '' : window.location.search
}

function browserStorage(): LocaleStorage | undefined {
  if (typeof window === 'undefined') return undefined
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

export function resolveLocale(
  search = browserSearch(),
  storage: LocaleStorage | undefined = browserStorage(),
): Locale {
  const fromUrl = new URLSearchParams(search).get('lang')
  if (isLocale(fromUrl)) return fromUrl
  try {
    const stored = storage?.getItem(LOCALE_STORAGE_KEY)
    if (isLocale(stored)) return stored
  } catch {
    // A disabled storage API must not prevent the static application booting.
  }
  return DEFAULT_LOCALE
}

export function persistLocale(
  locale: Locale,
  storage: LocaleStorage | undefined = browserStorage(),
): void {
  try {
    storage?.setItem(LOCALE_STORAGE_KEY, locale)
  } catch {
    // Language still changes for this page when private-mode storage rejects.
  }
}

export function message<K extends keyof Messages>(locale: Locale, key: K): Messages[K] {
  return CATALOG[locale][key]
}


/** Classifier messages are stable, literal-free model metadata. The view
 * translates them without modifying the receipt or retaining SQL input. */
const SQL_EXPLANATION_COPY: Readonly<Record<string, { ja: string; en: string }>> = {
  'Primary-key literals must match the demo integer or string key type without coercion.': {
    ja: '主キーのリテラルは、demo の整数型または文字列型に一致する必要があります。型変換が必要な値は未対応です。',
    en: 'Primary-key literals must match the demo integer or string key type without coercion.',
  },
  'Executable comments and optimizer hints are outside the current route model.': {
    ja: '実行可能コメントと optimizer hint は、この経路モデルの対応範囲外です。',
    en: 'Executable comments and optimizer hints are outside the current route model.',
  },
  'Only the built-in demo tables in the demo schema are modeled.': {
    ja: '対応範囲は demo schema に定義した学習用テーブルです。他の schema や未定義テーブルは未対応です。',
    en: 'Only the built-in demo tables in the demo schema are modeled.',
  },
  'Only column, wildcard, and simple aggregate projections are modeled.': {
    ja: 'SELECT の対応範囲は列、ワイルドカード、単純な集約です。複雑な式や出力先指定は未対応です。',
    en: 'Only column, wildcard, and simple aggregate projections are modeled.',
  },
  'ORDER BY, LIMIT, and extra statement clauses are outside the current route model.': {
    ja: 'ORDER BY、LIMIT、追加の statement clause は、この経路モデルの対応範囲外です。',
    en: 'ORDER BY, LIMIT, and extra statement clauses are outside the current route model.',
  },
  'Only simple non-primary-key UPDATE assignments are modeled.': {
    ja: 'UPDATE の対応範囲は、主キー以外の列への単純な代入です。主キー移動や複雑な式は未対応です。',
    en: 'Only simple non-primary-key UPDATE assignments are modeled.',
  },
  'Only plain EXPLAIN around one supported DML statement is modeled.': {
    ja: '対応範囲は、対応する 1 つの DML statement に対する通常の EXPLAIN です。追加オプションは未対応です。',
    en: 'Only plain EXPLAIN around one supported DML statement is modeled.',
  },
  'Only one FROM table with an optional alias is modeled.': {
    ja: '対応範囲は、1 つのテーブルと任意の alias です。複数テーブルの FROM は未対応です。',
    en: 'Only one FROM table with an optional alias is modeled.',
  },
  'Only positive column/literal comparisons combined with AND are modeled.': {
    ja: '対応範囲は、列とリテラルの肯定的な比較を AND で結ぶ条件です。NOT、OR、複雑な条件式は未対応です。',
    en: 'Only positive column/literal comparisons combined with AND are modeled.',
  },
  'Column qualifiers must refer to the selected table or its alias.': {
    ja: '列の修飾名は、選択したテーブルまたはその alias に一致する必要があります。',
    en: 'Column qualifiers must refer to the selected table or its alias.',
  },
  'DISTINCT, HAVING, and unsupported aggregate expressions are outside the current route model.': {
    ja: 'DISTINCT、HAVING、複雑な集約式は、この経路モデルの対応範囲外です。',
    en: 'DISTINCT, HAVING, and unsupported aggregate expressions are outside the current route model.',
  },
  'Modeled as a scalar aggregate with TiFlash partial aggregation and final aggregation in the TiDB root task.': {
    ja: 'scalar 集約のモデルです。TiFlash で部分集約し、TiDB の root task で最終集約します。',
    en: 'Modeled as a scalar aggregate with TiFlash partial aggregation and final aggregation in the TiDB root task.',
  },
  'Modeled as a grouped aggregate with TiFlash partial aggregation, HashPartition exchange, and TiFlash final aggregation.': {
    ja: 'GROUP BY 集約のモデルです。TiFlash の部分集約、HashPartition exchange、TiFlash の最終集約を示します。',
    en: 'Modeled as a grouped aggregate with TiFlash partial aggregation, HashPartition exchange, and TiFlash final aggregation.',
  },
  'Locking reads are outside the current route model.': {
    ja: 'ロック付き読み取りは、この経路モデルの対応範囲外です。',
    en: 'Locking reads are outside the current route model.',
  },
}

export function sqlExplanation(locale: Locale, explanation: string): string {
  const wrapper = 'Modeled EXPLAIN wrapper: '
  if (explanation.startsWith(wrapper)) {
    const prefix = locale === 'ja' ? 'モデルの EXPLAIN ラッパー: ' : wrapper
    return prefix + sqlExplanation(locale, explanation.slice(wrapper.length))
  }
  const copy = SQL_EXPLANATION_COPY[explanation]
  if (copy) return copy[locale]
  const unsupported = explanation.match(/^(JOIN|UNION|INTERSECT|EXCEPT|WINDOW|OVER) is outside the current route model\.$/)
  if (locale === 'ja' && unsupported) return `${unsupported[1]} は、この経路モデルの対応範囲外です。`
  return explanation
}

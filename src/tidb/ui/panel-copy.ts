// SPDX-License-Identifier: Apache-2.0

import type { Locale } from './catalog'
import type { PanelId } from './panel-layout'

interface PanelCopy {
  names: Record<PanelId, string>
  layout: string
  title: string
  edit: string
  move: string
  resize: string
  minimize: string
  restore: string
  hideAll: string
  showAll: string
  reset: string
  done: string
  close: string
  hint: string
}

export const PANEL_COPY: Record<Locale, PanelCopy> = {
  ja: {
    names: {
      navigation: 'ナビ・視点', dashboard: '指標', controls: '操作・SQL',
      lab: '詳細', trace: 'トレース', movement: '移動キー',
    },
    layout: '配置', title: 'パネルの配置', edit: '移動・サイズ変更',
    move: '移動', resize: 'サイズ変更', minimize: '最小化', restore: '元に戻す',
    hideAll: '街だけを表示', showAll: 'パネルを表示', reset: '配置をリセット',
    done: '完了', close: '閉じる',
    hint: '上部をドラッグして移動、右下でサイズ変更。矢印キーでも操作できます。',
  },
  en: {
    names: {
      navigation: 'Navigation', dashboard: 'Metrics', controls: 'Controls & SQL',
      lab: 'Details', trace: 'Trace', movement: 'Movement',
    },
    layout: 'Layout', title: 'Panel layout', edit: 'Move & resize',
    move: 'Move', resize: 'Resize', minimize: 'Minimize', restore: 'Restore',
    hideAll: 'Show city only', showAll: 'Show panels', reset: 'Reset layout',
    done: 'Done', close: 'Close',
    hint: 'Drag the top to move or the lower right to resize. Arrow keys work on either handle.',
  },
}

import type { Register } from 'claude-code'

export const register: Register = on => {
  // モジュール内の変数はリロードのたびに 0 に戻る（残したいなら $.state / $.store を使う）
  let count = 0

  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    count += 1
    const mark = result.deny !== undefined ? 'denied' : result.isError ? 'error' : 'ok'
    $.ui.status(`#${count} ${e.tool} (${mark})`)
    return result
  }).catch(($, e, next) => next(e)) // 表示に失敗してもツール呼び出し自体は止めない
}

// 型だけを読み込む（実行時には空なので import type にする）
import type { Register } from "claude-code";

// mod の読み込み時（とリロードのたび）にエンジンが呼ぶ関数
export const register: Register = (on) => {
  // ツールの呼び出し回数（リロードすると 0 に戻る）
  let count = 0;

  // すべてのツール呼び出しにフックする
  on("tool.call", async ($, e, next) => {
    // ツールを実際に実行して結果を受け取る
    const result = await next(e);

    // *** ここが PostToolUse と同じタイミング ***

    // カウントを足す
    count += 1;

    // 拒否された / エラーで終わった / 成功した、を判定する
    const mark =
      result.deny !== undefined ? "denied" : result.isError ? "error" : "ok";

    // ステータスラインに「回数・ツール名・結果」を表示する
    $.ui.status(`#${count} ${e.tool} (${mark})`);

    // 結果をそのまま返す（返さないとモデルに届かない）
    return result;
  })
    // フックが失敗しても、ツールの呼び出し自体は止めずに通す
    .catch(($, e, next) => next(e));
};

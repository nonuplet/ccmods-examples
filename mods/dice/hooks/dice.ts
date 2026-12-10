// 型だけを読み込む（実行時には空なので import type にする）
import type { Register } from "claude-code";

// 振れる個数と面数の上限（出力が長くなりすぎないように）
const MAX_COUNT = 100;
const MAX_SIDES = 1000;

// "2d6+1" のような表記。個数と補正は省略できる（"d20" や "3d6"）
const NOTATION = /^(\d*)d(\d+)([+-]\d+)?$/i;

// 1〜sides の整数を一様に返す
// （mod の実行環境には Node はないが、Web の crypto は使える）
const roll = (sides: number): number => {
  const buf = new Uint32Array(1);
  // 2^32 が sides で割り切れない余りの部分を捨てて、偏りをなくす
  const limit = 2 ** 32 - (2 ** 32 % sides);
  let n: number;
  do n = crypto.getRandomValues(buf)[0] ?? 0;
  while (n >= limit);
  return (n % sides) + 1;
};

// mod の読み込み時（とリロードのたび）にエンジンが呼ぶ関数
export const register: Register = (on) => {
  // セッション開始時に /dice コマンドを登録する
  on("session.start", async ($, e, next) => {
    await $.command.register({
      name: "dice",
      description: "サイコロを振る（例: /dice 2d6+1）",
      // 引数の形を、コマンド名の後ろに薄く表示する
      argumentHint: "[NdM[+K]]",
    });
    return next(e);
  });

  // /dice が実行されたときの処理。next を呼ばずに自分で答える
  on("command.run", { command: "dice" }, ($, e) => {
    // 引数なしなら 6 面ダイスを 1 個
    const notation = e.args.trim() || "1d6";

    const m = NOTATION.exec(notation);
    if (!m) {
      return {
        text: `書式が違います: "${notation}"（例: 1d6, 2d6+1, d20）`,
        isTextDisplayOnly: true,
      };
    }

    const count = m[1] === "" ? 1 : Number(m[1]);
    const sides = Number(m[2]);
    const bonus = m[3] === undefined ? 0 : Number(m[3]);

    if (count < 1 || count > MAX_COUNT || sides < 2 || sides > MAX_SIDES) {
      return {
        text: `個数は 1〜${MAX_COUNT}、面数は 2〜${MAX_SIDES} で指定してください`,
        isTextDisplayOnly: true,
      };
    }

    const rolls = Array.from({ length: count }, () => roll(sides));
    const total = rolls.reduce((a, b) => a + b, 0) + bonus;
    const bonusText = bonus === 0 ? "" : bonus > 0 ? ` +${bonus}` : ` ${bonus}`;

    return {
      // 例: 🎲 2d6+1: [3, 5] +1 = 9
      text: `🎲 ${notation}: [${rolls.join(", ")}]${bonusText} = ${total}`,
      // 結果は人が見るためだけのもの。モデルへのリクエストには含めない
      isTextDisplayOnly: true,
    };
  });
};

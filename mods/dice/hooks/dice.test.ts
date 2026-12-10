import { expect, test } from "claude-code/testing";

// 人がプロンプトで /dice <args> と打ったときと同じ入力を作る
const typed = (args: string) =>
  ({
    command: "dice",
    args,
    origin: { kind: "composer" },
    presentation: { isFullscreen: false, columns: 80 },
  }) as const;

test("2d6+1 は 2 個の出目と合計を返す", async ($) => {
  const { text } = await $.command.run(typed("2d6+1"));
  const m = /^🎲 2d6\+1: \[(\d+), (\d+)\] \+1 = (\d+)$/.exec(text ?? "");
  expect(m).not.toBeNull();
  const [a, b, total] = m!.slice(1).map(Number);
  expect(a! >= 1 && a! <= 6 && b! >= 1 && b! <= 6).toBe(true);
  expect(total).toBe(a! + b! + 1);
});

test("引数なしは 1d6", async ($) => {
  const { text } = await $.command.run(typed(""));
  expect(text).toMatch(/^🎲 1d6: \[[1-6]\] = [1-6]$/);
});

test("書式が違えばエラーを返す", async ($) => {
  const { text } = await $.command.run(typed("abc"));
  expect(text).toMatch(/^書式が違います/);
});

test("上限を超えればエラーを返す", async ($) => {
  const { text } = await $.command.run(typed("101d6"));
  expect(text).toMatch(/^個数は/);
});

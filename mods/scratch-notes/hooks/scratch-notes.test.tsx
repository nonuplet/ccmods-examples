import type { On } from "claude-code";
import { expect, mock, test } from "claude-code/testing";

const CWD = "/work/demo";

// 対話セッションの開始と同じ入力
const start = { cwd: CWD, surface: "terminal", isInteractive: true } as const;

// 人がプロンプトで /note <args> と打ったときと同じ入力
const typed = (args: string) =>
  ({
    command: "note",
    args,
    origin: { kind: "composer" },
    presentation: { isFullscreen: false, columns: 80 },
  }) as const;

// ペインを描くときの入力
const PANE = {
  plugin: "scratch-notes",
  surface: "terminal",
  component: "Pane",
  requestId: "scratch-notes",
  props: {
    title: "Notes",
    isFocused: true,
    bodyColumns: 60,
    placement: "dock",
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const;

// mod の下にいるエンジンの代わりを用意する。
// $ の呼び出しには { value } で、イベントにはそのイベントの結果の形で答える
const setup = (on: On, stored: Record<string, unknown> = {}) => {
  mock.store(on, stored);
  mock.clock(on, { now: 1_000 });
  on("session.cwd", () => ({ value: CWD }));
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("command.register", () => ({ value: { command: "note" } }));
  on("ui.open", () => ({ value: { isPlaced: true } }));

  // 入力欄に流し込まれた文字列を集める
  const filled: string[] = [];
  on("prompt.fill", (_, e) => {
    filled.push(e.text);
    return { isFilled: true, text: e.text, cursor: e.text.length };
  });

  return { filled };
};

test("メモがなければ案内を表示する", async ($, on) => {
  setup(on);
  await $.session.start(start);

  const ui = await $.ui.mount(PANE);
  expect((await ui.find({ type: "Text" }))?.text).toBe("メモはまだありません。");
  await ui.unmount();
});

test("/note で追加したメモがペインに出て、$.store にも残る", async ($, on) => {
  setup(on);
  await $.session.start(start);

  const { text } = await $.command.run(typed("README を直す"));
  expect(text).toBe("メモを追加しました（1 件）");

  // 次のセッションを始め直し、$.store から読み直しても残っていることを確かめる
  await $.session.start(start);

  const ui = await $.ui.mount(PANE);
  expect((await ui.find({ type: "Text", text: /README/ }))?.text).toBe("README を直す");
  await ui.unmount();
});

test("引数なしの /note はペインを開くだけ", async ($, on) => {
  setup(on);
  await $.session.start(start);

  const { text } = await $.command.run(typed(""));
  expect(text).toBe("メモのペインを開きました（0 件）");
});

test("保存済みのメモを読み込み、壊れた値は捨てる", async ($, on) => {
  setup(on, {
    [`notes:${CWD}`]: [{ id: "a", text: "前回のメモ", createdAt: 1 }, { broken: true }],
  });
  await $.session.start(start);

  const { text } = await $.command.run(typed(""));
  expect(text).toBe("メモのペインを開きました（1 件）");
});

test("「使う」で入力欄に流し込み、「消す」で削除する", async ($, on) => {
  const { filled } = setup(on, {
    [`notes:${CWD}`]: [{ id: "a", text: "テストを足す", createdAt: 1 }],
  });
  await $.session.start(start);

  const ui = await $.ui.mount(PANE);
  await ui.press({ key: "use-a" });
  expect(filled).toEqual(["テストを足す"]);

  await ui.press({ key: "del-a" });
  expect((await ui.find({ type: "Text" }))?.text).toBe("メモはまだありません。");
  await ui.unmount();

  // 削除も $.store に反映されている（始め直しても戻ってこない）
  await $.session.start(start);
  const { text } = await $.command.run(typed(""));
  expect(text).toBe("メモのペインを開きました（0 件）");
});

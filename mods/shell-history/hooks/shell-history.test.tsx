import type { On } from "claude-code";
import { expect, mock, test } from "claude-code/testing";

// ペインを描くときの入力
const PANE = {
  plugin: "shell-history",
  surface: "terminal",
  component: "Pane",
  requestId: "shell-history",
  props: {
    title: "Shell history",
    isFocused: true,
    bodyColumns: 60,
    placement: "dock",
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const;

// Bash の成功結果
const ok = (extra: object = {}) => ({
  result: { stdout: "", stderr: "", interrupted: false, ...extra },
});

// mod の下にいるエンジンの代わりを用意する。
// Bash の結果は、コマンドごとに answers で決める（なければ成功）
const setup = (on: On, answers: Record<string, () => unknown> = {}) => {
  const clock = mock.clock(on, { now: 0 });

  on("tool.call", async (_, e) => {
    // 実行に 1.5 秒かかったことにする
    await clock.advance(1500);
    const command = "command" in e ? String(e.command) : "";
    return (answers[command] ?? ok)() as ReturnType<typeof ok>;
  });

  // コピーされた文字列を集める
  const copied: string[] = [];
  on("ui.copy", (_, e) => {
    copied.push(e.text);
    return { value: { isCopied: true } };
  });

  return { copied };
};

test("実行前は案内を表示する", async ($, on) => {
  setup(on);

  const ui = await $.ui.mount(PANE);
  expect((await ui.find({ type: "Text" }))?.text).toBe("まだコマンドは実行されていません。");
  await ui.unmount();
});

test("結果ごとに印を付け、新しいものを上に並べる", async ($, on) => {
  setup(on, {
    "false": () => ({ isError: true, result: "Exit code 1" }),
    "rm -rf /": () => ({ deny: "blocked" }),
    "npm run dev": () => ok({ backgroundTaskId: "b1" }),
  });

  await $.tool.call({ tool: "Bash", command: "ls", description: "List files" });
  await $.tool.call({ tool: "Bash", command: "false" });
  await $.tool.call({ tool: "Bash", command: "rm -rf /" });
  await $.tool.call({ tool: "Bash", command: "npm run dev", run_in_background: true });

  const ui = await $.ui.mount(PANE);
  const texts = (await ui.findAll({ type: "Text" })).map((t) => t.text);
  expect(texts).toEqual([
    "4 件",
    "&", "npm run dev", "1.5s",
    "⊘", "rm -rf /", "1.5s",
    "✗", "false", "1.5s",
    "✓", "ls", "1.5s  List files",
  ]);
  await ui.unmount();
});

test("Bash 以外のツールは記録しない", async ($, on) => {
  setup(on);

  await $.tool.call({ tool: "Read", file_path: "a.md" });

  const ui = await $.ui.mount(PANE);
  expect((await ui.find({ type: "Text" }))?.text).toBe("まだコマンドは実行されていません。");
  await ui.unmount();
});

test("「コピー」でコマンドをコピーし、「クリア」で空にする", async ($, on) => {
  const { copied } = setup(on);

  await $.tool.call({ tool: "Bash", command: "git status", tool_use_id: "t1" });

  const ui = await $.ui.mount(PANE);
  await ui.press({ key: "copy-t1" });
  expect(copied).toEqual(["git status"]);

  await ui.press({ key: "clear" });
  expect((await ui.find({ type: "Text" }))?.text).toBe("まだコマンドは実行されていません。");
  await ui.unmount();
});

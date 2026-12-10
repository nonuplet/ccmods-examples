import type { On } from "claude-code";
import { expect, mock, test } from "claude-code/testing";

const CWD = "/work/demo";
const HOUR = 60 * 60 * 1000;

// 対話セッションの開始と同じ入力
const start = { cwd: CWD, surface: "terminal", isInteractive: true } as const;
// セッションの終了と同じ入力（reason だけ変える）
const end = (reason: "prompt_input_exit" | "unload") =>
  ({ reason, sessionId: "s1", resume: { id: "s1" } }) as const;

// mod の下にいるエンジンの代わりを用意する。
// テストの on は mod より下で動くので、ここで返した値が mod の $ 呼び出しの結果になる
const setup = (on: On, todo?: string) => {
  mock.store(on);
  const clock = mock.clock(on, { now: 10 * HOUR });

  // $ の呼び出し（$.session.cwd など）には { value } か { deny } で答える
  on("session.cwd", () => ({ value: CWD }));
  on("fs.read", (_, e) =>
    e.path === `${CWD}/TODO.md` && todo !== undefined ? { value: todo } : { deny: "ENOENT" },
  );

  // 表示された文字列を集める
  const logged: string[] = [];
  on("ui.log", (_, e) => {
    logged.push(e.text);
    return { value: undefined };
  });

  // イベントそのものには、そのイベントの結果の形で答える
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("session.end", (_, e) => ({ sessionId: e.sessionId }));

  return { clock, logged };
};

test("初回は最初のセッションだと表示する", async ($, on) => {
  const { logged } = setup(on);

  await $.session.start(start);

  expect(logged).toEqual(["このディレクトリでの最初のセッションです"]);
});

test("終了時刻を保存し、次の開始時に経過時間を表示する", async ($, on) => {
  const { clock, logged } = setup(on);

  await $.session.end(end("prompt_input_exit"));
  await clock.advance(3 * HOUR);
  await $.session.start(start);

  expect(logged).toEqual(["前回このディレクトリでセッションを終えたのは 3 時間前です"]);
});

test("リロード (unload) では終了時刻を保存しない", async ($, on) => {
  const { logged } = setup(on);

  await $.session.end(end("unload"));
  await $.session.start(start);

  expect(logged).toEqual(["このディレクトリでの最初のセッションです"]);
});

test("TODO.md があれば先頭 10 行を表示する", async ($, on) => {
  const todo = Array.from({ length: 12 }, (_, i) => `- [ ] task ${i + 1}`).join("\n");
  const { logged } = setup(on, todo);

  await $.session.start(start);

  // 1 行ずつ別々に log される（改行を含む文字列は渡さない）
  expect(logged.length).toBe(13);
  expect(logged.some((l) => l.includes("\n"))).toBe(false);
  expect(logged[1]).toBe("── TODO.md ──");
  expect(logged[2]).toBe("- [ ] task 1");
  expect(logged[11]).toBe("- [ ] task 10");
  expect(logged[12]).toBe("…（残り 2 行）");
});

test("CRLF の TODO.md でも行末に \\r が残らない", async ($, on) => {
  const { logged } = setup(on, "foo\r\nbar\r\n");

  await $.session.start(start);

  expect(logged).toEqual(["このディレクトリでの最初のセッションです", "── TODO.md ──", "foo", "bar"]);
});

test("対話でないセッションでは何も表示しない", async ($, on) => {
  const { logged } = setup(on);

  await $.session.start({ ...start, isInteractive: false });

  expect(logged).toEqual([]);
});

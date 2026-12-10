// atom / read / update は実行時にも使うので、通常の import にする
import { atom, read, update } from "claude-code";
import type { Register } from "claude-code";

import type { Entry, Status } from "../types";

// ペインの ID（$.ui.open と ui.render の requestId で同じものを使う）
const PANE = "shell-history";
// 残しておく履歴の最大件数
const MAX_ENTRIES = 200;

// 履歴の一覧。update で書き換えると、読んでいるペインが再描画される。
// $.state なのでセッションの間だけ残る（mod のリロードでは消えない）
const entries = atom({ plugin: "shell-history", key: "entries" } as const, [], {
  shape: "entries-1",
});

// 状態ごとの印と色（色はテーマのキーで指定する）
const MARK: Record<Status, { mark: string; color: "subtle" | "success" | "error" | "warning" }> = {
  running: { mark: "…", color: "subtle" },
  ok: { mark: "✓", color: "success" },
  error: { mark: "✗", color: "error" },
  denied: { mark: "⊘", color: "warning" },
  interrupted: { mark: "■", color: "warning" },
  background: { mark: "&", color: "subtle" },
};

// 所要時間を短い文字列にする（例: 850ms, 12.3s, 2m05s）
const duration = (ms: number | undefined): string => {
  if (ms === undefined) return "";
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s`;
};

// mod の読み込み時（とリロードのたび）にエンジンが呼ぶ関数
export const register: Register = (on) => {
  // セッション開始時に /shell-history コマンドを登録する
  on("session.start", async ($, e, next) => {
    await $.command.register({
      name: "shell-history",
      description: "Claude が実行した Bash コマンドの履歴をペインで開く",
    });
    return next(e);
  });

  // /shell-history でペインを開く
  on("command.run", { command: "shell-history" }, async ($) => {
    await $.ui.open({ id: PANE, title: "Shell history" });
    const count = (await read($, entries)).length;
    return { text: `コマンド履歴を開きました（${count} 件）`, isTextDisplayOnly: true };
  });

  // Bash の呼び出しだけにフックして、前後で履歴を記録する
  on("tool.call", { tool: "Bash" }, async ($, e, next) => {
    const startedAt = await $.clock.now();
    const entry: Entry = {
      id: e.tool_use_id,
      command: e.command,
      description: e.description,
      status: "running",
      startedAt,
    };
    await update($, entries, (list) => [...list, entry].slice(-MAX_ENTRIES));

    // ツールを実際に実行する
    const result = await next(e);

    // 結果から状態を決める
    let status: Status;
    if (result.deny !== undefined) status = "denied";
    else if (result.isError) status = "error";
    else if (result.result.interrupted) status = "interrupted";
    else if (result.result.backgroundTaskId !== undefined) status = "background";
    else status = "ok";

    const ms = (await $.clock.now()) - startedAt;
    await update($, entries, (list) =>
      list.map((one) => (one.id === entry.id ? { ...one, status, ms } : one)),
    );

    // 結果はそのまま返す（返さないとモデルに届かない）
    return result;
  })
    // 記録に失敗しても、ツールの呼び出し自体は止めずに通す
    .catch(($, e, next) => next(e));

  // ペインの中身を描く
  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) => {
    const { Box, Button, Text } = $.ui.resolve(e);
    const list = await read($, entries);

    if (list.length === 0) {
      return <Text dimColor>まだコマンドは実行されていません。</Text>;
    }

    // 新しいものを上に。ペインに収まる件数だけ表示する（1 件 = 2 行 + 見出し 1 行）
    const room = Math.max(1, Math.floor(((e.props.scroll?.bodyRows ?? 24) - 1) / 2));
    const shown = list.slice(-room).reverse();

    return (
      <Box flexDirection="column">
        <Box flexDirection="row" gap={1}>
          <Box flexGrow={1}>
            <Text dimColor>
              {list.length} 件{list.length > shown.length ? `（新しい ${shown.length} 件を表示）` : ""}
            </Text>
          </Box>
          <Button key="clear" label="クリア" onPress={() => update($, entries, () => [])} />
        </Box>
        {shown.map((entry) => {
          const { mark, color } = MARK[entry.status];
          return (
            <Box key={entry.id} flexDirection="row" gap={1}>
              <Text color={color}>{mark}</Text>
              <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                {/* コマンドは 1 行に収め、長ければ末尾を省略する */}
                <Text mono wrap="truncate-end">
                  {entry.command}
                </Text>
                <Text dimColor wrap="truncate-end">
                  {[duration(entry.ms), entry.description].filter(Boolean).join("  ")}
                </Text>
              </Box>
              <Button
                key={`copy-${entry.id}`}
                label="コピー"
                onPress={(press) => $.ui.copy({ text: entry.command, surface: press.surface })}
              />
            </Box>
          );
        })}
      </Box>
    );
  });
};

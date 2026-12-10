// atom / read / update は実行時にも使うので、通常の import にする
import { atom, read, update } from "claude-code";
import type { EngineInterface, Register } from "claude-code";

import type { Note } from "../types";

// ペインの ID（$.ui.open と ui.render の requestId で同じものを使う）
const PANE = "scratch-notes";

// 描画が読むメモの一覧。update で書き換えると、読んでいるペインが再描画される。
// $.state はセッションの間だけ残る。セッションをまたいで残すために $.store にも書く。
// Note の形を変えたら shape のタグも変える（古い形式で保存された値は初期値として扱われる）
const notes = atom({ plugin: "scratch-notes", key: "notes" } as const, [], {
  shape: "notes-1",
});

// $.store のキー。プロジェクト（作業ディレクトリ）ごとにメモを分ける
const storeKey = (cwd: string) => `notes:${cwd}`;

// 一覧を書き換えて、$.store にも保存する
const save = async ($: EngineInterface, fn: (list: Note[]) => Note[]) => {
  await update($, notes, fn);
  await $.store.set(storeKey(await $.session.cwd()), await read($, notes));
};

// $.store から読んだ値のうち、Note の形をしたものだけを残す
const isNote = (v: unknown): v is Note =>
  typeof v === "object" &&
  v !== null &&
  typeof (v as Note).id === "string" &&
  typeof (v as Note).text === "string" &&
  typeof (v as Note).createdAt === "number";

// mod の読み込み時（とリロードのたび）にエンジンが呼ぶ関数
export const register: Register = (on) => {
  // セッション開始時に、コマンドを登録して保存済みのメモを読み込む
  on("session.start", async ($, e, next) => {
    await $.command.register({
      name: "note",
      description: "メモを追加する。引数なしならメモのペインを開く",
      argumentHint: "[メモ]",
    });

    const stored = await $.store.get(storeKey(e.cwd));
    const list = Array.isArray(stored) ? stored.filter(isNote) : [];
    await update($, notes, () => list);

    return next(e);
  });

  // /note [メモ]
  on("command.run", { command: "note" }, async ($, e) => {
    const text = e.args.trim();

    if (text !== "") {
      const note: Note = {
        id: crypto.randomUUID(),
        text,
        createdAt: await $.clock.now(),
      };
      await save($, (list) => [...list, note]);
    }

    // ペインを開く（すでに開いていれば何も起きない）
    await $.ui.open({ id: PANE, title: "Notes" });

    const count = (await read($, notes)).length;
    return {
      text: text === "" ? `メモのペインを開きました（${count} 件）` : `メモを追加しました（${count} 件）`,
      // 確認メッセージは人が見るためだけのもの。モデルには送らない
      isTextDisplayOnly: true,
    };
  });

  // ペインの中身を描く
  on("ui.render", { component: "Pane", requestId: PANE }, async ($, e) => {
    // 描画に使う部品は、描く先（terminal / desktop など）ごとの表から取り出す
    const { Box, Button, Text } = $.ui.resolve(e);
    const list = await read($, notes);

    if (list.length === 0) {
      return (
        <Box flexDirection="column">
          <Text dimColor>メモはまだありません。</Text>
          <Text dimColor>/note 〇〇 で追加できます。</Text>
        </Box>
      );
    }

    return (
      <Box flexDirection="column">
        {list.map((note) => (
          <Box key={note.id} flexDirection="row" gap={1}>
            {/* 本文は残りの幅いっぱいに折り返して表示する */}
            <Box flexGrow={1} flexShrink={1}>
              <Text>{note.text}</Text>
            </Box>
            {/* key はメモごとに変える（再描画後もどのボタンかを見分けるため） */}
            <Button
              key={`use-${note.id}`}
              label="使う"
              onPress={() => $.prompt.fill({ text: note.text, mode: "insert" })}
            />
            <Button
              key={`del-${note.id}`}
              label="消す"
              onPress={() => save($, (l) => l.filter((n) => n.id !== note.id))}
            />
          </Box>
        ))}
      </Box>
    );
  });
};

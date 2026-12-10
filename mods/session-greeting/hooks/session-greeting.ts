// 型だけを読み込む（実行時には空なので import type にする）
import type { Register } from "claude-code";

// セッション開始時に表示する TODO ファイル（セッションの作業ディレクトリ直下）
const TODO_FILE = "TODO.md";
// TODO ファイルから表示する最大行数
const TODO_LINES = 10;

// 終了時刻を保存する $.store のキー。ディレクトリごとに分ける
const endedAtKey = (cwd: string) => `endedAt:${cwd}`;

// 経過ミリ秒を「3 時間前」のような文字列にする
const ago = (ms: number): string => {
  const min = Math.floor(ms / 60_000);
  if (min < 1) return "たった今";
  if (min < 60) return `${min} 分前`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 時間前`;
  return `${Math.floor(hour / 24)} 日前`;
};

// mod の読み込み時（とリロードのたび）にエンジンが呼ぶ関数
export const register: Register = (on) => {
  // セッション開始時に挨拶を出す
  // （mod をリロードしたときにも呼ばれるので、そのたびに表示される）
  on("session.start", async ($, e, next) => {
    // -p や SDK から動いているときは、見る人がいないので何もしない
    if (!e.isInteractive) return next(e);

    const lines: string[] = [];

    // $.store はセッションをまたいで残る、この mod 専用の保存場所
    const endedAt = await $.store.get(endedAtKey(e.cwd));
    if (typeof endedAt === "number") {
      const now = await $.clock.now();
      lines.push(`前回このディレクトリでセッションを終えたのは ${ago(now - endedAt)}です`);
    } else {
      lines.push("このディレクトリでの最初のセッションです");
    }

    // TODO ファイルがあれば先頭だけ表示する。なければ読み込みが失敗するので無視する
    const todo = await $.fs.read(`${e.cwd}/${TODO_FILE}`).catch(() => undefined);
    if (todo !== undefined && todo.trim() !== "") {
      // CRLF のファイルでも行末に \r が残らないようにする
      const all = todo.trimEnd().split(/\r?\n/);
      lines.push(`── ${TODO_FILE} ──`, ...all.slice(0, TODO_LINES));
      if (all.length > TODO_LINES) lines.push(`…（残り ${all.length - TODO_LINES} 行）`);
    }

    // トランスクリプトに薄い文字で追加する（モデルには送られない）。
    // $.ui.log は 1 回で 1 行を出す API で、改行を含めると改行が U+FFFD (�) に
    // 化けるので 1 行ずつ呼ぶ。複数行を 1 つのブロックで出す手段は $.ui.log にはない。
    // まとめて表示したい場合は、$.session.append で名前付きの system 行
    // (name: "session-greeting.greeting") を足し、ui.render の
    // { plugin: "session-greeting", component: "greeting" } で自前に描画する方法がある。
    // ただしその行はトランスクリプトのファイルに保存され、--resume で再開すると残る。
    for (const line of lines) $.ui.log(line);

    return next(e);
  });

  // セッション終了時に、終了時刻を保存しておく
  on("session.end", async ($, e, next) => {
    // unload は mod のリロードや無効化による終了で、セッションそのものは終わっていない
    if (e.reason !== "unload") {
      const cwd = await $.session.cwd();
      await $.store.set(endedAtKey(cwd), await $.clock.now());
    }
    return next(e);
  });
};

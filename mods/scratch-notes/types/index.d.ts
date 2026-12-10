// この mod が $.state に置く値の型（contract）。
// claude plugin validate は、モジュールが使う $.state のキーをここと突き合わせる

// メモ 1 件
export type Note = {
  id: string;
  text: string;
  // 追加した時刻（エポックからのミリ秒）
  createdAt: number;
};

declare module "claude-code" {
  interface PluginState {
    // Shaped にしておくと、atom の shape タグで古い形式の値を読み捨てられる
    "scratch-notes": { notes: Shaped<Note[]> };
  }
}

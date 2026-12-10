// この mod が $.state に置く値の型（contract）

// コマンドの結果
//   running: 実行中 / ok: 成功 / error: エラー（0 以外の終了コードなど）
//   denied: 実行前に拒否された / interrupted: 中断された / background: バックグラウンドに回った
export type Status = "running" | "ok" | "error" | "denied" | "interrupted" | "background";

// 履歴 1 件
export type Entry = {
  // tool_use_id
  id: string;
  command: string;
  // モデルが付けたコマンドの説明（あれば）
  description?: string;
  status: Status;
  // 開始時刻（エポックからのミリ秒）
  startedAt: number;
  // 所要時間（ミリ秒）。実行中は undefined
  ms?: number;
};

declare module "claude-code" {
  interface PluginState {
    "shell-history": { entries: Shaped<Entry[]> };
  }
}

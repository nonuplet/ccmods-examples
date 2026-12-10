# ccmods-examples

Claude Code Mods のテスト用リポジトリです。

## 構成

```
.claude-plugin/marketplace.json   # 全 mod を列挙する marketplace
mods/<mod-name>/                  # 1 mod = 1 プラグイン
  .claude-plugin/plugin.json
  hooks/hooks.json
  hooks/<mod-name>.ts(x)
  hooks/<mod-name>.test.ts       # 任意。claude plugin test で実行
  types/index.d.ts               # 任意。$.state を使う mod の型定義 (plugin.json の "types")
```

## Mod 一覧

| Mod | 内容 | 主な API |
| --- | --- | --- |
| [tool-status](mods/tool-status) | 直前に呼ばれたツール名と呼び出し回数をステータスラインに表示する | `tool.call`, `$.ui.status` |
| [dice](mods/dice) | `/dice 2d6+1` のように打つとサイコロを振って結果を表示する | `session.start`, `$.command.register`, `command.run` |
| [session-greeting](mods/session-greeting) | セッション開始時に、前回の終了からの経過時間と `TODO.md` の先頭を表示する | `session.start`, `session.end`, `$.store`, `$.fs.read`, `$.ui.log` |
| [scratch-notes](mods/scratch-notes) | `/note 〇〇` でメモを溜めて横のペインに表示し、ボタンで入力欄に流し込んだり消したりする。メモはプロジェクトごとに次回以降も残る | `ui.render` (Pane), `$.ui.open`, `atom`, `$.prompt.fill`, `$.store` |
| [shell-history](mods/shell-history) | Claude が Bash で実行したコマンドを、結果（成功・エラー・拒否など）と所要時間付きでペインに一覧表示する。ボタンでコピーできる | `tool.call` (Bash), `ui.render` (Pane), `atom`, `$.ui.copy` |

## インストール

GitHub から入れる場合は、Claude Code のプロンプトで次を実行します。

```
/plugin install tool-status --marketplace nonuplet/ccmods-examples
```

## 開発

1 つの mod だけをその場で読み込んで試す（保存すると自動でリロードされる）:

```bash
claude --plugin-dir ./mods/tool-status
```

ローカルの marketplace として追加し、mod ごとにインストールして試す（編集後は `/reload-plugins` で反映）:

```bash
claude plugin marketplace add ./
claude plugin install tool-status@ccmods-examples
```

検証:

```bash
claude plugin validate .                  # marketplace と全 mod
claude plugin validate mods/tool-status   # mod 単体
claude plugin test mods/dice              # テストのある mod
```

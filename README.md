# AIRandomDicesim

ランダムダイス 練習・対戦シミュレータ（オフライン版）。

- `index.html` … シミュレータ本体（9.2.3）。効果音は se/、BGM は bgm/
- `ai/` … AIファイル（`ai/index.js` に並べたファイルを読み込みます）
- `Battlepool/` … 対戦プール（`Battlepool/index.js` に並べたファイルを読み込みます）

GitHub Pages ではフォルダの一覧が取れないため、AIやプールを足したら各フォルダの `index.js` にもファイル名を1行足してください。

## アナザーランダムダイス（another/）

- `another/index.html` … アナザーランダムダイス（AnotherRD 1.8.5。AIは another/ai/、プールは another/Battlepool/（ウルトラマッチング）、音は通常版の se/・bgm/ を使う）。`https://airandomdice-lab.github.io/-/another/` で開く

## ランダムダイス リリース版（release/）

- `release/index.html` … リリース版（友人と遊ぶ用。PWA）。`https://airandomdice-lab.github.io/-/release/` で開く
- `release/manifest.json`・`release/sw.js`・`release/icons/` … ホーム画面に追加して使うための部品
- **このURL（リポジトリ名とフォルダ名）は変えない**。変えると遊んでいる人のセーブとホーム画面のアプリが別物になる
- 版を上げるときは、同じ `release/` に上書きする

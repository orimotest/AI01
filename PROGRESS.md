# 開発進捗 — Prompt Vault

AIの作業の記憶・再利用ツール（Chrome拡張 Manifest V3 / 依存なし・ビルド不要）。

## 現在の到達点
**v0.1 MVP … 完成 🎉**

## ロードマップと状態
- [x] **v0.1 MVP** … プロンプトの保存/編集/削除/タグ/メモ/評価/検索/ワンクリックコピー、URL・日時・AIサービスの自動記録、右クリック保存、AI入力欄への挿入、chrome.storage.local、JSON/Markdownエクスポート＆インポート、ダーク/ライトUI、SVGアイコン自作
- [ ] **v0.2** … プロジェクト単位のまとめ管理 / 変数テンプレ / スニペット挿入 / サイドパネル型メモ
- [ ] **v0.3** … バージョン管理＆差分＆ベスト版マーク / AI別相性メモ / 成功会話の保存
- [ ] **v0.4** … 「Claude Code用に変換」「Gemini Canvas用に変換」テンプレ / ルールベースの改善チェック
- [ ] 将来 … Gist / Drive / Notion / Supabase 同期、デスクトップ常駐版

---

## 回次ログ

### 第1回（2026-07-05）
**やったこと**
- リポジトリ初期化（空リポジトリだったため一から構築）
- **v0.1 MVP を実装しきった**。ファイル構成:
  - `manifest.json` … MV3。action popup / service worker / content_scripts / 権限(storage, contextMenus, activeTab, scripting, tabs)
  - `background.js` … 右クリックコンテキストメニュー「選択テキストを Prompt Vault に保存」、URL→AIサービス自動判定、保存時バッジ表示
  - `content.js` … ChatGPT/Gemini/Claude の入力欄を検出してプロンプトを挿入（textarea / contenteditable(ProseMirror・Quill) 両対応、React対応のネイティブsetter・execCommand利用）
  - `popup.html` / `popup.css` / `popup.js` … 一覧・検索・フィルタ(AI/評価/お気に入り)・カード表示・コピー・挿入・編集モーダル・削除・エクスポート/インポート・ダーク/ライトテーマ・トースト
  - `icons/icon{16,32,48,128}.png` … Nodeのzlibだけで自作したPNG（ブックマーク＋スパークのグラデーションマーク）
- データモデルは記憶ツール前提で将来拡張フィールド(variables/versions/aiCompat/result/projectId/favorite/sourceUrl)まで含めて確保
- ブラウザ上でchrome APIをモックしてUIを実描画で確認（ライト/ダーク/編集モーダルすべてOK）

**動作確認**
- 全JSを `node --check` で構文検証済み、manifest.jsonのJSON妥当性確認済み
- 実ブラウザでpopupのレンダリング・テーマ切替・モーダル表示を目視確認

**次回やること（v0.2 の最初のチャンク）**
- プロジェクト（Project）管理を追加: プロジェクト作成/編集、プロンプトへのprojectId割り当て、プロジェクトでの絞り込み。
  - まずはpopup内に「プロジェクト」タブ or フィルタを追加し、Projectのデータモデル(名前/説明/メモ/禁止事項/成功パターン/参考URL/次やること)をCRUDできるようにする。
- 余力があれば変数テンプレ（本文中の `{{role}}` 等を検出→フォーム入力→完成プロンプト生成→コピー）に着手。
- 実装は「動く単位」で。1回で全部やらない。

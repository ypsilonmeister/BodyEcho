# Body Image Mirror (ボディイメージ・ミラー)

身体感覚（固有受容覚）の認識や力加減に難しさを抱える児童を支援するための、AR骨格トラッキングを活用したデジタルミラーアプリケーション。

現実のカメラ映像から不要なノイズを削ぎ落とし、暗い背景上に関節と骨格の連動という「構造」を抽象化して描画することで、脳の視覚的処理負荷を軽減し、自身の身体境界線や運動軌跡を直感的にマッピング・マインドマップ化できるよう設計されています。鏡として使うほか、体を動かして遊ぶ 7 種類のゲームモードがあります。

---

## ✨ 主な機能 (Core Features)

* **抽象化と余白**: 暗い背景の中に骨格の線を浮かび上がらせます。初期設定では、カメラ映像はキャリブレーションが完了するまでの間だけ薄く表示します。
* **カメラ背景の切り替え (`cameraBackground`)**: 設定パネルの「カメラのはいけい (Camera Background)」で選べます。表示する場合は、左右反転した映像を薄く（不透明度 25%）描画します。

  | 値 | パネルの表示 | 動作 |
  | --- | --- | --- |
  | `calibration`（初期値） | During Calibration (Default) | キャリブレーション完了前だけ表示 |
  | `always` | Always Visible | 常に表示 |
  | `never` | Never (Pure Abstract) | 表示しない |

* **ネオンカラー・テーマ**: 右半身と左半身で骨格を色分けします（初期テーマは右がシアン、左がマゼンタ）。テーマは Neon / Aurora / Amber / Minimal の 4 種類です。
* **オートキャリブレーション**: 必要な関節が 3 秒間カメラに映り続けると、スケルトン描画を開始します。全身モードは両肩・両腰・両膝・両足首、上半身モードは両肩・両腰が対象です。
* **ハンズフリー操作 (AR エアボタン)**: キャリブレーション後、顔のまわりにゲーム選択ボタンが並びます。ボタンに手（人差し指、認識が弱いときは手首）を約 1 秒かざすと決定します。ゲーム中は「戻（やめる）」、漢字の書き取り中は「完（できた！）」も使えます。
* **ジェスチャーリセット (バンザイ)**: 「両手をあたまの上に上げる（Yのポーズ）」を 1.5 秒間維持すると、キャリブレーションからやり直せます。ゲーム中は無効です。
* **のばすと光る**: ひじ・ひざ（ひざは全身モードのみ）がまっすぐ伸びると、骨格が光ってクリック音と波紋を出します。
* **運動軌跡（トレイル）エフェクト**: 手首・足首に残像エフェクト（DNA螺旋を模した微細な浮遊パーティクル付き）を描画し、運動のスピードと空間軌道を視覚化します。
* **Web Audio API シンセサイザー**: 効果音は音声ファイルを使わず、ブラウザ内で生成します。
* **余白の重視**: マウスやタッチの操作が 4 秒間ないと、設定（歯車）ボタンなどの画面上の表示が薄くなるか消えます。

### 設定パネルの項目

姿勢推定の精度（Lite（初期値）/ Full / Heavy）、テーマ、軌跡、ゲームモードとゲームの種類（イライラ棒・漢字はそれぞれの詳細設定あり）、のばすと光る、よみとりモード（全身 / 上半身）、カメラ背景、使用するカメラ、音量・ミュート。逆さに取り付けられたカメラ向けに「カメラを180°回転」（初期値 OFF）もあります。設定はページを再読み込みすると初期値に戻りますが、「カメラを180°回転」だけはブラウザ（localStorage）に保存されます。

---

## 🎮 ゲームモード (Game Modes)

キャリブレーション完了後、画面上のエアボタンに手をかざすと、そのモードが始まります。

設定パネルから始める場合は、次の順に操作します。

1. 「ゲームモード (Game Mode)」をオンにします。設定パネルが閉じ、選択中の種類（初期値はポーズ合わせ）のゲームモードになります。
2. 別の種類（漢字など）にするときは、設定パネルを開き直し、「Game Type / ゲームの選択」で選びます。この選択欄は、ゲームモードがオンの間だけ表示されます。

| ボタン | モード (`gameType`) | 内容 |
| --- | --- | --- |
| 形 ポーズあそび | ポーズ合わせ (`pose`) | お手本のポーズ（T・星・フラミンゴ・弓矢・サボテン・すもう）を 1.2 秒キープ。上半身モードでは星・フラミンゴ・すもうを除きます。 |
| 道 イライラぼう | スロー・トレース (`trace`) | 指定した手首を、ゆっくり動く光の球に合わせます。コースは よこ・たて・なみ・まる の 4 種類、速さは 3 段階。1 回 45 秒で、深呼吸の休憩をはさんで次のコースに進みます。 |
| 書 かんじかき | 空中漢字かきかた (`kanji`) | お手本の線の上を指先でなぞって書きます。24 文字、ふでの効果は 3 種類。両手をたたくと消去、「完」で完成です。 |
| 風 ふうせんわり | 風船わり (`balloon`) | 手・足・ひざ・頭で風船を割ります。45 秒。 |
| 心 キャッチ | キャッチ＆よけろ (`catch`) | 体でハートを取り（+1）、頭でトゲに触れないようにします（−1）。45 秒。 |
| 止 だるまさん | スピードだるまさんがころんだ (`balance`) | 素早く動く時間とピタッと止まる時間を交互に行います。重心の目安を表示します。50 秒。 |
| 令 しれいゲーム | しれいゲーム (`command`) | ジャンプ・しゃがむ・左右への移動・体の向きの指示に合わせて動きます。60 秒。 |

---

## 📱 PWA 対応

`vite-plugin-pwa` により、ホーム画面などへインストールできる PWA としてビルドされます（`standalone` 表示、Service Worker は自動更新）。

* アプリ本体（ビルドされた HTML / JS / CSS / アイコン）は事前キャッシュされます。
* Google Fonts と、CDN から取得した MediaPipe のファイル（jsdelivr の WASM、Google Storage のモデル）は、Service Worker が有効な状態で取得したときに実行時キャッシュされます。
* 同一オリジンで配信する `mediapipe/` 以下の WASM と lite モデルは、Service Worker のキャッシュ対象外です。そのため、オフラインでの姿勢トラッキングは保証していません。

---

## 🧠 MediaPipe の取得経路

まずアプリと同じオリジンのファイルを使い、失敗した場合に CDN へ切り替えます。

| 精度 | WASM（第 1 候補） | モデル（第 1 候補） | 失敗時 |
| --- | --- | --- | --- |
| Lite | 同一オリジン | 同一オリジン | WASM・モデルとも CDN |
| Full / Heavy | 同一オリジン | Google Storage | WASM は jsdelivr、モデルは Google Storage |

それぞれの経路では、まず WASM の参照先を解決します（`FilesetResolver.forVisionTasks`）。解決できたら GPU を試し、初期化に失敗すると CPU を使います（同一オリジン GPU → 同一オリジン CPU → CDN GPU → CDN CPU）。解決の処理自体が失敗した経路では、GPU と CPU のどちらも試しません。なお、MediaPipe 1.2.3 のこの処理はファイルの URL を組み立てるだけです（1.x では SIMD 非対応環境向けの WASM は同梱されていません）。WASM やモデルの読み込みは各初期化の中で行われるため、読み込みに失敗した場合は、その経路の GPU と CPU を両方試してから次に進みます。すべて失敗した場合はエラーメッセージと再試行ボタンを表示します。

カメラ映像の姿勢推定はブラウザ内で行います。

---

## 🛠️ 技術スタック (Technical Stack)

* **推論エンジン**: Google MediaPipe Tasks Vision (PoseLandmarker / WebAssembly)
* **UI フレームワーク**: React + TypeScript + Vite
* **描画エンジン**: HTML5 `<canvas>` API (2D Context) with Retina/DPR Scaling
* **スタイリング**: Vanilla CSS (CSS Variables + Glassmorphism)
* **音声出力**: Web Audio API (ローカルシンセサイザー)
* **PWA**: vite-plugin-pwa (Workbox)
* **テスト**: Vitest

---

## 🚀 ローカルでの開発手順 (Local Development)

Node.js は 22.13 以上の 22 系、24 系、または 26 以上を使います（CI は 22 系）。

### 1. 依存関係のインストール
```bash
npm install
```

### 2. 開発サーバーの起動
```bash
npm run dev
```

アプリは `/BodyEcho/` のパスで配信されます。

### 3. テストと静的チェック
```bash
npm test        # Vitest（vitest run）
npm run lint    # ESLint
```

テストは、角度計算、ポーズ判定、イライラ棒のコース計算、しれいゲームの判定を対象にしています。画面描画、カメラ、MediaPipe の自動テストはありません。Pull Request では GitHub Actions（`.github/workflows/ci.yml`）が型チェック・lint・テスト・ビルドを実行します。

### 4. プロダクションビルド
```bash
npm run build
npm run preview   # ビルド結果の確認
```

開発サーバーの起動時とビルド時に、`public/mediapipe/` を準備します。WASM はインストール済みの MediaPipe パッケージからコピーします。lite モデルは、手元に正しいハッシュのファイルがなければダウンロードして検証します（この場合はネットワーク接続が必要です）。本番ビルドでは、これらのファイルが `dist/mediapipe/` に含まれます。

### CPU フォールバックを確認する

`npm run dev` でページを開き、カメラを開始する前に開発者ツールのコンソールで次を実行します。

```js
const url = performance.getEntriesByType("resource")
  .find(({ name }) => name.includes("mediapipe_tasks-vision.js")).name;
const { PoseLandmarker } = await import(url);
const create = PoseLandmarker.createFromOptions.bind(PoseLandmarker);
PoseLandmarker.createFromOptions = (fileset, options) => {
  if (options.baseOptions?.delegate === "GPU") {
    return Promise.reject(new Error("Injected GPU initialization failure"));
  }
  return create(fileset, options);
};
```

`デジタルミラーをはじめる` を押し、コンソールに `MediaPipe GPU initialization failed. Trying CPU.` が表示された後、カメラと姿勢トラッキングが起動することを確認します。ページの再読み込みで通常の動作に戻ります。

---

## 📄 仕様書 (Specifications)

| 対象 | 仕様書 |
| --- | --- |
| デジタルミラー本体 | [ボディイメージ・ミラー アプリケーション仕様書](<docs/ボディイメージ・ミラー アプリケーション仕様書.md>) |
| スロー・トレース (`trace`) | [スロー・トレース（イライラ棒）モード 仕様書](<docs/BodyEcho スロー・トレース（イライラ棒）モード 仕様書.md>) |
| 空中漢字かきかた (`kanji`) | [AR漢字アプリ コンセプト仕様書](<docs/AR漢字アプリ（BodyEcho拡張）コンセプト仕様書.md>) |
| `pose` / `balloon` / `catch` / `balance` / `command` | 仕様書はまだありません |

ミラー本体とスロー・トレースの仕様書は初期の設計文書で、現行の実装と異なる箇所があります。現在の動作はこの README とソースコードを参照してください。

---

## 🌐 GitHub Pages へのデプロイ手順 (GitHub Pages Deployment)

本プロジェクトには、GitHub Actions を使用して GitHub Pages へ自動デプロイするワークフロー（`.github/workflows/deploy.yml`）が統合されています。

### 1. リモートリポジトリの追加とプッシュ
GitHub上で新規リポジトリ（名前: `BodyEcho`）を作成し、以下のコマンドを実行してコミットをプッシュします。

```bash
# 既存のローカルコミットをプッシュする場合
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/BodyEcho.git
git branch -M main
git push -u origin main
```

### 2. GitHub リポジトリでの設定
リポジトリの作成後、以下の設定を行います。

1. GitHub リポジトリの **Settings** タブを開きます。
2. 左メニューの **Pages** を選択します。
3. **Build and deployment** セクションの **Source** を `Deploy from a branch` から **`GitHub Actions`** に変更します。

これで、`main`（または `master`）ブランチにコードをプッシュするたびに、GitHub Actions が lint とビルドを行い、GitHub Pages 上に最新版をホストします。ワークフローは手動実行もできます。

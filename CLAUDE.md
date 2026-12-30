# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**Body Image Mirror (ボディイメージ・ミラー)** — an AR skeleton-tracking "digital mirror" for children who have difficulty with proprioception (body awareness) and force/pressure regulation. The abstracted skeleton (joints + bones) is rendered on a black background to reduce visual processing load, with seven hands-free game modes on top. By default the camera feed is drawn faintly **only until calibration completes** (see `cameraBackground`). UI copy is primarily Japanese (target users are Japanese children/therapists); keep new user-facing strings in Japanese to match.

The README describes the design intent and user-facing behavior; read it for UX rationale.

## Commands

```bash
npm install          # install deps
npm run dev          # Vite dev server
npm run build        # tsc -b (typecheck) then vite build
npm run lint         # eslint .
npm test             # vitest run
npm run test:e2e     # Playwright (e2e/*.e2e.ts) against the build; run `npm run build` first
npm run preview      # preview production build

npx vitest run src/utils/canvasDraw.test.ts   # single test file
npx vitest run -t "T-POSE"                    # tests matching a name
```

`npm run dev` and `npm run build` first prepare `public/mediapipe/` (see "MediaPipe assets"). The lite model is downloaded from Google Storage when no copy with the expected hash is there, so that step needs network access.

- TypeScript runs side by side: `tsc` (used by `npm run build` and CI) is TypeScript 7 from the `@typescript/native` alias, while the `typescript` package is `@typescript/typescript6` (TS 6 API) because typescript-eslint 8 does not support TS 7.0. Drop the alias once typescript-eslint supports the TS 7 API.
- CI: [.github/workflows/ci.yml](.github/workflows/ci.yml) runs on pull requests (Node 22): `npm ci` → `npx tsc -b --noEmit` → `npm run lint` → `npm test` → `npm run build` → `npm run test:e2e`.
- Deploy: [.github/workflows/deploy.yml](.github/workflows/deploy.yml) runs on push to `main`/`master` (or manually) → lint, build, GitHub Pages. It does not run tests.
- Vite `base` is `/BodyEcho/`, so the app is served from a subpath — keep this in mind for any absolute asset URLs (use `import.meta.env.BASE_URL`).

## Architecture

The app is a single-page React app with **one continuous canvas render loop** that does almost all the real work. State flows one direction: pose tracking → `landmarksRef` → render loop for poses; React state → refs → render loop for everything else.

### Data flow / lifecycle
1. [src/App.tsx](src/App.tsx) owns the configuration state (theme, game mode/type, trails, calibration mode, camera background, complexity, camera device, trace and kanji settings, volume…) and the lifecycle (`handleStartApp` initializes MediaPipe, then requests the camera, then starts the tracking loop). Settings are not persisted across reloads, except the 180° camera rotation (`rotate180`, localStorage; `BodyCanvas` rotates the landmarks with `utils/cameraRotation.ts` and the video, and clears smoothing and trail history on change).
2. [src/utils/poseTracker.ts](src/utils/poseTracker.ts) — singleton (`poseTracker`) wrapping MediaPipe `PoseLandmarker` from `@mediapipe/tasks-vision` (`VIDEO` mode, one pose, 33 landmarks). Its tracking loop throttles inference from the measured detection time (interval clamped to 33–120 ms) and calls back into App with the results. Model complexity (`lite`/`full`/`heavy`) and camera device are hot-swappable — App reinitializes the tracker / switches the stream in `useEffect`s when those change.
3. [src/components/BodyCanvas.tsx](src/components/BodyCanvas.tsx) — receives `landmarksRef` (the latest raw pose, a ref so new poses do not re-render React) and owns the render loop (capped at 60 fps by `utils/frameLimiter.ts`, because hover progress, smoothing and particles advance per frame), which draws everything (camera background, skeleton, trails, particles, ripples, calibration overlay, AR air-buttons, kanji guide, game overlays). It composes the pieces below; **the per-frame order of these calls is the behavior**, so keep it when editing:
   - [src/hooks/](src/hooks/) — stateful parts used by the loop: `useCalibration` (3 s calibration timer and overlay), `useResetGesture` (banzai reset and its ring), `useAirButtons` (air-button hover progress, cooldown, 完 hold, trigger and drawing), `useCanvasResize`, `useMeasuredHeight` (kanji text height). Their callbacks are stable (`useCallback`) and keep state in refs.
   - [src/components/games/useGames.ts](src/components/games/useGames.ts) — calls the seven game hooks, keeps their latest-ref mirrors, `resetAllGames`, and dispatches the loop to the active game (`updateAndDrawActiveGame`).
   - [src/components/GameOverlays.tsx](src/components/GameOverlays.tsx) — the HTML title/instruction overlays for `pose`, `trace` and `kanji`.
   - Pure helpers in `src/utils/`: `bodyJoints` (smoothing, mirroring, named joints, hand pointer), `airButtons` (menu/in-game layout, comfort-reach row, nearest-button hover resolution, button drawing), `skeletonDraw` (angles, stretch ripples/clicks, bones and joints), `jointTrails`, `particleEffects` (fireworks, sparkles), `overlayDraw` (calibration frame, reset ring, kanji guide), `themeColors`, `kanjiLayout`.
4. [src/components/ControlPanel.tsx](src/components/ControlPanel.tsx) — the settings side drawer; controlled inputs wired to App state.
5. [src/utils/audioSynth.ts](src/utils/audioSynth.ts) — singleton (`audioSynth`) generating all SFX live via Web Audio API (no audio assets). Lazily inits AudioContext to satisfy browser autoplay policy.
6. [src/utils/canvasDraw.ts](src/utils/canvasDraw.ts) — pure helpers (`calculateAngle`, `drawBone`, `drawJoint`, `updateAndDrawParticles`, `updateAndDrawRipples`) and the canvas font stacks `CANVAS_FONT_SANS` / `CANVAS_FONT_MONO`. [src/types.ts](src/types.ts) holds the shared types.

### MediaPipe assets
- [vite.config.ts](vite.config.ts) (`prepareMediaPipeAssets`) copies the Wasm directory of the installed `@mediapipe/tasks-vision` package to `public/mediapipe/<version>/wasm/` and downloads the **lite** model to `public/mediapipe/pose_landmarker_lite.task`, verifying it against `liteModelSha256`. The directory is git-ignored. It is skipped in test mode and for `vite preview`.
- The same config injects `__MEDIAPIPE_VERSION__`, `__MEDIAPIPE_WASM_CDN__` and `__MEDIAPIPE_LITE_MODEL_CDN__`.
- `PoseTracker.initialize` tries **same-origin first**: local Wasm plus the local lite model, or, for `full`/`heavy`, local Wasm plus the model from Google Storage (`MODEL_PATHS`). If that fails it retries with the Wasm from jsdelivr and the model from Google Storage.
- For each source, `createLandmarker` first awaits `FilesetResolver.forVisionTasks`; once that resolves it tries the **GPU delegate, then CPU**. Effective order: local GPU → local CPU → CDN GPU → CDN CPU. If `forVisionTasks` itself rejects, neither delegate is tried for that source. In tasks-vision 1.2.3 it only builds the Wasm file URLs (1.x no longer ships a non-SIMD Wasm build or `isSimdSupported`), so Wasm/model load failures surface in `createFromOptions` and both delegates are tried before moving on. If all fail, a Japanese error is thrown and the splash screen offers a retry.
- Version bumps: the Wasm path and CDN URL follow the installed package version automatically. A lite model change needs `liteModelCdn` and `liteModelSha256` in `vite.config.ts`; `full`/`heavy` URLs are in `poseTracker.ts`.

### PWA
`vite-plugin-pwa` in `vite.config.ts` (`registerType: 'autoUpdate'`, inline registration, `display: 'standalone'`). The service worker precaches the built `js/css/html/ico/png/svg` files but **excludes `mediapipe/**`**. Runtime caching covers Google Fonts, `cdn.jsdelivr.net` (CacheFirst) and `storage.googleapis.com/mediapipe-models/` (CacheFirst). It also covers the same-origin `mediapipe/` wasm and lite model (CacheFirst; the model cache name carries the model hash). Offline pose tracking has not been verified.

### The render loop pattern (critical to understand before editing BodyCanvas)
The `requestAnimationFrame` loop in `BodyCanvas` is created **once** in a `useEffect` whose dependencies are all stable, so it keeps the closures from the first render. Therefore:
- Props and callbacks the loop reads are mirrored into `*Ref`s by a sync `useEffect` ("Sync props and state into refs"), and the loop reads `xxxRef.current`. When adding a prop the loop must react to, you **must** add a matching ref and sync it, or the loop will read a stale value.
- Each game hook's `updateAndDraw…` function (and `triggerKanjiSuccess` / `kanjiState`) is mirrored into a ref by a sync effect in `useGames`, so the loop calls the freshest closure.
- The loop effect lists its dependencies (ESLint `react-hooks/exhaustive-deps` is on), but they are all stable callbacks and refs, so it still runs once. Passing a callback that changes per render would restart the loop (and its cleanup cancels calibration/reset), so give new loop-facing callbacks stable identities (`useCallback` over refs) or read them through a ref.

Transient visual state (trails, particles, ripples, calibration progress, button hover progress, smoothed joints) also lives in refs, not React state — React state is used for things that drive DOM/JSX (the HTML title overlays for pose / trace / kanji, the status indicator, splash screen).

### Joint smoothing & mirroring
Raw landmarks are lerped (25%/frame) into `smoothedJointsRef` for stable lines. Coordinates are **horizontally mirrored** (`x = (1.0 - rawPt.x) * width`) so the canvas behaves like a real mirror. MediaPipe's anatomical naming is from the *subject's* perspective, so with the mirroring `joints.lWrist` (index 15) should appear on the *left* side of the canvas, as in a mirror. Landmark indices used: nose 0, eyes 2/5, shoulders 11/12, elbows 13/14, wrists 15/16, hand points 17–22 (index fingers 19/20), hips 23/24, knees 25/26, ankles 27/28.

### Theme colors and camera background
- Themes are applied by App setting `document.body.className = "theme-…"` in a `useLayoutEffect` (`cyberpunk` uses the `:root` defaults; `aurora`, `gold`, `monochrome` override them in [src/index.css](src/index.css)). Right/left coloring comes from `--color-right` / `--color-left`.
- `BodyCanvas` does **not** call `getComputedStyle` every frame: `readThemeColors` (`utils/themeColors.ts`) reads the CSS variables into `colorsRef` when `theme` changes (and lazily if the cache is still empty).
- `cameraBackground`: `"calibration"` (default, shown only while not calibrated), `"always"`, or `"never"`. When shown, the video is drawn mirrored at 0.25 alpha.
- Canvas `ctx.font` cannot resolve CSS variables; use the literal font stacks (`CANVAS_FONT_SANS` / `CANVAS_FONT_MONO`, or `KANJI_GUIDE_FONT`).

## Games

Game logic lives in [src/components/games/](src/components/games/) as custom hooks, each returning `reset`-style helpers and an `updateAndDraw…` function that the render loop calls (through `useGames`) when that game is active (the kanji hook exposes `clearCanvas`, `triggerSuccess` and `kanjiState`).

| `gameType` | Hook | Summary |
| --- | --- | --- |
| `pose` | `usePoseMatchingGame` | Hold a target pose (`gamePoses`, 6 poses) for 1.2 s. Upper-body calibration mode excludes `STAR POSE`, `FLAMINGO`, `SQUAT`. Uses `calculateAngle` from `utils/canvasDraw`. |
| `trace` | `useSlowTraceGame` | "イライラ棒": keep a wrist on a moving light along a path (`getTracePathPoint`). The course anchor (shoulders) is frozen when the countdown starts. 45 s rounds, then a breathing interval, then the next shape. |
| `kanji` | `useKanjiWritingGame` | Air-write a kanji from `kanjiList`. Only tracking points on the お手本 mask become ink points; clapping clears; the 完 air-button completes. No fist/point/open gesture trigger. |
| `balloon` | `useBalloonPopGame` | Pop balloons with hands, head, knees or ankles. 45 s. |
| `catch` | `useCatchDodgeGame` | Catch hearts (+1) with the body, keep the head away from spikes (−1). 45 s. |
| `balance` | `useBalanceGame` | "だるまさんがころんだ": alternate dash (3.5 s) and freeze (2.5 s) phases, scored from an approximate center of mass (shoulders 0.4, hips 0.6). 50 s. |
| `command` | `useCommandGame` | Follow jump / squat / left / right / turn commands (`isCommandMet`); squat, left and right need a 0.7 s hold. 60 s. |

Kanji specifics: `getKanjiBox` (center `height * 0.58`, side `height * 0.4`), `KANJI_GUIDE_FONT` and `KANJI_GUIDE_SLACK` are shared between the visible guide (`drawKanjiGuide` in `utils/overlayDraw.ts`) and the offscreen hit mask (hook) so both use the same glyph geometry. Change them together. The mask only gates which tracking points are accepted: segments joining accepted points are neither tested nor clipped, so ink can extend outside the guide (code comments claiming otherwise overstate this). See the [kanji spec](<docs/AR漢字アプリ（BodyEcho拡張）コンセプト仕様書.md>).

Spec documents in [docs/](docs/) exist only for the base mirror, `trace` and `kanji`. There is **no spec document for `pose`, `balloon`, `catch`, `balance` or `command`**. The mirror and trace specs are early design documents and differ from the implementation in places; the code is authoritative.

### Hands-free interaction
- Calibration: required landmarks (visibility > 0.65) stay in frame for 3 s — `full`: shoulders, hips, knees, ankles; `upper`: shoulders, hips.
- AR air-buttons appear after calibration: a seven-button arc around the face (形 / 道 / 書 / 風 / 心 / 止 / 令) in the menu; 戻 (quit) in a game, plus 完 (done) while writing a kanji. Hovering a hand pointer (index finger, wrist fallback) fills a progress ring (+1.8 per frame, about 1 s at 60 fps). Each hand drives only its nearest button; a 1.2 s cooldown follows a trigger; after 完, a hand still near the buttons is ignored until it moves away.
- Reset: both wrists above the head ("banzai"/Y-pose) for 1.5 s. **Disabled while a game is active.**

### Adding a new game (typical change)
1. Create `useXxxGame.ts` in `games/` returning `{ reset, updateAndDrawXxxGame }`.
2. Add the type to the `gameType` union everywhere it is spelled out: `GameType` in `types.ts` (used by `BodyCanvas.tsx` and the new modules), `App.tsx`, `ControlPanel.tsx` (props and the `onChange` cast), `useSlowTraceGame.ts` and `useKanjiWritingGame.ts` props.
3. In `games/useGames.ts`: call the hook; add the `updateAndDraw…Ref` and sync it in the mirror effect; call `reset` in `resetAllGames`; add the branch to `updateAndDrawActiveGame`. In `utils/airButtons.ts`: add the button to `MENU_BUTTONS` and the id to `createButtonProgress`.
4. Add the option and any controls in `ControlPanel.tsx`.

## Tests

Vitest, no separate Vitest config (it loads `vite.config.ts`). Test files sit next to their sources and cover pure logic only: `calculateAngle`, `gamePoses[].checkMatch`, `getTracePathPoint`, `isCommandMet`. Rendering, React components, camera and MediaPipe have no Vitest tests; the only browser test is `e2e/rotate180.e2e.ts` (the rotation toggle).

## Conventions

- TypeScript is loose in the game hooks: `joints` / `colors` are typed `any` there. ESLint turns `no-explicit-any` (and, for some hooks, `react-hooks/immutability` / `react-hooks/refs`) off only for the files listed at the end of [eslint.config.js](eslint.config.js); everywhere else these rules are errors. Don't add files to those lists; new code uses `BodyJoints` (`utils/bodyJoints.ts`) and the types in `src/types.ts`.
- Styling is vanilla CSS with CSS variables (some canvas colors and HTML overlay styles are inline in TS). New themes are defined as `body.theme-*` rules in CSS and need a button in `ControlPanel`.
- All sound goes through the `audioSynth` singleton; never add audio files.

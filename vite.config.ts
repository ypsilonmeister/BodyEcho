import { createHash } from 'node:crypto'
import { cp, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const require = createRequire(import.meta.url)
const visionDir = dirname(require.resolve('@mediapipe/tasks-vision'))
const { version: visionVersion } = require(join(visionDir, 'package.json'))
const wasmCdn = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${visionVersion}/wasm`
const liteModelName = 'pose_landmarker_lite.task'
const liteModelCdn = `https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/${liteModelName}`
const liteModelSha256 = '59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a'
const assetDir = 'public/mediapipe'

const sha256 = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex')

async function prepareMediaPipeAssets() {
  await mkdir(assetDir, { recursive: true })
  await cp(join(visionDir, 'wasm'), join(assetDir, visionVersion, 'wasm'), { recursive: true })

  const modelPath = join(assetDir, liteModelName)
  const cached = await readFile(modelPath).catch(() => undefined)
  if (cached && sha256(cached) === liteModelSha256) return

  const response = await fetch(liteModelCdn, { signal: AbortSignal.timeout(60_000) })
  if (!response.ok) throw new Error(`MediaPipe lite model download failed: HTTP ${response.status}`)
  const model = new Uint8Array(await response.arrayBuffer())
  if (sha256(model) !== liteModelSha256) throw new Error('MediaPipe lite model checksum mismatch')
  const temporaryModel = `${modelPath}.${process.pid}.tmp`
  await writeFile(temporaryModel, model)
  await rename(temporaryModel, modelPath)
}

// https://vite.dev/config/
const config = defineConfig({
  define: {
    __MEDIAPIPE_VERSION__: JSON.stringify(visionVersion),
    __MEDIAPIPE_WASM_CDN__: JSON.stringify(wasmCdn),
    __MEDIAPIPE_LITE_MODEL_CDN__: JSON.stringify(liteModelCdn),
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'inline',
      manifest: {
        name: 'Body Image Mirror',
        short_name: 'BodyEcho',
        description: '身体感覚（固有受容覚）の認識や力加減に難しさを抱えるお子様のための、不要なノイズを排除したAR骨格デジタルミラー。',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'any',
        icons: [
          {
            src: 'favicon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any'
          },
          {
            src: 'favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any'
          }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        globIgnores: ['**/node_modules/**/*', 'mediapipe/**'],
        runtimeCaching: [
          // Same-origin MediaPipe files (the wasm alone is about 15 MB): too big
          // to precache, but worth keeping after the first start. The wasm path has the package
          // version in it; the model cache name has the model hash.
          {
            urlPattern: /\/BodyEcho\/mediapipe\/[^/]+\/wasm\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mediapipe-local-wasm',
              expiration: { maxEntries: 8 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /\/BodyEcho\/mediapipe\/pose_landmarker_lite\.task$/,
            handler: 'CacheFirst',
            options: {
              cacheName: `mediapipe-local-model-${liteModelSha256.slice(0, 8)}`,
              expiration: { maxEntries: 1 },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\//i,
            handler: 'StaleWhileRevalidate',
            options: {
              cacheName: 'google-fonts-stylesheets',
              expiration: { maxEntries: 10, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\//i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-webfonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mediapipe-wasm-cache',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            urlPattern: /^https:\/\/storage\.googleapis\.com\/mediapipe-models\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'mediapipe-models-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          }
        ]
      }
    })
  ],
  base: '/BodyEcho/',
})

export default defineConfig(async ({ isPreview, mode }) => {
  if (!isPreview && mode !== 'test') await prepareMediaPipeAssets()
  return config
})

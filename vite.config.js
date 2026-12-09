import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { PROVIDER_ORIGINS } from './src/core/providers.js'

// GitHub Pages cannot send HTTP security headers, so the production build carries its
// Content-Security-Policy as a <meta> tag. Dev mode skips it (Vite's dev server injects
// inline scripts). The page may only talk to the LLM providers it lists plus a model
// running on this computer, so even injected code could not post a key anywhere else.
const localModels = ['http://localhost:*', 'http://127.0.0.1:*']
const remote = PROVIDER_ORIGINS.filter((o) => o.startsWith('https://'))
export const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  `connect-src 'self' ${[...remote, ...localModels].join(' ')}`,
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  // no upgrade-insecure-requests: it would rewrite http://localhost (Ollama) to https and break it
].join('; ')

const securityMeta = {
  name: 'security-meta',
  apply: 'build',
  transformIndexHtml: () => [
    { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
  ],
}

// base './' so the build works from GitHub Pages (/pitchperfect/) or any static host
export default defineConfig({ plugins: [react(), securityMeta], base: './', build: { sourcemap: false } })

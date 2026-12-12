// SPDX-License-Identifier: Apache-2.0
// TiCity changes Copyright 2026 TiCity contributors.

import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const entry = (relativePath: string) =>
  fileURLToPath(new URL(relativePath, import.meta.url))

const pkg = JSON.parse(readFileSync(entry('./package.json'), 'utf8')) as {
  version: string
}

const legalFileNames = ['LICENSE', 'NOTICE'] as const

function shortGitSha(): string {
  const supplied = process.env.TICITY_GIT_SHA ?? process.env.GITHUB_SHA
  if (supplied && /^[0-9a-f]{7,40}$/i.test(supplied)) {
    return supplied.slice(0, 7).toLowerCase()
  }

  try {
    return execFileSync('git', ['rev-parse', '--short=7', 'HEAD'], {
      cwd: entry('.'),
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return 'unknown'
  }
}

export default defineConfig({
  // A relative base keeps all three static pages deployable both on GitHub
  // Pages and from a local folder without a server-side router.
  base: './',
  plugins: [
    {
      name: 'ticity-offline-policy',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          // City initializes locale and theme before paint. Only authorize
          // that exact bootstrap, without enabling arbitrary inline scripts.
          const bootstrap = html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
          const hash = bootstrap
            ? ` 'sha256-${createHash('sha256').update(bootstrap).digest('base64')}'`
            : ''
          const policy = [
            "default-src 'none'",
            `script-src 'self'${hash}`,
            "style-src 'self' 'unsafe-inline'",
            "img-src 'self' data: blob:",
            "font-src 'self'",
            "connect-src 'none'",
            "base-uri 'none'",
            "form-action 'none'",
          ].join('; ')
          return [{
            tag: 'meta',
            attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
            injectTo: 'head-prepend',
          }]
        },
      },
    },
    {
      name: 'ticity-legal-documents',
      generateBundle() {
        for (const fileName of legalFileNames) {
          this.emitFile({
            type: 'asset',
            fileName,
            source: readFileSync(entry(`./${fileName}`), 'utf8'),
          })
        }
      },
    },
  ],
  define: {
    __TICITY_VERSION__: JSON.stringify(pkg.version),
    __TICITY_GIT_SHA__: JSON.stringify(shortGitSha()),
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        city: entry('./index.html'),
        machine: entry('./machine/index.html'),
        diagnose: entry('./diagnose/index.html'),
      },
    },
  },
  test: {
    include: [
      'src/tidb/**/*.test.ts',
      'test/tidb/**/*.test.ts',
    ],
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '.claude/**',
      '.agents/**',
    ],
    testTimeout: 10_000,
  },
})

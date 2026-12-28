import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'

const empty = process.env.BLOG_TEST_EMPTY === 'true'
const baseURL = 'http://127.0.0.1:3197'
process.env.BLOG_TEST_PASSWORD ||= randomUUID()

export default defineConfig({
  testDir: 'tests',
  forbidOnly: !!process.env.CI,
  testMatch: empty ? '**/empty.ts' : '**/*.spec.ts',
  timeout: 40_000,
  reporter: 'list',
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL || (process.platform === 'win32' ? 'msedge' : undefined),
    viewport: { width: 1366, height: 820 },
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  workers: 1,
  webServer: [
    {
      command: 'mvn -f backend/pom.xml -q spring-boot:test-run' + (empty ? ' -Dspring-boot.run.arguments=--blog.seed-samples=false' : ''),
      env: {
        SPRING_PROFILES_ACTIVE: 'test', SERVER_PORT: '18087', BLOG_STATS_ENABLED: String(!empty),
        BLOG_TEST_PASSWORD: process.env.BLOG_TEST_PASSWORD, BLOG_UPLOADS: 'target/test-uploads/' + randomUUID(),
      },
      url: 'http://127.0.0.1:18087/api/ready',
      // 干净的运行器首次启动后端时需要下载 Maven 依赖。
      timeout: process.env.CI ? 300_000 : 120_000,
    },
    {
      command: 'node scripts/preview.mjs',
      env: {
        PORT: '3197', NUXT_API_BASE: 'http://127.0.0.1:18087',
        NUXT_PUBLIC_SITE_URL: empty ? '' : 'https://blog.example',
        NUXT_PUBLIC_INDEXABLE: String(!empty),
      },
      url: baseURL + '/admin/login',
    },
  ],
})

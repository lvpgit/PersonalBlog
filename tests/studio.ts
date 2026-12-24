import { expect, type Page } from '@playwright/test'

export async function checkWidth(page: Page) {
  await page.evaluate(async () => { await document.fonts.ready })
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0)
}

export async function enter(page: Page) {
  await page.getByLabel('账号').fill('author')
  await page.getByLabel('密码').fill(process.env.BLOG_TEST_PASSWORD!)
  await page.getByRole('button', { name: '登录', exact: true }).click()
}

export async function signIn(page: Page) {
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/admin\/login$/)
  await enter(page)
  await page.waitForURL('/admin')
  await expect(page.getByRole('heading', { name: '文章管理' })).toBeVisible()
}

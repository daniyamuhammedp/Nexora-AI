// Runs real browser navigation, authentication, CRUD, and screenshot checks.

import { test, expect } from '@playwright/test'
import fs from 'node:fs'

const auditUser = {
  fullName: 'UI Audit User',
  email: `ui-audit-${Date.now()}@example.invalid`,
  password: 'UIAuditPassword123!'
}

const routes = [
  ['/', 'Dashboard'],
  ['/ai-workspace', 'AI Workspace'],
  ['/knowledge-base', 'Knowledge Base'],
  ['/tasks', 'Tasks'],
  ['/agents', 'AI Agents'],
  ['/integrations', 'Integrations'],
  ['/analytics', 'Analytics'],
  ['/settings', 'Settings'],
]

test.beforeAll(async () => {
  fs.mkdirSync('../docs/screenshots/desktop', { recursive: true })
  fs.mkdirSync('../docs/screenshots/mobile', { recursive: true })
  fs.mkdirSync('../docs/screenshots/tablet', { recursive: true })
})

test('authentication pages are responsive and screenshots are captured', async ({ page }) => {
  for (const [route, name] of [['/login', 'Login'], ['/register', 'Register']]) {
    await page.goto(route)
    await expect(page.getByText(name === 'Login' ? 'Welcome back' : 'Create your account', { exact: true })).toBeVisible()
    await page.screenshot({
      path: `../docs/screenshots/desktop/${name.toLowerCase()}.png`,
      fullPage: true,
    })
    await page.setViewportSize({ width: 375, height: 812 })
    await page.screenshot({
      path: `../docs/screenshots/mobile/${name.toLowerCase()}.png`,
      fullPage: true,
    })
  }
})

test('registration, navigation, CRUD controls, responsive layouts and screenshots', async ({ page }) => {
  const consoleErrors = []
  page.on('console', message => {
    if (message.type() === 'error') consoleErrors.push(message.text())
  })
  page.on('pageerror', error => consoleErrors.push(error.message))

  await page.goto('/register')
  await page.getByLabel('Full name').fill(auditUser.fullName)
  await page.getByLabel('Email address').fill(auditUser.email)
  await page.getByLabel('Password').fill(auditUser.password)
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/$/)

  for (const [route, name] of routes) {
    await page.goto(route)
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
    await page.screenshot({
      path: `../docs/screenshots/desktop/${name.toLowerCase().replaceAll(' ', '-')}.png`,
      fullPage: true,
    })

    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflow, `${name} has horizontal overflow`).toBe(false)

    await page.setViewportSize({ width: 768, height: 1024 })
    await page.screenshot({
      path: `../docs/screenshots/tablet/${name.toLowerCase().replaceAll(' ', '-')}.png`,
      fullPage: true,
    })
    const tabletOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(tabletOverflow, `${name} tablet has horizontal overflow`).toBe(false)

    await page.setViewportSize({ width: 1920, height: 1080 })
    const desktopWideOverflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(desktopWideOverflow, `${name} 1920px desktop has horizontal overflow`).toBe(false)
  }

  await page.goto('/tasks')
  await page.getByRole('button', { name: 'Create Task', exact: true }).last().click()
  await page.getByLabel('Task title').fill(`Browser audit task ${Date.now()}`)
  await page.getByLabel('Description').fill('Created by the Playwright end-to-end audit.')
  await page.getByRole('button', { name: 'Create Task', exact: true }).last().click()
  await expect(page.getByText(/Browser audit task/).first()).toBeVisible()

  await page.goto('/agents')
  await page.getByRole('button', { name: 'Create Agent' }).click()
  await page.getByLabel('Agent name').fill('Browser Audit Agent')
  await page.getByLabel('Description').fill('Temporary browser audit agent.')
  await page.getByRole('button', { name: 'Create Agent', exact: true }).last().click()
  await expect(page.getByText('Browser Audit Agent').first()).toBeVisible()

  await page.goto('/settings')
  await page.getByText('Notifications', { exact: true }).last().click()
  await page.getByRole('switch').first().click()
  await page.getByRole('button', { name: 'Save Changes' }).click()
  await expect(page.getByText(/Preferences saved/)).toBeVisible()

  for (const [route, name] of routes) {
    await page.goto(route)
    await page.setViewportSize({ width: 375, height: 812 })
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
    const mobile375Overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(mobile375Overflow, `${name} 375px mobile has horizontal overflow`).toBe(false)

    await page.setViewportSize({ width: 390, height: 844 })
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible()
    await page.screenshot({
      path: `../docs/screenshots/mobile/${name.toLowerCase().replaceAll(' ', '-')}.png`,
      fullPage: true,
    })
    const overflow = await page.evaluate(() =>
      document.documentElement.scrollWidth > document.documentElement.clientWidth,
    )
    expect(overflow, `${name} mobile has horizontal overflow`).toBe(false)
  }

  expect(consoleErrors.filter(error =>
    !error.includes('Failed to load resource') &&
    !error.includes('favicon'),
  ), 'Unexpected browser console errors').toEqual([])

  await page.goto('/')
  if (await page.getByRole('button', { name: 'Open navigation menu' }).isVisible()) {
    await page.getByRole('button', { name: 'Open navigation menu' }).click()
  }
  await page.getByRole('button', { name: 'Logout' }).click()
  await expect(page).toHaveURL(/\/login/)
})

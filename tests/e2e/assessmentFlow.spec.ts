import { test, expect } from '@playwright/test';

test.describe('QuizSphere public experience', () => {
  test('landing page introduces the product and accepts a room code', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: /bring every classroom into the conversation/i })).toBeVisible();
    await expect(page.getByPlaceholder(/enter room code/i)).toBeVisible();

    await page.getByPlaceholder(/enter room code/i).fill('bio991');
    await page.getByRole('button', { name: /join room/i }).click();
    await expect(page).toHaveURL(/\/join\?code=BIO991$/);
  });

  test('publishes install metadata and a working app shell service worker', async ({ page }) => {
    await page.goto('/');

    const manifestResponse = await page.request.get('/manifest.webmanifest');
    expect(manifestResponse.ok()).toBeTruthy();
    const manifest: {
      name: string;
      display: string;
      icons: Array<{ src: string; sizes: string; type: string }>;
    } = await manifestResponse.json();

    expect(manifest.name).toContain('QuizSphere');
    expect(manifest.display).toBe('standalone');
    expect(manifest.icons.map((icon) => icon.sizes)).toContain('192x192');
    expect(manifest.icons.map((icon) => icon.sizes)).toContain('512x512');
    for (const icon of manifest.icons) {
      expect((await page.request.get(icon.src)).ok()).toBeTruthy();
    }

    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
    const workerResponse = await page.request.get('/sw.js');
    expect(workerResponse.ok()).toBeTruthy();
  });

  test('keeps teacher pages behind authentication', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible();
  });

  test('fits a narrow Android viewport and exposes touch navigation', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    for (const route of ['/', '/join', '/login', '/register']) {
      await page.goto(route);
      const width = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(width, `Unexpected horizontal page overflow on ${route}`).toBeLessThanOrEqual(360);
    }

    await page.goto('/');
    await page.getByRole('button', { name: 'Toggle navigation menu' }).click();
    await expect(page.locator('#mobile-navigation')).toBeVisible();
    await expect(page.locator('#mobile-navigation').getByRole('link', { name: 'Join room' })).toBeVisible();
  });
});

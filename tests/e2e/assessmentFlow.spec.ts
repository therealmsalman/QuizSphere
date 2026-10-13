import { test, expect } from '@playwright/test';

test.describe('QuizSphere End-to-End User Journeys', () => {
  test('Landing Page renders branding and quick room join input', async ({ page }) => {
    await page.goto('/');

    // Check title and brand logo
    await expect(page.locator('text=QuizSphere').first()).toBeVisible();
    await expect(page.locator('text=Instant Classroom Assessments')).toBeVisible();

    // Check room PIN entry input
    const pinInput = page.locator('input[placeholder*="ENTER ROOM CODE"]');
    await expect(pinInput).toBeVisible();

    // Enter room code and submit
    await pinInput.fill('BIO991');
    await page.click('button:has-text("Join Room")');

    // Should navigate to join page with pre-filled code
    await expect(page).toHaveURL(/.*join\?code=BIO991/);
    await expect(page.locator('text=Join Assessment Arena')).toBeVisible();
  });

  test('Teacher Portal displays active assessment controls and live launcher', async ({ page }) => {
    await page.goto('/dashboard');

    // Verify teacher dashboard components
    await expect(page.locator('text=Classroom Assessments')).toBeVisible();
    await expect(page.locator('button:has-text("Launch Assessment")').first()).toBeVisible();

    // Click launch live assessment modal
    await page.click('button:has-text("Launch Assessment")');
    await expect(page.locator('text=Launch Live Assessment Room')).toBeVisible();
    await expect(page.locator('text=Student-Paced')).toBeVisible();
    await expect(page.locator('text=Teacher-Paced')).toBeVisible();
  });

  test('Admin Oversight portal provides user governance and security audit tabs', async ({ page }) => {
    await page.goto('/admin');

    // Verify administrator oversight header and metrics
    await expect(page.locator('text=System Oversight & Governance')).toBeVisible();
    await expect(page.locator('text=Registered Users')).toBeVisible();
    await expect(page.locator('text=Active Live Rooms')).toBeVisible();

    // Switch to User Governance tab
    await page.click('button:has-text("User Governance")');
    await expect(page.locator('text=User Governance & Privilege Delegation')).toBeVisible();
    await expect(page.locator('text=Dr. Sarah Mitchell')).toBeVisible();

    // Switch to Security Audit Logs tab
    await page.click('button:has-text("Security Audit Logs")');
    await expect(page.locator('text=Security & Operational Audit Trail')).toBeVisible();

    // Switch to Platform Settings tab
    await page.click('button:has-text("Platform & Storage Settings")');
    await expect(page.locator('text=Supabase Storage Diagnostic & Asset Tester')).toBeVisible();
  });

  test('Results dashboard renders live matrix, projector mode, and CSV export', async ({ page }) => {
    await page.goto('/results/sess-demo-001');

    // Verify score summary KPIs
    await expect(page.locator('text=Class Average')).toBeVisible();
    await expect(page.locator('text=Pass Rate')).toBeVisible();

    // Verify Socrative response matrix
    await expect(page.locator('text=Student Response Matrix')).toBeVisible();
    await expect(page.locator('text=Alex Rivera')).toBeVisible();

    // Test Projector Mode (Hide Student Names)
    await page.click('button:has-text("Hide Names")');
    await expect(page.locator('text=Student 1')).toBeVisible();

    // Verify Export to CSV button
    await expect(page.locator('button:has-text("Export CSV")')).toBeVisible();
  });
});

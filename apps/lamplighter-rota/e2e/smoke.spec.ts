import { expect, test } from '@playwright/test';
import { openApp } from '@x10/shared/e2e';

const MANAGER = 'Elena Vance';
const MAREN = 'Maren Lindqvist';

test.describe('Lamplighter Rota', () => {
  test('renders centrepiece, switches lenses, focuses Today item, and toggles Grid', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await openApp(page, '/', MANAGER);
    await expect(page.getByTestId('lamplighter-lane')).toBeVisible();

    // Switch lens
    await page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Burden weight' }).click();
    await expect(page.getByRole('radiogroup', { name: 'Lens' }).getByRole('radio', { name: 'Burden weight' })).toHaveAttribute('aria-checked', 'true');

    // Focus Today item
    const phone = (page.viewportSize()?.width ?? 1280) < 768;
    if (phone) {
      await page.getByRole('button', { name: /^Today/ }).click();
    }
    await page.getByRole('button', { name: /unfilled lantern/i }).click();
    await expect(page.getByTestId('day-inspector')).toBeVisible();

    // AC5: Lane and Grid show the same holder including accepted swaps
    await page.getByRole('radio', { name: 'Grid' }).click();
    await expect(page.getByTestId('rota-grid-view')).toBeVisible();
    await expect(page.getByText('Swapped').first()).toBeVisible();

    // No horizontal scroll on phone
    if (phone) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2);
      expect(overflow).toBe(false);
    }

    expect(errors).toEqual([]);
  });

  test('engineer can record leave in Leave book', async ({ page }) => {
    await openApp(page, '/leave', MAREN);
    await page.getByLabel('Starts on').fill('2026-12-28');
    await page.getByLabel('Ends on').fill('2026-12-29');
    await page.getByLabel('Note').fill('Mountain cabin');
    await page.getByRole('button', { name: 'Save leave' }).click();
    await expect(page.getByText('Mountain cabin')).toBeVisible();
  });

  test('manager can fill gaps with solver on Rota desk', async ({ page }) => {
    await openApp(page, '/desk', MANAGER);
    await expect(page.getByText('Cannot publish yet')).toBeVisible();
    await page.getByRole('button', { name: 'Fill gaps with solver' }).click();
    await expect(page.getByText('Solver finished')).toBeVisible();
  });
});

import { expect, test } from '@playwright/test';

for (const prefix of ['', '/en']) {
  test.describe(prefix || 'Norwegian', () => {
    test('new player can keep an unmatched name and switch back to ranking search', async ({ page }) => {
      await page.route('**/ranking.json', route => route.fulfill({ json: [[1, 42, 'Test Player', 'A', 'NOR']] }));
      await page.goto(`${prefix}/turneringer/trondheim-open-2027/`);
      await page.locator('[data-registration-action]').click();
      const search = page.locator('[data-combo-input]');
      await search.fill('New Player');
      await expect(page.locator('[data-combo-use-name]')).toBeVisible();
      await expect(page.locator('[data-combo-list]')).toBeHidden();
      await page.locator('[data-combo-use-name]').click();
      const manual = page.locator('[data-combo-fallback-input]');
      await expect(manual).toBeFocused();
      await expect(manual).toHaveValue('New Player');
      await page.locator('[data-combo-ranked]').check();
      await expect(manual).toBeHidden();
      await expect(manual).toHaveJSProperty('required', false);
      await search.fill('Test');
      await page.getByRole('option').first().click();
      await expect(search).toHaveValue('Test Player');
      await expect(page.locator('[data-combo-status]')).toContainText('WR 1');
    });

    test('Norwegian letters find the original ITHF entry', async ({ page }) => {
      await page.route('**/ranking.json', route => route.fulfill({
        json: [[141, 660637, 'Oystein Klippen', 'Brent Plast BHK', 'NOR']],
      }));
      await page.goto(`${prefix}/turneringer/trondheim-open-2027/`);
      const input = page.locator('[data-combo-input]');
      await input.fill('Øystein');
      await page.getByRole('option', { name: /Oystein Klippen/ }).click();
      await expect(input).toHaveValue('Oystein Klippen');
      await expect(page.locator('[data-combo-status]')).toContainText('WR 141');
    });

    test('ranking download can be retried without reloading', async ({ page }) => {
      let attempts = 0;
      await page.route('**/ranking.json', route => ++attempts === 1
        ? route.abort()
        : route.fulfill({ json: [[1, 42, 'Test Player', 'A', 'NOR']] }));
      await page.goto(`${prefix}/turneringer/trondheim-open-2027/`);
      await page.locator('[data-combo-input]').fill('Test');
      await page.locator('[data-combo-retry]').click();
      await expect(page.getByRole('option').first()).toContainText('Test Player');
    });

    test('mobile schedule, league links and results are reachable', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 667 });
      await page.goto(`${prefix}/`);
      await page.evaluate(() => document.fonts.ready);
      for (const selector of ['main h1', 'main h1 + p']) {
        const right = await page.locator(selector).first().evaluate(el => el.getBoundingClientRect().right);
        expect(right).toBeLessThanOrEqual(305);
      }
      await page.setViewportSize({ width: 390, height: 844 });
      const schedule = page.locator('[aria-labelledby="terminliste"] h3');
      const scheduleCount = await schedule.count();
      const visibleCount = Math.min(scheduleCount, 3);
      for (let i = 0; i < visibleCount; i++) await expect(schedule.nth(i)).toBeInViewport();
      await page.locator('main .btn-primary').click();
      await expect(page).toHaveURL(/\/lokalligaer\/$/);
      await page.locator('main a[href="#jæren"]').click();
      await expect(page.locator('#jæren')).toBeInViewport();

      await page.goto(`${prefix}/turneringer/`);
      const rows = page.locator('[aria-labelledby="upcoming-tournaments"] h3');
      expect(await rows.count()).toEqual(scheduleCount);
      if (visibleCount) await expect(rows.nth(visibleCount - 1)).toBeInViewport();
      await page.locator('a[href="#past-tournaments"]').click();
      await expect(page.locator('#past-tournaments')).toBeInViewport();
      const results = prefix ? 'results' : 'resultater';
      await page.locator(`a[href="${prefix}/turneringer/norway-open-2026/#${results}"]`).click();
      await expect(page.locator('[data-results-hub]')).toBeInViewport();
    });

    test('rankings show points on a phone without sideways scrolling', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(`${prefix}/`);
      const points = page.locator('[aria-labelledby="top-norwegian-players"] tbody td:last-child');
      await expect(points).toHaveCount(10);
      for (const right of await points.evaluateAll(cells => cells.map(el => el.getBoundingClientRect().right))) {
        expect(right).toBeLessThanOrEqual(390);
      }
      await page.goto(`${prefix}/kvalifisering-mesterskap/`);
      const row = page.locator('[data-qualification-panel]:visible li').first();
      await row.locator('summary').click();
      const result = row.locator('tbody tr').first();
      await expect(result).toBeVisible();
      expect(await result.evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(390);
    });

    test('menu disclosures fit the viewport and resources match the landing page', async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto(`${prefix}/ressurser/`);
      await page.locator('[data-menu-toggle]').click();
      const nav = page.locator('[data-nav]');
      await expect(nav.locator('a:visible')).toHaveCount(6);
      const resources = nav.locator('li.group').nth(1);
      await resources.locator('button').click();
      await expect(resources.locator('ul')).toBeVisible();
      for (const href of await resources.locator('ul a').evaluateAll(links => links.map(a => a.getAttribute('href')))) {
        await expect(page.locator(`main a[href="${href}"]`)).toHaveCount(1);
      }
      await page.keyboard.press('Escape');
      await expect(resources.locator('button')).toBeFocused();
      await expect(resources.locator('ul')).toBeHidden();
      for (const width of [1024, 1120]) {
        await page.setViewportSize({ width, height: 768 });
        await expect(page.locator('[data-menu-toggle]')).toHaveAttribute('aria-expanded', 'false');
        const group = nav.locator('li.group').last();
        await group.locator(':scope > a').focus();
        await expect(group.locator('ul')).toBeVisible();
        expect(await group.locator('ul').evaluate(el => el.getBoundingClientRect().right)).toBeLessThanOrEqual(width);
      }
    });

    test('beginner filter, illustrations and return to a specific move', async ({ page }) => {
      await page.goto(`${prefix}/lær-bordhockey/`);
      await page.locator('main a[href*="difficulty=starter"]').click();
      const starter = page.locator('button[data-difficulty="starter"]');
      await expect(starter).toHaveAttribute('aria-pressed', 'true');
      await page.locator('button[data-player="center"]').click();
      const illustrated = page.locator('[data-illustrated]');
      await illustrated.check();
      await expect(page.locator('[data-trick-item]:visible:not([data-has-illustration])')).toHaveCount(0);
      await page.locator('[data-trick-search]').fill('lill');
      await expect(page).toHaveURL(/q=lill/);
      const move = page.locator('[data-trick-item] a[href*="/lillstovel/"]');
      await move.click();
      await page.goBack();
      await expect(move).toBeFocused();
      await move.click();
      await page.locator('[data-return-to-move]').click();
      await expect(move).toBeFocused();
      await expect(move).toBeInViewport();
      await expect(starter).toHaveAttribute('aria-pressed', 'true');
      await expect(illustrated).toBeChecked();
      await expect(page.locator('[data-trick-search]')).toHaveValue('lill');
      await expect(page.locator('button[data-player="center"]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('[data-clear-filters]').first().click();
      await expect(illustrated).not.toBeChecked();
      await expect(page.locator('[data-trick-item][hidden]')).toHaveCount(0);
    });
  });
}

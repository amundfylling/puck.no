import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.describe('Automated Accessibility Audits (axe)', () => {
  // The homepage hero fades in; scanning mid-animation reports false contrast
  // failures. The site already disables the animation for reduced motion.
  test.use({ reducedMotion: 'reduce' });
  const routesToTest = [
    '/',
    '/en/',
    '/lokalligaer/',
    '/turneringer/',
    '/turneringer/norway-open-2026/',
    '/post/nm-2026-dabs-drama-og-10-gull-på-rad/',
  ];

  for (const route of routesToTest) {
    test(`no critical or serious axe violations on ${route}`, async ({ page }) => {
      await page.goto(route);
      // Exclude third-party embedded iframes (e.g. YouTube player DOMs) because their internal
      // accessibility structure is served by YouTube and outside local federation control.
      // Host page wrapper attributes (title, loading=lazy, referrerpolicy) are verified statically by audit-generated.mjs.
      const accessibilityScanResults = await new AxeBuilder({ page }).exclude('iframe').analyze();

      const seriousOrCritical = accessibilityScanResults.violations.filter(
        (v) => v.impact === 'critical' || v.impact === 'serious',
      );

      expect(
        seriousOrCritical,
        `Axe accessibility violations found on ${route}:\n` +
          JSON.stringify(seriousOrCritical, null, 2),
      ).toEqual([]);
    });
  }
});

test.describe('Mobile Navigation Accessibility', () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test('mobile menu opens, updates aria-expanded, closes on Escape with focus return and closes on link click', async ({ page }) => {
    await page.goto('/');

    const menuToggle = page.locator('[data-menu-toggle]');
    const nav = page.locator('[data-nav]');

    // Initial state
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toHaveClass(/hidden/);

    // 1. Open mobile menu
    await menuToggle.click();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(nav).not.toHaveClass(/hidden/);

    // Escape key closes menu and returns focus
    await page.keyboard.press('Escape');
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toHaveClass(/hidden/);
    await expect(menuToggle).toBeFocused();

    // Link click closes menu
    await menuToggle.click();
    await expect(nav).not.toHaveClass(/hidden/);
    const firstLink = nav.locator('a').first();
    await firstLink.click();
    await expect(nav).toHaveClass(/hidden/);
  });
});

test.describe('Desktop Submenu Keyboard Navigation', () => {
  test.use({ viewport: { width: 1024, height: 768 } });

  test('desktop submenu opens when its parent link has keyboard focus', async ({ page, isMobile }) => {
    test.skip(isMobile, 'desktop navigation only');
    await page.goto('/');

    const navItem = page.locator('[data-nav] li.group').first();
    const parentLink = navItem.locator(':scope > a');
    const firstChild = navItem.locator('ul a').first();

    // Closed until the item is hovered or focused
    await expect(firstChild).toBeHidden();

    // Keyboard focus on the parent opens the submenu (focus-within)
    await parentLink.focus();
    await expect(firstChild).toBeVisible();

    // The disclosure is reachable even without a pointing device.
    await page.keyboard.press('Tab');
    const disclosure = navItem.locator('[data-submenu]');
    await expect(disclosure).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(firstChild).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(firstChild).toBeHidden();
    await expect(disclosure).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(firstChild).toBeVisible();
  });
});

test.describe('PostCard Stretched Link Behavior', () => {
  test('clicking card body navigates to post, clicking category pill navigates to category', async ({ page }) => {
    await page.goto('/');

    const firstCard = page.locator('article').first();
    const categoryPill = firstCard.locator('ul[aria-label] a').first();
    const categoryHref = await categoryPill.getAttribute('href');

    // Click category pill -> navigates to category page
    await categoryPill.click();
    await expect(page).toHaveURL(new RegExp(encodeURI(categoryHref!)));

    // Return home and click post title link -> navigates to post
    await page.goto('/');
    const postTitleLink = page.locator('article').first().locator('h3 a, h2 a').first();
    const postHref = await postTitleLink.getAttribute('href');
    await postTitleLink.click();
    await expect(page).toHaveURL(new RegExp(encodeURI(postHref!)));
  });
});

test.describe('Registration Form & Player Combobox', () => {
  // Needs a tournament whose registration is open; update when it closes.
  const REGISTRATION_PAGE = '/turneringer/trondheim-open-2027/';

  test('unranked fallback still works when the ranking fails to load', async ({ page }) => {
    // Intercept ranking.json to mock failure
    await page.route('/ranking.json', (route) => route.abort('failed'));

    await page.goto(REGISTRATION_PAGE);
    const comboInput = page.locator('[data-combo-input]').first();
    await comboInput.focus();
    await expect(page.locator('[data-combo-list]').first()).toBeHidden();

    // Unranked player fallback button operates cleanly
    const fallbackToggle = page.locator('[data-combo-fallback-toggle]').first();
    await fallbackToggle.click();
    const fallbackInput = page.locator('[data-combo-fallback-input]').first();
    await expect(fallbackInput).toBeVisible();
    await expect(fallbackInput).toBeFocused();
    await expect(fallbackInput).toHaveJSProperty('required', true);
    await fallbackInput.fill('Test Spiller');
    await expect(fallbackInput).toHaveValue('Test Spiller');
  });

  test('combobox options keyboard navigation with mocked ranking data', async ({ page }) => {
    await page.route('/ranking.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([[1, 101, 'Magnus Klippen', 'BPT', 'NOR', 1000, 1000]]),
      }),
    );

    await page.goto(REGISTRATION_PAGE);
    const comboInput = page.locator('[data-combo-input]').first();
    await comboInput.focus();
    await comboInput.fill('Magnus');

    const list = page.locator('[data-combo-list]').first();
    await expect(list).toBeVisible();

    // ArrowDown and Enter select option
    await page.keyboard.press('ArrowDown');
    const option = list.locator('[role="option"]').first();
    await expect(option).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('Enter');
    await expect(comboInput).toHaveValue('Magnus Klippen');
    await expect(list).toBeHidden();
  });

  test('tapping an option on a touch device selects it without falling through', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'uses CDP touch events');
    await page.route('/ranking.json', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          [1, 101, 'Magnus Klippen', 'BPT', 'NOR', 1000, 1000],
          [2, 102, 'Magnus Testesen', 'BPT', 'NOR', 900, 900],
        ]),
      }),
    );

    await page.goto(REGISTRATION_PAGE);
    const comboInput = page.locator('[data-combo-input]').first();
    await comboInput.focus();
    await comboInput.fill('Magnus');
    const option = page.locator('[data-combo-list] [role="option"]').first();
    await expect(option).toBeVisible();
    await option.scrollIntoViewIfNeeded();

    // Record where the click lands. On iOS the click that follows a tap used to
    // hit whatever was under the list after it closed on touch start
    // (the "can't find my name" toggle), switching the row to manual entry.
    await page.evaluate(() => {
      (window as unknown as { __clicks: string[] }).__clicks = [];
      document.addEventListener('click', (e) => {
        const el = e.target as HTMLElement;
        (window as unknown as { __clicks: string[] }).__clicks.push(el.closest('[role="option"]') ? 'option' : el.tagName);
      }, true);
    });
    const box = (await option.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await page.waitForTimeout(100);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });

    await expect(comboInput).toHaveValue('Magnus Klippen');
    await expect(page.locator('[data-combo-list]').first()).toBeHidden();
    await expect(page.locator('[data-combo-fallback-input]').first()).toBeHidden();
    expect(await page.evaluate(() => (window as unknown as { __clicks: string[] }).__clicks)).toEqual(['option']);
  });
});

test.describe('Viewport Overflow Tests', () => {
  for (const width of [320, 375]) {
    test(`no horizontal overflow at ${width}px width on major routes`, async ({ page }) => {
      await page.setViewportSize({ width, height: 667 });

      const routes = [
        '/',
        '/en/',
        '/lokalligaer/',
        '/en/lokalligaer/',
        '/turneringer/',
        '/en/turneringer/',
        '/turneringer/norway-open-2026/',
        '/post/nm-2026-dabs-drama-og-10-gull-på-rad/',
        '/personvern/',
        '/en/privacy/',
      ];

      for (const route of routes) {
        await page.goto(route);
        const isOverflowing = await page.evaluate(() => {
          return document.documentElement.scrollWidth > document.documentElement.clientWidth;
        });
        expect(isOverflowing, `Horizontal overflow detected on ${route} at ${width}px`).toBe(false);
      }
    });
  }
});

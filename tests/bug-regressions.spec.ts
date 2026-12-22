import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// One test per bug that has been fixed. Each fails without its fix.

test.describe('Timer player', () => {
  const openFirst = async (page: Page) => {
    await page.goto('/timere/');
    const player = page.locator('[data-player]').first();
    return { player, slider: player.locator('[data-progress]'), audio: player.locator('audio') };
  };

  test('a position chosen before play is where playback starts', async ({ page }) => {
    const { player, slider, audio } = await openFirst(page);
    const box = (await slider.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await player.locator('[data-play]').click();
    await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime / el.duration)).toBeGreaterThan(0.4);
    expect(Number(await slider.inputValue())).toBeGreaterThan(400);
  });

  for (const end of ['pointerup', 'pointercancel']) {
    test(`the slider keeps following playback after a press that ends in ${end} without a change`, async ({ page }) => {
      const { player, slider, audio } = await openFirst(page);
      await player.locator('[data-play]').click();
      await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
      await slider.dispatchEvent('pointerdown');
      await slider.dispatchEvent(end);
      await audio.evaluate((el: HTMLAudioElement) => { el.currentTime = el.duration * 0.75; });
      await expect.poll(async () => Number(await slider.inputValue())).toBeGreaterThan(700);
    });
  }

  test('play can be pressed again after the file failed to download', async ({ page }) => {
    await page.route('**/media/audio/**', (route) => route.abort());
    const { player, audio } = await openFirst(page);
    const button = player.locator('[data-play]');
    await button.click();
    await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.error !== null)).toBe(true);
    await expect(button).toHaveAccessibleName(/^Spill/);
    await page.unroute('**/media/audio/**');
    await button.click();
    await expect.poll(() => audio.evaluate((el: HTMLAudioElement) => el.currentTime)).toBeGreaterThan(0);
  });
});

test.describe('Combination search', () => {
  for (const [path, queries] of [
    ['/lær-bordhockey-kombinasjoner/', ['Spjass', 'pasning fra senter', 'lillstovel', 'Lillstøvel']],
    ['/en/lær-bordhockey-kombinasjoner/', ['Spjass', 'pass from centre', 'pass from center', 'lillstovel']],
  ] as const) {
    test(`${path}: suggested searches and names typed without ø give results`, async ({ page }) => {
      await page.goto(path);
      const search = page.locator('[data-trick-search]');
      // The first two are the examples the search field itself suggests.
      await expect(search).toHaveAttribute('placeholder', new RegExp(`${queries[0]}.+${queries[1]}`));
      const items = page.locator('[data-trick-item]');
      const total = await items.count();
      for (const query of queries) {
        await search.fill(query);
        await expect(page).toHaveURL(new RegExp(`[?&]q=${encodeURIComponent(query).replaceAll('%20', '\\+')}`));
        const visible = await items.filter({ visible: true }).count();
        expect(visible, query).toBeGreaterThan(0);
        expect(visible, query).toBeLessThan(total);
      }
    });
  }
});

test('the browser agent tool describes each tournament on its own', async ({ page }) => {
  await page.addInitScript(() => {
    const tools: Array<{ name: string }> = [];
    Object.assign(window, { agentTools: tools });
    Object.defineProperty(document, 'modelContext', { value: { registerTool: async (tool: { name: string }) => { tools.push(tool); } } });
  });
  await page.goto('/');
  const { events } = await page.evaluate(() => {
    const { agentTools } = window as unknown as { agentTools: Array<{ name: string; execute: (input: object) => Promise<{ events: Array<{ name: string; summary: string }> }> }> };
    return agentTools.find((tool) => tool.name === 'find-table-hockey-events')!.execute({ language: 'no' });
  });
  expect(events.length).toBeGreaterThan(1);
  for (const event of events) {
    expect(event.summary).toContain(event.name);
    const others = events.filter((other) => !event.name.includes(other.name) && event.summary.includes(other.name));
    expect(others, event.name).toEqual([]);
  }
});

test('the add-player button goes away when the team is full and comes back when a player is removed', async ({ page }) => {
  // Few tournaments are team tournaments, so make a single-player form into a
  // team form with one optional substitute before the page's own script starts.
  const addButtonClass = readFileSync('src/components/RegistrationForm.astro', 'utf8').match(/data-add-row class="([^"]+)"/)![1];
  await page.addInitScript((className) => {
    document.addEventListener('readystatechange', () => {
      const row = document.querySelector('[data-player-row]');
      if (document.readyState !== 'interactive' || !row) return;
      row.insertAdjacentHTML('afterend', `${row.outerHTML.replaceAll('reg-player-0', 'reg-player-1')}
        <button type="button" data-add-row class="${className}">Legg til</button>`);
      row.nextElementSibling!.insertAdjacentHTML('beforeend', '<button type="button" data-remove-row="1">Fjern</button>');
    });
  }, addButtonClass);
  // Needs a tournament whose registration is open; update when it closes.
  await page.goto('/turneringer/trondheim-open-2027/');
  const add = page.locator('[data-add-row]');
  const rows = page.locator('[data-player-row]');
  await expect(rows.filter({ visible: true })).toHaveCount(1);
  await add.click();
  await expect(rows.filter({ visible: true })).toHaveCount(2);
  await expect(add).toBeHidden();
  await page.locator('[data-remove-row]').click();
  await expect(rows.filter({ visible: true })).toHaveCount(1);
  await expect(add).toBeVisible();
});

test('the player suggestions stay open when the field is left and used again at once', async ({ page }) => {
  await page.route('**/ranking.json', (route) => route.fulfill({ json: [[1, 42, 'Test Player', 'A', 'NOR']] }));
  // Needs a tournament whose registration is open; update when it closes.
  await page.goto('/turneringer/trondheim-open-2027/');
  const search = page.locator('[data-combo-input]');
  await search.fill('Test');
  await expect(page.getByRole('option')).toBeVisible();
  await search.evaluate((input: HTMLInputElement) => {
    input.blur();
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  // Longer than the 150 ms after which leaving the field closes the list.
  await page.waitForTimeout(400);
  await expect(page.getByRole('option')).toBeVisible();
  await page.locator('[name="email"]').focus();
  await expect(page.locator('[data-combo-list]')).toBeHidden();
});

test.describe('Puck Awards results', () => {
  const results = {
    closes: '2027-01-10', switchOpen: true, deadlinePassed: false, open: true, total: 0, submissions: 0, categories: [],
  };

  test('logging in without a connection says so', async ({ page }) => {
    await page.route('**/api/awards/admin/results', (route) => route.fulfill({ status: 401, json: {} }));
    await page.route('**/api/awards/admin/session', (route) => route.abort());
    await page.goto('/puck-awards/resultater/');
    await page.getByLabel('Passord').fill('passord');
    await page.getByRole('button', { name: 'Logg inn' }).click();
    await expect(page.getByRole('alert')).toHaveText('Fikk ikke kontakt med serveren.');
  });

  test('the switch and logout report a failure instead of doing nothing', async ({ page }) => {
    await page.route('**/api/awards/admin/results', (route) => route.fulfill({ json: results }));
    await page.route('**/api/awards/admin/settings', (route) => route.abort());
    await page.route('**/api/awards/admin/session', (route) => route.fulfill({ status: 500, json: {} }));
    await page.goto('/puck-awards/resultater/');
    const state = page.locator('[data-r-state]');
    await page.getByRole('switch').click();
    await expect(state).toHaveText('Fikk ikke kontakt med serveren.');
    await page.getByRole('button', { name: 'Logg ut' }).click();
    await expect(state).toHaveText('Kunne ikke logge ut. Prøv igjen.');
    await expect(page.getByLabel('Passord')).toBeHidden();
  });
});

test.describe('Admin portal', () => {
  test('the registration button does the opposite of the live status it shows', async ({ page }) => {
    await page.goto('/admin/');
    const slug = (await page.locator('[data-open-toggle][data-open="true"]').first().getAttribute('data-open-toggle'))!;
    // Closed in the database after the site was built.
    await page.route('**/api/admin/overview.json', (route) => route.fulfill({ json: {
      tournaments: { [slug]: { players: 1, teams: 0, lastRegistrationAt: null, registrationOpen: false, resultsSyncedAt: null, resultStageCount: null } },
      totals: { registrations: 1, last7Days: 0 },
      recent: [],
    } }));
    let sent: unknown;
    await page.route('**/api/admin/registration-open', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { ok: true, message: 'Åpning er lagret.' } });
    });
    let question = '';
    page.on('dialog', async (dialog) => { question = dialog.message(); await dialog.accept(); });
    await page.reload();
    const button = page.locator(`[data-open-toggle="${slug}"]`);
    await expect(button).toHaveText('Stengt');
    await expect(button).toHaveAttribute('title', 'Klikk for å åpne påmeldingen');
    await button.click();
    await expect(button).toHaveText('Åpen');
    expect(question).toContain('ÅPNE');
    expect(sent).toEqual({ slug, open: true });
  });

  const registration = (id: number, name: string) => ({
    id, type: 'player', name, country: 'NOR', club: null, email: `spiller${id}@example.com`, phone: null,
    world_ranking: null, ranking_points: null, player_id: null, roster: null, answers: [], created_at: '2026-12-01 10:00:00',
  });

  test('a slow answer never replaces the list of the tournament that is selected now', async ({ page }) => {
    let slow = '';
    let releaseSlow = () => {};
    const held = new Promise<void>((resolve) => { releaseSlow = resolve; });
    await page.route('**/api/admin/registrations.json?*', async (route) => {
      const isSlow = new URL(route.request().url()).searchParams.get('slug') === slow;
      if (isSlow) await held;
      await route.fulfill({ json: [isSlow ? registration(1, 'Feil Turnering') : registration(2, 'Riktig Turnering')] });
    });
    await page.goto('/admin/pameldinger/');
    const select = page.locator('[data-tournament-select]');
    const slugs = await select.locator('option').evaluateAll((options) => options.map((option) => (option as HTMLOptionElement).value));
    const selected = await select.inputValue();
    const [first, second] = slugs.filter((slug) => slug !== selected);
    slow = first;
    await select.selectOption(first);
    await select.selectOption(second);
    const rows = page.locator('[data-rows]');
    await expect(rows).toContainText('Riktig Turnering');
    const late = page.waitForResponse((response) => response.url().includes(encodeURIComponent(first)));
    releaseSlow();
    await (await late).finished();
    await page.waitForTimeout(100);
    await expect(rows).toContainText('Riktig Turnering');
    await expect(rows).not.toContainText('Feil Turnering');
  });

  // Both take longer than the 150 ms the list stays open after the field loses focus.
  for (const how of ['a slow click', 'the keyboard']) {
    test(`a player can be picked from the ranking with ${how}`, async ({ page }) => {
      await page.route('**/ranking.json', (route) => route.fulfill({ json: [[29, 660648, 'Magnus Klippen', 'Brent Plast BHK', 'NOR', 3859, 895]] }));
      await page.route('**/api/admin/registrations.json?*', (route) => route.fulfill({ json: [] }));
      await page.goto('/admin/pameldinger/');
      await page.locator('[data-add]').click();
      const players = page.locator('[data-editor-players]');
      const input = players.locator('input').first();
      await input.fill('klippen');
      const match = players.getByRole('button', { name: /Magnus Klippen/ });
      if (how === 'a slow click') {
        await match.click({ delay: 400 });
      } else {
        await expect(match).toBeVisible();
        await input.press('Tab');
        await page.waitForTimeout(400);
        await expect(match).toBeFocused();
        await match.press('Enter');
      }
      await expect(input).toHaveValue('Magnus Klippen');
      await expect(players).toContainText('ITHF-ID 660648');
      await expect(match).toBeHidden();
    });
  }
});

test.describe('Illustration editor', () => {
  type Scene = { players: Array<{ id: string; role: string; position: [number, number] }>; paths: Array<{ points: Array<[number, number]>; label: [number, number] }> };
  const scene = async (page: Page) => JSON.parse(await page.locator('[data-editor-json]').inputValue()) as Scene;
  const tool = (page: Page) => page.locator('[data-editor-tool][aria-pressed="true"]');
  const onScreen = (page: Page, point: [number, number]) => page.locator('[data-editor-stage]').evaluate((element, [x, y]) => {
    const svg = element as SVGSVGElement;
    svg.scrollIntoView({ block: 'center' });
    const { x: left, y: top } = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()!);
    return { x: left, y: top };
  }, point);
  const drag = async (page: Page, from: [number, number], to: [number, number]) => {
    const start = await onScreen(page, from);
    const end = await onScreen(page, to);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 4 });
    await page.mouse.up();
  };

  test.beforeEach(async ({ page }) => {
    await page.goto('/admin/illustrasjoner/');
  });

  test('an arrow that starts at a player can be selected and moved', async ({ page }) => {
    const before = await scene(page);
    const center = before.players.find((player) => player.role === 'center')!;
    const target: [number, number] = [center.position[0] + 60, center.position[1] + 50];
    await page.locator('[data-editor-tool="line"]').click();
    await drag(page, center.position, target);
    await page.locator('[data-editor-tool="select"]').click();
    expect((await scene(page)).paths).toHaveLength(before.paths.length + 1);

    // The number sits where the arrow starts, on top of the player.
    const number = await onScreen(page, center.position);
    await page.mouse.click(number.x, number.y);
    await expect(page.locator('[data-editor-selection]')).toBeVisible();
    await expect(page.locator('[data-editor-player-selection]')).toBeHidden();

    await drag(page, center.position, [center.position[0] + 30, center.position[1] - 20]);
    const after = await scene(page);
    expect(after.players.find((player) => player.id === center.id)!.position).toEqual(center.position);
    const { label, points } = after.paths.at(-1)!;
    expect([label, points[0]]).not.toEqual([center.position, center.position]);
  });

  test('copying text with Ctrl or Cmd does not switch drawing tool', async ({ page }) => {
    await expect(tool(page)).toHaveAttribute('data-editor-tool', 'select');
    for (const shortcut of ['Control+c', 'Meta+c', 'Control+b', 'Control+l']) {
      await page.keyboard.press(shortcut);
      await expect(tool(page), shortcut).toHaveAttribute('data-editor-tool', 'select');
    }
    await page.keyboard.press('c');
    await expect(tool(page)).toHaveAttribute('data-editor-tool', 'curve');
  });

  test('a discarded draft is no longer reported as saved', async ({ page }) => {
    const state = page.locator('[data-editor-save-state]');
    await page.locator('[data-editor-add-player="attacker"]').click();
    await expect(state).toContainText('Lagret på denne enheten');
    page.on('dialog', (dialog) => dialog.accept());
    await page.locator('[data-editor-reset]').click();
    await expect(state).toContainText('Lastet fra nettsidens bygg');
  });

  test('an interrupted drag puts the player back', async ({ page }) => {
    const before = await scene(page);
    // A player with no arrow number on top of it.
    const { position } = before.players.find((player) => before.paths.every((path) =>
      [path.label, ...path.points].every(([x, y]) => Math.hypot(x - player.position[0], y - player.position[1]) > 40)))!;
    const start = await onScreen(page, position);
    const end = await onScreen(page, [position[0], position[1] + 60]);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x, end.y, { steps: 4 });
    expect((await scene(page)).players).not.toEqual(before.players);
    await page.locator('[data-editor-stage]').dispatchEvent('pointercancel');
    await page.mouse.up();
    expect((await scene(page)).players).toEqual(before.players);
  });
});

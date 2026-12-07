import type { Locator, Page } from '@playwright/test';
import { expect } from './harness';

/** Helpers for the hover card, shared by the specs. */

/**
 * Point at the badge until its card is open. The card closes on any scroll, so
 * the badge is first brought to the middle of the screen and the page given time
 * to report that scroll. (Saved pages have no styling: badges can end up at the
 * very edge, where pointing at them scrolls again.)
 */
export async function openCard(page: Page, badge: Locator): Promise<Locator> {
  const watched = page.locator('.wtw-card-host button[data-status="watched"]');
  await expect(async () => {
    await page.mouse.move(0, 0);
    await badge.evaluate(async (element) => {
      element.scrollIntoView({ block: 'center', inline: 'center' });
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    });
    await badge.hover();
    await expect(watched).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  return watched;
}

/**
 * The saved pages have no styling, so tiles have no size of their own. Give every
 * tile a card-sized box, like on the real sites.
 */
export const TILE_CSS = `<style>
  a[data-uia="standard-card"], article[data-testid="card"], a[data-testid="set-item"] {
    display: inline-block; position: relative; overflow: hidden; vertical-align: top;
    width: 240px; height: 135px; margin: 8px;
  }
</style>`;

/**
 * Click with the mouse, where the button is. `click()` retries a moving target
 * (the card fades in) by scrolling the page, which closes the card; a person's
 * click never scrolls.
 */
export async function clickInCard(page: Page, button: Locator): Promise<void> {
  await button.evaluate((element) => {
    const root = element.getRootNode() as ShadowRoot;
    return Promise.all(root.getAnimations().map((animation) => animation.finished));
  });
  const box = (await button.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}

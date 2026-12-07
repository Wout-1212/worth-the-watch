import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:https';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { chromium, expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { generate } from 'selfsigned';
import { IMDB_DATASET } from './imdb';

/**
 * Runs the production build (.output/chrome-mv3) in a real Chromium.
 *
 * Every host name resolves to a local HTTPS server, so the extension sees the
 * real addresses (www.netflix.com, datasets.imdbws.com, …) while nothing ever
 * leaves this machine. (Playwright's request interception isn't enough: it
 * misses the download made by the extension's background worker.)
 */

type Reply = { html: string } | { redirect: string } | { json: unknown };

/** Address ("www.netflix.com/browse") -> what the fake site answers. */
export type Site = Map<string, Reply>;

interface Fixtures {
  site: Site;
  context: BrowserContext;
  extensionId: string;
  /** Go through the welcome page: pick a mode and download the (fake) IMDb data. */
  setUp: (mode?: 'Ratings + tracking' | 'Ratings only') => Promise<void>;
}

const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

export const test = base.extend<Fixtures>({
  site: async ({}, use) => {
    await use(new Map());
  },

  context: async ({ site }, use) => {
    const pems = await generate([{ name: 'commonName', value: 'e2e' }]);
    const server = createServer({ key: pems.private, cert: pems.cert }, (req, res) => {
      const host = (req.headers.host ?? '').split(':')[0]!;
      const path = new URL(req.url ?? '/', 'https://x').pathname;
      const file = host === 'datasets.imdbws.com' ? IMDB_DATASET[path.slice(1)] : undefined;
      const reply = site.get(host + path);
      if (file) {
        res.writeHead(200, { 'content-length': file.length }).end(file);
      } else if (reply && 'redirect' in reply) {
        res.writeHead(302, { location: reply.redirect }).end();
      } else if (reply && 'json' in reply) {
        // Like TVmaze, any origin may read it.
        res
          .writeHead(200, {
            'content-type': 'application/json',
            'access-control-allow-origin': '*',
          })
          .end(JSON.stringify(reply.json));
      } else if (reply) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(reply.html);
      } else if (
        /\.(png|jpe?g|webp|gif)$/i.test(path) ||
        req.headers.accept?.startsWith('image/')
      ) {
        res.writeHead(200, { 'content-type': 'image/png' }).end(PIXEL);
      } else {
        res.writeHead(404).end();
      }
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    const { port } = server.address() as AddressInfo;

    const extension = resolve('.output/chrome-mv3');
    const profile = await mkdtemp(join(tmpdir(), 'wtw-e2e-'));
    const context = await chromium.launchPersistentContext(profile, {
      // The full Chromium: the default headless shell can't run extensions.
      channel: 'chromium',
      args: [
        `--disable-extensions-except=${extension}`,
        `--load-extension=${extension}`,
        `--host-resolver-rules=MAP * 127.0.0.1:${port}`,
        '--ignore-certificate-errors',
      ],
    });
    await use(context);
    await context.close();
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true });
  },

  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(new URL(worker.url()).host);
  },

  setUp: async ({ context, extensionId }, use) => {
    await use(async (mode = 'Ratings + tracking') => {
      const page = await context.newPage();
      await page.goto(`chrome-extension://${extensionId}/welcome.html`);
      await page.getByRole('radio', { name: new RegExp(`^${mode.replace('+', '\\+')}`) }).click();
      await page.getByRole('button', { name: /^Download \(about/ }).click();
      await expect(page.getByText('The IMDb data is ready.')).toBeVisible({ timeout: 20_000 });
      await page.close();
    });
  },
});

export { expect };

/** The popup's "3 watched · 1 watching" line: what is really stored. */
export async function openPopup(context: BrowserContext, extensionId: string): Promise<Page> {
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html`);
  return popup;
}

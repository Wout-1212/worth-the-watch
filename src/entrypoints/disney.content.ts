import { defineContentScript } from 'wxt/utils/define-content-script';
import { disneyAdapter } from '@/content/adapters/disney';
import { runContent } from '@/content/run';

// Disney+ in the browser. Its catalogue data is read by the page-world script
// disney-data.content.ts, which runs earlier; this one shows the badges.
export default defineContentScript({
  matches: ['https://www.disneyplus.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    runContent(disneyAdapter, ctx);
  },
});

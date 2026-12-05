import { defineContentScript } from 'wxt/utils/define-content-script';
import { netflixAdapter } from '@/content/adapters/netflix';
import { runContent } from '@/content/run';

export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    runContent(netflixAdapter, ctx);
  },
});

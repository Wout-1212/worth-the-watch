import { defineContentScript } from 'wxt/utils/define-content-script';
import { primeAdapter } from '@/content/adapters/prime';
import { runContent } from '@/content/run';

// primevideo.com is Prime Video's international site. Amazon's own domains
// (amazon.com/gp/video, …) can be added later if friends abroad need them.
export default defineContentScript({
  matches: ['https://www.primevideo.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    runContent(primeAdapter, ctx);
  },
});

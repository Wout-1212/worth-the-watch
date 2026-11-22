import { defineContentScript } from 'wxt/utils/define-content-script';
import { netflixAdapter } from '@/content/adapters/netflix';
import { runContent } from '@/content/run';

// The file name (netflix.content.ts) tells WXT this is a content script; the
// `matches` below end up in manifest.json and grant access to netflix.com.
export default defineContentScript({
  matches: ['https://www.netflix.com/*'],
  runAt: 'document_idle',
  main(ctx) {
    runContent(netflixAdapter, ctx);
  },
});

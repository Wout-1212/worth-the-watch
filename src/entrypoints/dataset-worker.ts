import { defineUnlistedScript } from 'wxt/utils/define-unlisted-script';
import { startWorker } from '@/dataset/worker';

// An "unlisted script": WXT bundles it as /dataset-worker.js inside the
// extension, in dev mode too. The offscreen document starts it as a Web
// Worker via runtime.getURL, so it always has the extension's own origin
// (a Worker can't be loaded from the dev server at localhost).
export default defineUnlistedScript(() => {
  startWorker();
});

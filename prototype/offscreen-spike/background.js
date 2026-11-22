// Spike (throwaway): can this browser run the planned dataset pipeline?
//   service worker -> offscreen document -> Web Worker -> fetch + gunzip + IndexedDB
// Click the toolbar icon to open spike.html, then press "Run test".

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'spike.html' });
});

function report(step, status, detail) {
  chrome.runtime.sendMessage({ target: 'spike', step, status, detail }).catch(() => {});
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.target !== 'background') return;
  if (msg.type === 'run' || msg.type === 'bench') run(msg.type);
  if (msg.type === 'cleanup') {
    cleanup().then(sendResponse);
    return true; // keep the channel open for the async response
  }
});

async function run(type) {
  const hasApi = typeof chrome.offscreen?.createDocument === 'function';
  report('api', hasApi ? 'ok' : 'fail', `typeof chrome.offscreen = ${typeof chrome.offscreen}`);
  if (!hasApi) return;

  try {
    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: 'offscreen.html',
        reasons: ['WORKERS'],
        justification: 'Spike: download and parse the IMDb ratings file in a worker',
      });
    }
    report('create', 'ok', `createDocument resolved, hasDocument = ${await chrome.offscreen.hasDocument()}`);
  } catch (err) {
    report('create', 'fail', String(err?.message ?? err));
    return;
  }

  // createDocument resolves once the page has loaded, so its listener exists.
  chrome.runtime
    .sendMessage({ target: 'offscreen', type: type === 'bench' ? 'bench' : 'start' })
    .catch((err) => report('start', 'fail', String(err?.message ?? err)));
}

async function cleanup() {
  try {
    if (await chrome.offscreen?.hasDocument()) await chrome.offscreen.closeDocument();
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err?.message ?? err) };
  }
}

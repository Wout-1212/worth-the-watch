// Hidden offscreen document. Its only job: start the Web Worker and forward
// the worker's results to the spike page (offscreen documents only get the
// chrome.runtime API, so messaging is all they can do).

function send(step, status, detail) {
  chrome.runtime.sendMessage({ target: 'spike', step, status, detail }).catch(() => {});
}

let worker = null;

chrome.runtime.onMessage.addListener((msg) => {
  if (!msg || msg.target !== 'offscreen' || !['start', 'bench'].includes(msg.type)) return;
  if (worker) worker.terminate();

  try {
    worker = new Worker('worker.js');
  } catch (err) {
    send('worker', 'fail', `new Worker() threw: ${err?.message ?? err}`);
    return;
  }
  send('worker', 'ok', 'Web Worker created inside the offscreen document');

  worker.onmessage = (e) => send(e.data.step, e.data.status, e.data.detail);
  worker.onerror = (e) => send('worker', 'fail', e.message || 'worker error');
  worker.postMessage(msg.type);
});

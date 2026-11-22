// The visible test page: starts the run, shows each step's result, and can
// copy everything as text so it can be pasted back into the conversation.

const STEPS = {
  api: 'chrome.offscreen API available',
  create: 'Offscreen document created',
  worker: 'Worker starts in offscreen doc',
  features: 'Streams + IndexedDB in worker',
  fetch: 'Fetch from datasets.imdbws.com',
  download: 'Stream, parse, write',
  readback: 'Read a row back',
  storage: 'Storage estimate',
  done: 'Finished',
  error: 'Error',
  start: 'Start message',
  cleanup: 'Clean up',
  'b-parse': 'Bench: download + parse',
  'b-buckets': 'Bench: ~1,000 titles/record',
  'b-filtered': 'Bench: only ≥25 votes, 1/title',
  'b-lookup': 'Bench: lookup speed',
  'b-perRow': 'Bench: all rows, 1/title, relaxed',
};

const results = document.getElementById('results');
const rows = new Map();
const brands = navigator.userAgentData?.brands?.map((b) => `${b.brand} ${b.version}`).join(', ');
const browserInfo = `${navigator.userAgent}${brands ? ` | brands: ${brands}` : ''}`;
document.getElementById('ua').textContent = browserInfo;

function show(step, status, detail) {
  let row = rows.get(step);
  if (!row) {
    row = results.insertRow();
    row.insertCell().textContent = STEPS[step] ?? step;
    row.insertCell();
    row.insertCell();
    rows.set(step, row);
  }
  row.cells[1].textContent = status;
  row.cells[1].className = status;
  row.cells[2].textContent = detail ?? '';
}

chrome.runtime.onMessage.addListener((msg) => {
  if (msg && msg.target === 'spike') show(msg.step, msg.status, msg.detail);
});

for (const [buttonId, type] of [
  ['run', 'run'],
  ['bench', 'bench'],
]) {
  document.getElementById(buttonId).addEventListener('click', () => {
    results.replaceChildren();
    rows.clear();
    document.getElementById('copy').textContent = 'Copy results';
    chrome.runtime.sendMessage({ target: 'background', type });
  });
}

document.getElementById('cleanup').addEventListener('click', async () => {
  const res = await chrome.runtime.sendMessage({ target: 'background', type: 'cleanup' });
  if (!res?.ok) return show('cleanup', 'fail', res?.error ?? 'no response');
  const req = indexedDB.deleteDatabase('wtw-spike');
  req.onsuccess = () => show('cleanup', 'ok', 'Offscreen document closed, test database deleted');
  req.onerror = () => show('cleanup', 'fail', String(req.error));
  req.onblocked = () => show('cleanup', 'progress', 'Delete blocked: close other spike tabs and retry');
});

document.getElementById('copy').addEventListener('click', async () => {
  const lines = [`Browser: ${browserInfo}`];
  for (const [step, row] of rows) {
    lines.push(`${STEPS[step] ?? step}: ${row.cells[1].textContent} — ${row.cells[2].textContent}`);
  }
  await navigator.clipboard.writeText(lines.join('\n'));
  document.getElementById('copy').textContent = 'Copied!';
});

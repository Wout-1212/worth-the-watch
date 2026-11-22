// Web Worker: the actual pipeline we plan for the real dataset build.
// Streams title.ratings.tsv.gz (~8 MB, ~1.6M rows) through gunzip and a text
// decoder, parses each line and writes it to IndexedDB in batches.

const DATA_URL = 'https://datasets.imdbws.com/title.ratings.tsv.gz';
const DB_NAME = 'wtw-spike';
const BATCH_SIZE = 10000;

const post = (step, status, detail) => self.postMessage({ step, status, detail });
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);

self.onmessage = (e) => {
  const task = e.data === 'bench' ? bench : run;
  task().catch((err) => post('error', 'fail', String(err?.stack ?? err)));
};

async function run() {
  post(
    'features',
    typeof DecompressionStream === 'function' && typeof indexedDB === 'object' ? 'ok' : 'fail',
    `DecompressionStream: ${typeof DecompressionStream}, TextDecoderStream: ${typeof TextDecoderStream}, indexedDB: ${typeof indexedDB}`,
  );

  const db = await openDb();
  await clearStore(db);

  const started = performance.now();
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length')) || 0;
  post('fetch', 'ok', `HTTP ${res.status}, ${total ? mb(total) + ' MB' : 'unknown size'}`);

  let received = 0;
  const countBytes = new TransformStream({
    transform(chunk, controller) {
      received += chunk.byteLength;
      controller.enqueue(chunk);
    },
  });

  const reader = res.body
    .pipeThrough(countBytes)
    .pipeThrough(new DecompressionStream('gzip'))
    .pipeThrough(new TextDecoderStream())
    .getReader();

  let rest = '';
  let isHeader = true;
  let rows = 0;
  let written = 0;
  let batch = [];
  let lastReport = 0;

  const handleLine = async (line) => {
    if (isHeader) {
      isHeader = false; // "tconst  averageRating  numVotes"
      return;
    }
    if (!line) return;
    const [tconst, rating, votes] = line.split('\t');
    batch.push({ tconst, rating: Number(rating), votes: Number(votes) });
    rows++;
    if (batch.length >= BATCH_SIZE) {
      await writeBatch(db, batch);
      written += batch.length;
      batch = [];
    }
  };

  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop(); // last piece may be an incomplete line
    for (const line of lines) await handleLine(line);

    const now = performance.now();
    if (now - lastReport > 1000) {
      lastReport = now;
      post(
        'download',
        'progress',
        `${mb(received)} / ${total ? mb(total) : '?'} MB, ${rows.toLocaleString()} rows parsed, ${written.toLocaleString()} written`,
      );
    }
  }
  await handleLine(rest);
  if (batch.length) {
    await writeBatch(db, batch);
    written += batch.length;
  }

  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  post(
    'download',
    'ok',
    `${mb(received)} MB downloaded, ${rows.toLocaleString()} rows parsed, ${written.toLocaleString()} written in ${seconds} s`,
  );

  const sample = await getOne(db, 'tt0903747');
  post(
    'readback',
    sample ? 'ok' : 'fail',
    sample ? `tt0903747 (Breaking Bad): ${sample.rating} from ${sample.votes.toLocaleString()} votes` : 'tt0903747 not found',
  );

  try {
    const est = await navigator.storage.estimate();
    post('storage', 'ok', `IndexedDB usage ${mb(est.usage)} MB, quota ${mb(est.quota)} MB`);
  } catch (err) {
    post('storage', 'fail', `navigator.storage.estimate(): ${err?.message ?? err}`);
  }

  db.close();
  post('done', 'ok', 'All steps finished');
}

// --- write benchmark: which IndexedDB layout is fast enough? ---
//
// Downloads and parses once into compact arrays, then times several ways of
// writing the same data, plus 1,000 single lookups for the per-row and the
// grouped layout. Each variant has its own store.

const MIN_VOTES = 25;
const BUCKET = 1000; // titles per grouped record: tt0903747 -> bucket 903

async function bench() {
  const db = await openDb();

  // 1. Download + parse into number arrays (tt0903747 -> 903747).
  let t = performance.now();
  const res = await fetch(DATA_URL);
  if (!res.ok) throw new Error(`Download failed: HTTP ${res.status}`);
  const reader = res.body
    .pipeThrough(new DecompressionStream('gzip'))
    .pipeThrough(new TextDecoderStream())
    .getReader();
  const ids = [];
  const ratings = [];
  const votes = [];
  let rest = '';
  let isHeader = true;
  const take = (line) => {
    if (isHeader) return void (isHeader = false);
    if (!line) return;
    const [tconst, rating, numVotes] = line.split('\t');
    ids.push(Number(tconst.slice(2)));
    ratings.push(Math.round(Number(rating) * 10)); // 9.5 -> 95
    votes.push(Number(numVotes));
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const lines = (rest + value).split('\n');
    rest = lines.pop();
    for (const line of lines) take(line);
  }
  take(rest);
  const count = ids.length;
  const filtered = votes.filter((v) => v >= MIN_VOTES).length;
  post('b-parse', 'ok', `${count.toLocaleString()} rows (${filtered.toLocaleString()} with ≥${MIN_VOTES} votes) in ${secs(t)} s`);

  const key = (id) => 'tt' + String(id).padStart(7, '0');

  // Fastest variant first, slowest last, so the important numbers arrive
  // even if the last one takes very long.

  // 2. Grouped: ~1,000 titles per record as typed arrays (all rows).
  t = performance.now();
  const groups = new Map();
  for (let i = 0; i < count; i++) {
    const b = Math.floor(ids[i] / BUCKET);
    let g = groups.get(b);
    if (!g) groups.set(b, (g = []));
    g.push(i);
  }
  const buckets = [...groups.entries()];
  await writeRows(
    db,
    'b-buckets',
    'buckets',
    buckets.length,
    (j) => {
      const [b, rows] = buckets[j];
      return [
        {
          ids: Uint32Array.from(rows, (i) => ids[i]),
          r: Uint8Array.from(rows, (i) => ratings[i]),
          v: Uint32Array.from(rows, (i) => votes[i]),
        },
        b,
      ];
    },
    'relaxed',
  );
  post('b-buckets', 'ok', `${count.toLocaleString()} titles in ${buckets.length.toLocaleString()} records in ${secs(t)} s`);

  // 3. One record per title, only titles with ≥25 votes, relaxed durability.
  t = performance.now();
  const keep = [];
  for (let i = 0; i < count; i++) if (votes[i] >= MIN_VOTES) keep.push(i);
  await writeRows(
    db,
    'b-filtered',
    'filtered',
    keep.length,
    (j) => [[ratings[keep[j]], votes[keep[j]]], key(ids[keep[j]])],
    'relaxed',
  );
  post('b-filtered', 'ok', `${keep.length.toLocaleString()} records in ${secs(t)} s`);

  // 4. Lookup speed: 1,000 random titles (≥25 votes), one transaction each (like tiles).
  const sample = Array.from({ length: 1000 }, () => ids[keep[Math.floor(Math.random() * keep.length)]]);
  t = performance.now();
  for (const id of sample) await getOne(db, key(id), 'filtered');
  const perRowMs = (performance.now() - t) / sample.length;
  t = performance.now();
  for (const id of sample) {
    const g = await getOne(db, Math.floor(id / BUCKET), 'buckets');
    g.ids.indexOf(id);
  }
  const bucketMs = (performance.now() - t) / sample.length;
  post('b-lookup', 'ok', `per-row ${perRowMs.toFixed(2)} ms, grouped ${bucketMs.toFixed(2)} ms per lookup`);

  // 5. Slowest: one record per title, all 1.7M rows, relaxed durability.
  //    Compare with the 131 s of the first test (objects, default durability).
  t = performance.now();
  await writeRows(db, 'b-perRow', 'perRow', count, (i) => [[ratings[i], votes[i]], key(ids[i])], 'relaxed');
  post('b-perRow', 'ok', `${count.toLocaleString()} records in ${secs(t)} s`);

  try {
    const est = await navigator.storage.estimate();
    post('storage', 'ok', `IndexedDB usage ${mb(est.usage)} MB (all test stores together)`);
  } catch {
    /* estimate is optional */
  }
  db.close();
  post('done', 'ok', 'Benchmark finished');
}

const secs = (since) => ((performance.now() - since) / 1000).toFixed(1);

/**
 * Write `n` items (row(i) -> [value, key]) in transactions of BATCH_SIZE,
 * reporting progress under `step` about once a second.
 */
async function writeRows(db, step, storeName, n, row, durability) {
  const started = performance.now();
  post(step, 'progress', 'clearing store…');
  await clearStore(db, storeName);
  let lastReport = 0;
  for (let start = 0; start < n; start += BATCH_SIZE) {
    const now = performance.now();
    if (now - lastReport > 1000) {
      lastReport = now;
      post(step, 'progress', `${start.toLocaleString()} / ${n.toLocaleString()} written, ${secs(started)} s`);
    }
    const tx = db.transaction(storeName, 'readwrite', { durability });
    const store = tx.objectStore(storeName);
    const end = Math.min(n, start + BATCH_SIZE);
    for (let i = start; i < end; i++) {
      const [value, k] = row(i);
      store.put(value, k);
    }
    await done(tx);
  }
}

// --- minimal IndexedDB helpers (the real project will use Dexie) ---

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('ratings')) db.createObjectStore('ratings', { keyPath: 'tconst' });
      for (const name of ['perRow', 'filtered', 'buckets']) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name); // out-of-line keys
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('transaction aborted'));
  });
}

function clearStore(db, storeName = 'ratings') {
  const tx = db.transaction(storeName, 'readwrite');
  tx.objectStore(storeName).clear();
  return done(tx);
}

function writeBatch(db, rows) {
  const tx = db.transaction('ratings', 'readwrite');
  const store = tx.objectStore('ratings');
  for (const row of rows) store.put(row);
  return done(tx);
}

function getOne(db, key, storeName = 'ratings') {
  return new Promise((resolve, reject) => {
    const req = db.transaction(storeName).objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

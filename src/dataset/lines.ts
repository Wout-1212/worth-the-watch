/**
 * Turn a (gzipped) download into batches of text lines, streaming: the
 * ~200 MB titles file is never fully in memory.
 *
 * Yields one array of lines per network chunk rather than one line at a
 * time: an `await` per line would cost millions of extra steps.
 */
export async function* lineBatches(text: ReadableStream<string>): AsyncGenerator<string[]> {
  const reader = text.getReader();
  let rest = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      const lines = (rest + value).split('\n');
      rest = lines.pop() ?? ''; // the last piece may be an incomplete line
      if (lines.length) yield lines;
    }
    if (rest) yield [rest];
  } finally {
    reader.releaseLock();
  }
}

/** gzip bytes -> text, using the browser's built-in streams (no library). */
export function gunzipToText(gzipped: ReadableStream<Uint8Array>): ReadableStream<string> {
  // TypeScript's DOM types describe these streams with slightly different
  // byte types (BufferSource vs Uint8Array); at runtime they fit together.
  const gunzip = new DecompressionStream('gzip') as unknown as TransformStream<
    Uint8Array,
    Uint8Array
  >;
  const decode = new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>;
  return gzipped.pipeThrough(gunzip).pipeThrough(decode);
}

/** Counts bytes flowing through, for download progress. */
export function countBytes(
  onBytes: (total: number) => void,
): TransformStream<Uint8Array, Uint8Array> {
  let total = 0;
  return new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      onBytes(total);
      controller.enqueue(chunk);
    },
  });
}

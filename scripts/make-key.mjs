// Generate the key pair that fixes the extension's id (production builds only):
//
//   node scripts/make-key.mjs
//
// Why: an extension loaded unpacked gets an id derived from its folder path.
// A friend who unzips a new version into another folder would get a new id,
// and with it EMPTY data (statuses, fixes and IMDb data are stored per id).
// A `key` in the manifest makes the id the same wherever the folder is.
//
// - keys/extension-public-key.txt: committed; wxt.config.ts puts it in the
//   production manifest. Not secret: it ends up in every manifest anyway.
// - keys/extension.pem: the private key. Git-ignored (*.pem). Only needed to
//   keep the same id when uploading to the Chrome Web Store later. Keep a
//   backup; a lost key means a new id for store users.
//
// Refuses to overwrite: a new key means a new id, i.e. data loss for friends.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash, generateKeyPairSync } from 'node:crypto';

const PUBLIC = 'keys/extension-public-key.txt';
const PRIVATE = 'keys/extension.pem';

if (existsSync(PUBLIC) || existsSync(PRIVATE)) {
  console.error(
    `${PUBLIC} or ${PRIVATE} already exists. Not overwriting: the extension id would change.`,
  );
  process.exit(1);
}

const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const der = publicKey.export({ type: 'spki', format: 'der' });

mkdirSync('keys', { recursive: true });
writeFileSync(PUBLIC, der.toString('base64') + '\n');
writeFileSync(PRIVATE, privateKey.export({ type: 'pkcs8', format: 'pem' }));

// The id Chrome derives from the key: SHA-256 of the DER, first 32 hex
// digits, mapped 0-f -> a-p.
const id = [...createHash('sha256').update(der).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
  .join('');
console.log(`Wrote ${PUBLIC} and ${PRIVATE}. Extension id (production builds): ${id}`);

import { defineBackground } from 'wxt/utils/define-background';

// MV3 service worker. It is started on demand and stopped when idle, so it
// must not keep state in variables; persistent state goes in storage/IndexedDB.
// Later: message router (matching, ratings, watched) and dataset refresh alarms.
export default defineBackground(() => {
  console.info('[Worth The Watch] background started');
});

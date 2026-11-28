<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { i18n } from '#i18n';
import { tconstToId } from '@/dataset/imdb-files';
import { findTitle } from '@/db/imdb';
import { getMatchFixes, type MatchFixRecord } from '@/db/user';
import { sendMessage } from '@/shared/messaging';
import { matchesRevision } from '@/shared/user-state';

/**
 * "Your match fixes": every title the user pointed to an IMDb title (or marked
 * "not on IMDb"), with Undo. Needed because a title marked "not on IMDb" has
 * no badge any more, so no hover card to undo it from.
 *
 * Reads the user database directly (extension pages share its origin); undo
 * goes through the background so its in-memory copy and the open tabs update.
 */

interface Row {
  fix: MatchFixRecord;
  /** "Wrath of Man (2021)", or the id when it isn't in the IMDb data. */
  target: string;
}

const SERVICE_NAMES: Record<MatchFixRecord['service'], string> = {
  prime: 'Prime Video',
  netflix: 'Netflix',
  disney: 'Disney+',
};

const rows = ref<Row[]>([]);
const loaded = ref(false);
let unwatch: (() => void) | undefined;

async function load(): Promise<void> {
  const fixes = await getMatchFixes();
  rows.value = await Promise.all(
    fixes.map(async (fix): Promise<Row> => {
      if (fix.tconst === null) return { fix, target: i18n.t('fixesNotOnImdb') };
      const entry = await findTitle(tconstToId(fix.tconst));
      return {
        fix,
        target: entry
          ? `${entry.primaryTitle}${entry.startYear ? ` (${entry.startYear})` : ''}`
          : i18n.t('fixesUnknownTitle', [fix.tconst]),
      };
    }),
  );
  loaded.value = true;
}

function undo(fix: MatchFixRecord): void {
  void sendMessage('match:clear', fix.key);
}

onMounted(() => {
  void load();
  // Fixed or undone anywhere (a tab, or the Undo here): reload the list.
  unwatch = matchesRevision.watch(() => void load());
});
onUnmounted(() => unwatch?.());
</script>

<template>
  <section class="card">
    <h2>{{ i18n.t('fixesHeading') }}</h2>
    <p v-if="loaded && !rows.length" class="muted">{{ i18n.t('fixesEmpty') }}</p>
    <template v-else-if="rows.length">
      <ul class="fixes">
        <li v-for="{ fix, target } in rows" :key="fix.key">
          <span>
            <strong>{{ fix.rawTitle }}</strong>
            <span class="muted"> ({{ SERVICE_NAMES[fix.service] }})</span>
            → {{ target }}
          </span>
          <button type="button" class="secondary" @click="undo(fix)">
            {{ i18n.t('fixesUndo') }}
          </button>
        </li>
      </ul>
      <p class="muted hint">{{ i18n.t('fixesHint') }}</p>
    </template>
  </section>
</template>

<style scoped>
.card {
  background: var(--wtw-surface);
  border: 1px solid var(--wtw-border);
  border-radius: var(--wtw-radius);
  padding: 1rem 1.25rem;
  margin-top: 1rem;
}

h2 {
  margin-top: 0;
  font-size: 1.05rem;
}

.secondary {
  flex: none;
  background: transparent;
  color: var(--wtw-text);
  border: 1px solid var(--wtw-border);
}

.fixes {
  list-style: none;
  margin: 0;
  padding: 0;
}

.fixes li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  padding: 0.4rem 0;
  border-bottom: 1px solid var(--wtw-border);
}

.fixes li:last-child {
  border-bottom: 0;
}

.muted {
  color: var(--wtw-muted);
}

.hint {
  margin-bottom: 0;
  font-size: 0.85rem;
}
</style>

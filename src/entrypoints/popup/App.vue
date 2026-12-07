<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { browser } from 'wxt/browser';
import { i18n } from '#i18n';
import { useDataset } from '@/composables/useDataset';
import { UI_LOCALE } from '@/shared/locale';
import { useSettings } from '@/composables/useSettings';
import { tconstToId } from '@/dataset/imdb-files';
import { findTitle } from '@/db/imdb';
import { countByStatus, getStatuses, getWatchlist } from '@/db/user';
import { buildLabel } from '@/shared/build-info';
import { relativeTime } from '@/shared/relative-time';
import { activeProfile } from '@/shared/user-state';
import { offWatchlist } from '@/shared/watchlist-rule';

const { settings } = useSettings();
const build = buildLabel();
const { info, building, percent } = useDataset();

// Extension pages share the extension's origin, so the popup reads the user
// database directly (content scripts have to ask the background).
const counts = ref<Awaited<ReturnType<typeof countByStatus>> | null>(null);
const toWatch = ref(0);
onMounted(async () => {
  const profile = await activeProfile.getValue();
  counts.value = await countByStatus(profile);
  const items = await getWatchlist(profile);
  const statuses = await getStatuses(
    profile,
    items.map((item) => item.tconst),
  );
  const done = await Promise.all(
    items.map(async ({ tconst, kind }) => {
      const status = statuses[tconst];
      // Only a watched title needs the IMDb data: has the series ended?
      const entry = status === 'watched' ? await findTitle(tconstToId(tconst)) : null;
      return offWatchlist(status, kind, entry?.endYear ?? 0);
    }),
  );
  toWatch.value = done.filter((d) => !d).length;
});

function openWatchlist(): void {
  void browser.tabs.create({ url: browser.runtime.getURL('/watchlist.html') });
}

const modeLabel = computed(() =>
  settings.value.mode === 'ratings' ? i18n.t('modeRatings') : i18n.t('modeRatingsAndTracking'),
);

const datasetLine = computed(() => {
  if (building.value) return i18n.t('popupDatasetBuilding', [String(percent.value)]);
  if (info.value) {
    return i18n.t('popupDatasetReady', [
      info.value.titleCount.toLocaleString(UI_LOCALE),
      relativeTime(info.value.builtAt),
    ]);
  }
  return i18n.t('popupDatasetMissing');
});

function openDashboard(): void {
  void browser.runtime.openOptionsPage();
}

/** No IMDb data yet: the welcome page walks through the first download. */
function openSetup(): void {
  void browser.tabs.create({ url: browser.runtime.getURL('/welcome.html') });
}
</script>

<template>
  <main class="popup">
    <h1>{{ i18n.t('extName') }}</h1>
    <p class="muted">{{ i18n.t('popupTagline') }}</p>
    <p>{{ i18n.t('popupCurrentMode', [modeLabel]) }}</p>
    <p :class="{ warning: !info && !building }">{{ datasetLine }}</p>
    <p v-if="counts && settings.mode === 'ratingsAndTracking'">
      {{ i18n.t('popupWatchedCount', [String(counts.watched), String(counts.watching)]) }}
    </p>
    <p class="actions">
      <button v-if="!info && !building" type="button" @click="openSetup">
        {{ i18n.t('popupSetUp') }}
      </button>
      <button v-if="settings.mode === 'ratingsAndTracking'" type="button" @click="openWatchlist">
        {{ i18n.t('popupWatchlist', [String(toWatch)]) }}
      </button>
      <button type="button" class="secondary" @click="openDashboard">
        {{ i18n.t('popupOpenDashboard') }}
      </button>
    </p>
    <p class="build">{{ build }}</p>
  </main>
</template>

<style scoped>
.popup {
  width: 280px;
  padding: 1rem;
}

.build {
  margin: 0.75rem 0 0;
  font-size: 0.75rem;
  color: var(--wtw-muted);
}

h1 {
  margin: 0 0 0.25rem;
  font-size: 1.15rem;
}

.muted {
  margin-top: 0;
  color: var(--wtw-muted);
}

.warning {
  color: #dc2626;
}

.actions {
  display: flex;
  gap: 0.5rem;
}

.secondary {
  background: transparent;
  color: var(--wtw-text);
  border: 1px solid var(--wtw-border);
}
</style>

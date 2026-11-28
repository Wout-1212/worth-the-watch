<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { i18n } from '#i18n';
import { refreshPlan } from '@/background/refresh-plan';
import { useDataset } from '@/composables/useDataset';
import { useSettings } from '@/composables/useSettings';
import { datasetRefresh, type RefreshHistory } from '@/shared/dataset-status';
import { UI_LOCALE } from '@/shared/locale';
import { relativeTime } from '@/shared/relative-time';
import type { RefreshInterval } from '@/shared/settings';

const { info, status, building, percent, outdated, start, cancel, remove } = useDataset();
const { settings, update } = useSettings();

// The automatic update: same "what's next" as the background scheduler.
const history = ref<RefreshHistory>({ failures: 0, lastAttemptAt: 0 });
const now = ref(Date.now());
let unwatchHistory: (() => void) | undefined;
let clock: ReturnType<typeof setInterval> | undefined;
onMounted(async () => {
  history.value = await datasetRefresh.getValue();
  unwatchHistory = datasetRefresh.watch((value) => (history.value = value));
  clock = setInterval(() => (now.value = Date.now()), 60_000);
});
onUnmounted(() => {
  unwatchHistory?.();
  clearInterval(clock);
});

const plan = computed(() =>
  refreshPlan({
    info: info.value,
    status: status.value,
    settings: settings.value,
    history: history.value,
    now: now.value,
  }),
);

/** "Next automatic update in about 4 days", or why there is none. */
const nextLine = computed(() => {
  if (!info.value) return '';
  if (settings.value.refresh === 'manual') return i18n.t('datasetAutoOff');
  const { dueAt, reason } = plan.value;
  if (dueAt === null) return '';
  if (reason === 'retry') return i18n.t('datasetRetry', [relativeTime(dueAt, now.value)]);
  if (dueAt <= now.value) return i18n.t('datasetDueNow');
  return i18n.t('datasetNext', [relativeTime(dueAt, now.value)]);
});

function onRefreshChange(event: Event): void {
  void update({ refresh: (event.target as HTMLSelectElement).value as RefreshInterval });
}

/** Rough download per update, for the choice. */
const downloadMb = computed(() => (settings.value.mode === 'ratingsAndTracking' ? 300 : 240));

const mb = (bytes: number) => (bytes / 1024 / 1024).toFixed(0);

const phaseLabel = computed(() => {
  if (status.value.state !== 'building') return '';
  const { phase, done, total } = status.value.progress;
  switch (phase) {
    case 'ratings':
    case 'titles':
    case 'episodes': {
      const label =
        phase === 'ratings'
          ? i18n.t('datasetPhaseRatings')
          : phase === 'titles'
            ? i18n.t('datasetPhaseTitles')
            : i18n.t('datasetPhaseEpisodes');
      return total ? `${label} ${mb(done)} / ${mb(total)} MB` : label;
    }
    case 'indexing':
      return i18n.t('datasetPhaseIndexing');
    case 'writing':
      return i18n.t('datasetPhaseWriting');
  }
  return '';
});

const summary = computed(() => {
  if (!info.value) return '';
  return i18n.t('datasetSummary', [
    info.value.titleCount.toLocaleString(UI_LOCALE),
    relativeTime(info.value.builtAt, now.value),
    (info.value.buildMs / 1000).toFixed(0),
  ]);
});

function confirmRemove(): void {
  if (confirm(i18n.t('datasetDeleteConfirm'))) void remove();
}
</script>

<template>
  <section class="card">
    <h2>{{ i18n.t('datasetHeading') }}</h2>

    <template v-if="building">
      <p v-if="status.state === 'building' && status.automatic" class="muted">
        {{ i18n.t('datasetUpdatingAuto') }}
      </p>
      <p>{{ phaseLabel }}</p>
      <progress max="100" :value="percent">{{ percent }}%</progress>
      <p class="actions">
        <span class="muted">{{ percent }}%</span>
        <button type="button" class="secondary" @click="cancel">
          {{ i18n.t('datasetCancel') }}
        </button>
      </p>
    </template>

    <template v-else>
      <p v-if="info" :title="new Date(info.builtAt).toLocaleString(UI_LOCALE)">{{ summary }}</p>
      <p v-else>{{ i18n.t('datasetNone') }}</p>
      <p v-if="nextLine" :class="plan.reason === 'retry' ? 'warning' : 'muted'">
        {{ nextLine }}
      </p>

      <p v-if="outdated" class="warning">{{ i18n.t('datasetOutdated') }}</p>
      <p v-if="status.state === 'failed'" class="warning">
        {{ i18n.t('datasetFailed', [status.message]) }}
      </p>
      <p v-if="status.state === 'cancelled'" class="muted">{{ i18n.t('datasetCancelled') }}</p>

      <p class="actions">
        <button type="button" @click="start">
          {{ info ? i18n.t('datasetUpdate') : i18n.t('datasetBuild') }}
        </button>
        <button v-if="info" type="button" class="secondary" @click="confirmRemove">
          {{ i18n.t('datasetDelete') }}
        </button>
      </p>
    </template>

    <label v-if="info" class="refresh">
      <span>{{ i18n.t('datasetRefreshLabel') }}</span>
      <select :value="settings.refresh" @change="onRefreshChange">
        <option value="weekly">{{ i18n.t('datasetRefreshWeekly', [String(downloadMb)]) }}</option>
        <option value="monthly">{{ i18n.t('datasetRefreshMonthly', [String(downloadMb)]) }}</option>
        <option value="manual">{{ i18n.t('datasetRefreshManual') }}</option>
      </select>
    </label>
  </section>
</template>

<style scoped>
.card {
  background: var(--wtw-surface);
  border: 1px solid var(--wtw-border);
  border-radius: var(--wtw-radius);
  padding: 1rem 1.25rem;
  margin-bottom: 1rem;
}

h2 {
  margin-top: 0;
  font-size: 1.05rem;
}

progress {
  width: 100%;
  height: 0.75rem;
  accent-color: var(--wtw-accent);
}

.actions {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.refresh {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-top: 0.75rem;
}

.refresh select {
  max-width: 360px;
  font: inherit;
  padding: 0.35rem 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--wtw-border);
  background: var(--wtw-bg);
  color: var(--wtw-text);
}

.secondary {
  background: transparent;
  color: var(--wtw-text);
  border: 1px solid var(--wtw-border);
}

.muted {
  color: var(--wtw-muted);
}

.warning {
  color: #dc2626;
}
</style>

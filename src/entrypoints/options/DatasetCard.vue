<script setup lang="ts">
import { computed } from 'vue';
import { i18n } from '#i18n';
import { useDataset } from '@/composables/useDataset';
import { UI_LOCALE } from '@/shared/locale';

const { info, status, building, percent, outdated, start, cancel, remove } = useDataset();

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
    new Date(info.value.builtAt).toLocaleString(UI_LOCALE),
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
      <p v-if="info">{{ summary }}</p>
      <p v-else>{{ i18n.t('datasetNone') }}</p>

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

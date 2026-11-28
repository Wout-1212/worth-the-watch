<script setup lang="ts">
import { i18n } from '#i18n';
import { useSettings } from '@/composables/useSettings';
import { buildLabel } from '@/shared/build-info';
import type { Mode } from '@/shared/settings';
import DatasetCard from './DatasetCard.vue';
import MatchFixesCard from './MatchFixesCard.vue';

const { settings, update } = useSettings();
const build = buildLabel();

function onModeChange(event: Event): void {
  void update({ mode: (event.target as HTMLSelectElement).value as Mode });
}

function onMinVotesChange(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  if (Number.isFinite(value) && value >= 0) void update({ minVotes: Math.round(value) });
}

function onDimWatchedChange(event: Event): void {
  void update({ dimWatched: (event.target as HTMLInputElement).checked });
}
</script>

<template>
  <main class="dashboard">
    <h1>{{ i18n.t('extName') }} · {{ i18n.t('dashboardTitle') }}</h1>

    <DatasetCard />

    <section class="card">
      <h2>{{ i18n.t('settingsHeading') }}</h2>

      <label class="field">
        <span>{{ i18n.t('settingsMode') }}</span>
        <select :value="settings.mode" @change="onModeChange">
          <option value="ratings">{{ i18n.t('modeRatings') }}</option>
          <option value="ratingsAndTracking">{{ i18n.t('modeRatingsAndTracking') }}</option>
        </select>
      </label>

      <label class="field">
        <span>{{ i18n.t('settingsMinVotes') }}</span>
        <input
          type="number"
          min="0"
          step="10"
          :value="settings.minVotes"
          @change="onMinVotesChange"
        />
        <small>{{ i18n.t('settingsMinVotesHint') }}</small>
      </label>

      <label v-if="settings.mode === 'ratingsAndTracking'" class="field field--inline">
        <input type="checkbox" :checked="settings.dimWatched" @change="onDimWatchedChange" />
        <span>{{ i18n.t('settingsDimWatched') }}</span>
      </label>
    </section>

    <MatchFixesCard />

    <footer class="credits">
      <p>{{ i18n.t('creditImdb') }}</p>
      <p>{{ build }}</p>
    </footer>
  </main>
</template>

<style scoped>
.dashboard {
  max-width: 720px;
  margin: 0 auto;
  padding: 2rem 1rem;
}

.card {
  background: var(--wtw-surface);
  border: 1px solid var(--wtw-border);
  border-radius: var(--wtw-radius);
  padding: 1rem 1.25rem;
}

h2 {
  margin-top: 0;
  font-size: 1.05rem;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin-bottom: 1rem;
}

.field--inline {
  flex-direction: row;
  align-items: center;
  gap: 0.5rem;
}

.credits {
  margin-top: 1.5rem;
  font-size: 0.85rem;
  color: var(--wtw-muted);
}

.field small {
  color: var(--wtw-muted);
}

select,
input[type='number'] {
  max-width: 240px;
  font: inherit;
  padding: 0.35rem 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--wtw-border);
  background: var(--wtw-bg);
  color: var(--wtw-text);
}
</style>

<script setup lang="ts">
import { computed } from 'vue';
import { browser } from 'wxt/browser';
import { i18n } from '#i18n';
import { useDataset } from '@/composables/useDataset';
import { useSettings } from '@/composables/useSettings';
import { buildLabel } from '@/shared/build-info';

const { settings } = useSettings();
const build = buildLabel();
const { info, building, percent } = useDataset();

const modeLabel = computed(() =>
  settings.value.mode === 'ratings' ? i18n.t('modeRatings') : i18n.t('modeRatingsAndTracking'),
);

const datasetLine = computed(() => {
  if (building.value) return i18n.t('popupDatasetBuilding', [String(percent.value)]);
  if (info.value) return i18n.t('popupDatasetReady', [info.value.titleCount.toLocaleString()]);
  return i18n.t('popupDatasetMissing');
});

function openDashboard(): void {
  void browser.runtime.openOptionsPage();
}
</script>

<template>
  <main class="popup">
    <h1>{{ i18n.t('extName') }}</h1>
    <p class="muted">{{ i18n.t('popupTagline') }}</p>
    <p>{{ i18n.t('popupCurrentMode', [modeLabel]) }}</p>
    <p :class="{ warning: !info && !building }">{{ datasetLine }}</p>
    <button type="button" @click="openDashboard">{{ i18n.t('popupOpenDashboard') }}</button>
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
</style>

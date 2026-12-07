<script setup lang="ts">
import { computed } from 'vue';
import { browser } from 'wxt/browser';
import { i18n } from '#i18n';
import { useDataset } from '@/composables/useDataset';
import { useSettings } from '@/composables/useSettings';
import { phaseText } from '@/shared/dataset-status';
import type { Mode } from '@/shared/settings';

/**
 * The first-run page, opened on install (src/background/install.ts):
 * what it does and what's stored where, the mode choice, and the first IMDb
 * data download. One page instead of a wizard: everything is visible at
 * once, and nothing downloads until the user clicks.
 */

const { info, status, building, percent, start, cancel } = useDataset();
const { settings, update } = useSettings();

const tracking = computed(() => settings.value.mode === 'ratingsAndTracking');
const downloadMb = computed(() => (tracking.value ? 300 : 240));
const phase = computed(() =>
  status.value.state === 'building' ? phaseText(status.value.progress, (key) => i18n.t(key)) : '',
);

function choose(mode: Mode): void {
  void update({ mode });
}

function open(url: string): void {
  void browser.tabs.create({ url });
}
</script>

<template>
  <main class="welcome">
    <header>
      <img src="/icon/128.png" alt="" width="64" height="64" />
      <div>
        <h1>{{ i18n.t('welcomeTitle') }}</h1>
        <p class="muted">{{ i18n.t('welcomeTagline') }}</p>
      </div>
    </header>

    <section class="card">
      <h2>{{ i18n.t('welcomeWhatHeading') }}</h2>
      <ul class="what">
        <li>{{ i18n.t('welcomeWhatRatings') }}</li>
        <li>{{ i18n.t('welcomeWhatHover') }}</li>
        <li>{{ i18n.t('welcomeWhatHistory') }}</li>
      </ul>
      <div class="stored">
        <h3>{{ i18n.t('welcomeStoredHeading') }}</h3>
        <ul>
          <li>{{ i18n.t('welcomeStoredImdb') }}</li>
          <li>{{ i18n.t('welcomeStoredYours') }}</li>
          <li>{{ i18n.t('welcomeStoredNothingSent') }}</li>
        </ul>
      </div>
    </section>

    <section class="card">
      <h2>1. {{ i18n.t('welcomeChooseHeading') }}</h2>
      <div class="modes" role="radiogroup" :aria-label="i18n.t('welcomeChooseHeading')">
        <button
          type="button"
          role="radio"
          class="mode"
          :aria-checked="tracking"
          @click="choose('ratingsAndTracking')"
        >
          <strong>{{ i18n.t('modeRatingsAndTracking') }}</strong>
          <span>{{ i18n.t('welcomeModeTracking') }}</span>
        </button>
        <button
          type="button"
          role="radio"
          class="mode"
          :aria-checked="!tracking"
          @click="choose('ratings')"
        >
          <strong>{{ i18n.t('modeRatings') }}</strong>
          <span>{{ i18n.t('welcomeModeRatings') }}</span>
        </button>
      </div>
      <p class="muted">{{ i18n.t('welcomeChooseLater') }}</p>
    </section>

    <section class="card">
      <h2>2. {{ i18n.t('welcomeDownloadHeading') }}</h2>
      <template v-if="building">
        <p>{{ phase }}</p>
        <progress max="100" :value="percent">{{ percent }}%</progress>
        <p class="row">
          <span class="muted">{{ i18n.t('welcomeDownloadWait', [String(percent)]) }}</span>
          <button type="button" class="secondary" @click="cancel">
            {{ i18n.t('datasetCancel') }}
          </button>
        </p>
      </template>
      <template v-else-if="info">
        <p class="ok">✓ {{ i18n.t('welcomeDownloadDone') }}</p>
      </template>
      <template v-else>
        <p>{{ i18n.t('welcomeDownloadText', [String(downloadMb)]) }}</p>
        <p v-if="status.state === 'failed'" class="warning">
          {{ i18n.t('datasetFailed', [status.message]) }}
        </p>
        <button type="button" @click="start">
          {{ i18n.t('welcomeDownloadButton', [String(downloadMb)]) }}
        </button>
      </template>
    </section>

    <section v-if="info && !building" class="card done">
      <h2>3. {{ i18n.t('welcomeDoneHeading') }}</h2>
      <p>
        <button type="button" @click="open('https://www.netflix.com/')">
          {{ i18n.t('welcomeOpenNetflix') }}
        </button>
        <button type="button" @click="open('https://www.primevideo.com/')">
          {{ i18n.t('welcomeOpenPrime') }}
        </button>
        <button type="button" @click="open('https://www.disneyplus.com/')">
          {{ i18n.t('welcomeOpenDisney') }}
        </button>
      </p>
      <ul>
        <li>{{ i18n.t('welcomeTipHover') }}</li>
        <li v-if="tracking">{{ i18n.t('welcomeTipHistory') }}</li>
        <li>{{ i18n.t('welcomeTipPin') }}</li>
        <li>{{ i18n.t('welcomeTipDashboard') }}</li>
      </ul>
    </section>

    <footer class="muted">
      <p>{{ i18n.t('creditImdb') }}</p>
    </footer>
  </main>
</template>

<style scoped>
.welcome {
  max-width: 680px;
  margin: 0 auto;
  padding: 2rem 1rem;
}

header {
  display: flex;
  gap: 1rem;
  align-items: center;
  margin-bottom: 1.5rem;
}

h1 {
  margin: 0;
  font-size: 1.5rem;
}

h2 {
  margin-top: 0;
  font-size: 1.1rem;
}

h3 {
  margin: 0 0 0.25rem;
  font-size: 0.95rem;
}

.card {
  background: var(--wtw-surface);
  border: 1px solid var(--wtw-border);
  border-radius: var(--wtw-radius);
  padding: 1rem 1.25rem;
  margin-bottom: 1rem;
}

.muted {
  color: var(--wtw-muted);
}

.what,
.done ul {
  margin: 0 0 0.75rem;
  padding-left: 1.2rem;
}

.stored {
  border-left: 3px solid var(--wtw-accent);
  padding-left: 0.75rem;
}

.stored ul {
  margin: 0;
  padding-left: 1.2rem;
}

.modes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}

.mode {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  text-align: left;
  font-weight: 400;
  background: var(--wtw-bg);
  color: var(--wtw-text);
  border: 2px solid var(--wtw-border);
}

.mode[aria-checked='true'] {
  border-color: var(--wtw-accent);
}

.mode span {
  color: var(--wtw-muted);
  font-size: 0.9rem;
}

progress {
  width: 100%;
  height: 0.75rem;
  accent-color: var(--wtw-accent);
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.secondary {
  background: transparent;
  color: var(--wtw-text);
  border: 1px solid var(--wtw-border);
}

.ok {
  color: #16a34a;
  font-weight: 600;
}

.warning {
  color: #dc2626;
}

footer {
  font-size: 0.85rem;
}
</style>

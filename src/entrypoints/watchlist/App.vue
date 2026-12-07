<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { i18n } from '#i18n';
import { tconstToId } from '@/dataset/imdb-files';
import { kindOf } from '@/dataset/model';
import { findTitle } from '@/db/imdb';
import {
  addToWatchlist,
  getWatchedRecords,
  getWatchlist,
  removeFromWatchlist,
  setSeenThrough,
  setStatus,
  type WatchlistRecord,
} from '@/db/user';
import { useSettings } from '@/composables/useSettings';
import { airSchedule } from '@/shared/air-schedule';
import { UI_LOCALE } from '@/shared/locale';
import type { StreamingService, WatchStatus } from '@/shared/lookup-types';
import { sendMessage } from '@/shared/messaging';
import { airedSeason, isoDay, seriesProgress, type SeriesProgress } from '@/shared/series-progress';
import { activeProfile, watchedRevision } from '@/shared/user-state';
import { offWatchlist } from '@/shared/watchlist-rule';
import { readImdbExport } from '@/watchlist/imdb-export';

/**
 * The watchlist. Extension pages share the extension's origin, so this reads
 * and writes the user database directly, then bumps the revision so open
 * streaming tabs update their badges. Rating and votes come from the IMDb
 * data at the moment of looking.
 */

interface Row {
  item: WatchlistRecord;
  /** 0 = not in the IMDb data. */
  rating: number;
  votes: number;
  status: WatchStatus | undefined;
  /** Not wanted, or watched with nothing more to come. */
  done: boolean;
  /** Series: caught up, a new season, or one with a date. */
  progress: SeriesProgress;
  /** The latest season that is out (0 = unknown); what "I'm caught up" records. */
  aired: number;
  /** A running series you can mark as caught up. */
  canCatchUp: boolean;
}

const SERVICE_NAMES: Record<StreamingService, string> = {
  netflix: 'Netflix',
  prime: 'Prime Video',
  disney: 'Disney+',
};
const STATUS_LABEL: Record<WatchStatus, () => string> = {
  watching: () => i18n.t('statusWatching'),
  watched: () => i18n.t('statusWatched'),
  not_interested: () => i18n.t('statusNotInterested'),
};

const rows = ref<Row[]>([]);
const loaded = ref(false);
const sort = ref<'rating' | 'added' | 'title'>('rating');
const type = ref<'' | 'movie' | 'series'>('');
const service = ref<'' | StreamingService>('');
const showDone = ref(false);
const message = ref('');
const imported = ref<string[]>([]);
const file = ref<HTMLInputElement>();

/** Still on the list: what the popup counts too. */
const open = computed(() => rows.value.filter((row) => !row.done));

const shown = computed(() =>
  rows.value
    .filter((row) => showDone.value || !row.done)
    .filter((row) => !type.value || row.item.kind === type.value)
    .filter((row) => !service.value || row.item.service === service.value)
    .sort((a, b) => {
      if (sort.value === 'title') return a.item.title.localeCompare(b.item.title);
      if (sort.value === 'added') return b.item.addedAt - a.item.addedAt;
      return b.rating - a.rating || b.votes - a.votes;
    }),
);

async function load(): Promise<void> {
  const profile = await activeProfile.getValue();
  const items = await getWatchlist(profile);
  const records = await getWatchedRecords(
    profile,
    items.map((i) => i.tconst),
  );
  const watched = new Map(records.map((r) => [r.tconst, r]));
  const schedule = (await airSchedule.getValue())?.shows ?? {};
  const today = isoDay();
  rows.value = await Promise.all(
    items.map(async (item): Promise<Row> => {
      const entry = await findTitle(tconstToId(item.tconst));
      const record = watched.get(item.tconst);
      const status = record?.status;
      const kind = entry ? kindOf(entry.typeCode) : item.kind;
      const done = offWatchlist(status, kind, entry?.endYear ?? 0);
      const facts = {
        seasons: entry?.seasons ?? [],
        endYear: entry?.endYear ?? 0,
        schedule: schedule[item.tconst] ?? [],
        today,
      };
      const series = kind === 'series';
      const progress: SeriesProgress = series
        ? seriesProgress(facts, {
            ...(status && { status }),
            ...(record?.seenThrough && { seenThrough: record.seenThrough }),
          })
        : { label: null, next: null };
      const aired = series ? airedSeason(facts) : 0;
      return {
        item,
        rating: entry ? entry.rating10 / 10 : 0,
        votes: entry?.votes ?? 0,
        status,
        done,
        progress,
        aired,
        canCatchUp: !done && aired > 0 && !facts.endYear && progress.label !== 'caughtUp',
      };
    }),
  );
  loaded.value = true;
}

async function changed(): Promise<void> {
  await watchedRevision.setValue((await watchedRevision.getValue()) + 1);
  await load();
}

async function remove(tconsts: string[]): Promise<void> {
  await removeFromWatchlist(await activeProfile.getValue(), tconsts);
  await changed();
}

async function catchUp(row: Row): Promise<void> {
  const profile = await activeProfile.getValue();
  const { tconst } = row.item;
  if (!row.status) await setStatus(profile, tconst, 'watching', { source: 'manual' });
  await setSeenThrough(profile, tconst, row.aired, { exact: true });
  await changed();
}

async function notCaughtUp(row: Row): Promise<void> {
  const profile = await activeProfile.getValue();
  // Marked Watched also says "everything": back to Watching, a season short.
  if (row.status === 'watched') {
    await setStatus(profile, row.item.tconst, 'watching', { source: 'manual' });
  }
  await setSeenThrough(profile, row.item.tconst, null, { exact: true });
  await changed();
}

/** Shows with something new, soonest date first. */
const news = computed(() =>
  rows.value
    .filter((row) => !row.done && (row.progress.label === 'newSeason' || row.progress.next))
    .sort((a, b) => (a.progress.next?.date ?? '').localeCompare(b.progress.next?.date ?? '')),
);

const day = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString(UI_LOCALE, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const nextLine = ({ next }: SeriesProgress) =>
  next ? i18n.t('watchlistNextSeason', [String(next.season), day(next.date)]) : '';
const statusLine = (row: Row) => {
  if (row.progress.label === 'newSeason') return i18n.t('watchlistNewSeason');
  if (row.progress.label === 'caughtUp') return i18n.t('watchlistCaughtUp');
  return row.status ? STATUS_LABEL[row.status]() : '';
};

const { settings } = useSettings();
const loadingDates = ref(false);
const datesFailed = ref(false);

async function onDatesChange(event: Event): Promise<void> {
  const box = event.target as HTMLInputElement;
  loadingDates.value = true;
  datesFailed.value = false;
  const ok = await sendMessage('airdates:set', box.checked);
  loadingDates.value = false;
  if (!ok) {
    datesFailed.value = true;
    box.checked = false;
  }
  await load();
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const chosen = input.files?.[0];
  input.value = ''; // choosing the same file again must work
  if (!chosen) return;
  imported.value = [];
  const items = readImdbExport(await chosen.text(), Date.now());
  if (!items) {
    message.value = i18n.t('watchlistImportBad');
    return;
  }
  imported.value = await addToWatchlist(await activeProfile.getValue(), items);
  const unique = new Set(items.map((i) => i.tconst)).size;
  message.value = i18n.t('watchlistImportDone', [
    String(imported.value.length),
    String(unique - imported.value.length),
  ]);
  await changed();
}

async function undoImport(): Promise<void> {
  await remove(imported.value);
  imported.value = [];
  message.value = i18n.t('watchlistImportUndone');
}

const number = (value: number, digits = 0) =>
  value.toLocaleString(UI_LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

let unwatch: (() => void) | undefined;
onMounted(() => {
  void load();
  unwatch = watchedRevision.watch(() => void load());
});
onUnmounted(() => unwatch?.());
</script>

<template>
  <main class="watchlist">
    <h1>{{ i18n.t('extName') }} · {{ i18n.t('watchlistTitle') }}</h1>

    <section v-if="loaded && !rows.length" class="card">
      <p class="muted">{{ i18n.t('watchlistEmpty') }}</p>
    </section>

    <template v-else-if="rows.length">
      <div class="filters">
        <label>
          {{ i18n.t('watchlistSort') }}
          <select v-model="sort">
            <option value="rating">{{ i18n.t('watchlistSortRating') }}</option>
            <option value="added">{{ i18n.t('watchlistSortAdded') }}</option>
            <option value="title">{{ i18n.t('watchlistSortTitle') }}</option>
          </select>
        </label>
        <label>
          {{ i18n.t('watchlistType') }}
          <select v-model="type">
            <option value="">{{ i18n.t('watchlistTypeAll') }}</option>
            <option value="movie">{{ i18n.t('watchlistTypeMovie') }}</option>
            <option value="series">{{ i18n.t('watchlistTypeSeries') }}</option>
          </select>
        </label>
        <label>
          {{ i18n.t('watchlistService') }}
          <select v-model="service">
            <option value="">{{ i18n.t('watchlistServiceAll') }}</option>
            <option v-for="(name, id) in SERVICE_NAMES" :key="id" :value="id">{{ name }}</option>
          </select>
        </label>
        <label class="check">
          <input v-model="showDone" type="checkbox" />
          {{ i18n.t('watchlistShowDone') }}
        </label>
      </div>
      <section v-if="news.length" class="card news">
        <h2>{{ i18n.t('watchlistNewsHeading') }}</h2>
        <ul>
          <li v-for="row in news" :key="row.item.key">
            <span class="title">{{ row.item.title }}</span>
            <span>{{
              row.progress.label === 'newSeason'
                ? i18n.t('watchlistNewSeason')
                : nextLine(row.progress)
            }}</span>
          </li>
        </ul>
      </section>

      <p class="muted">
        {{ i18n.t('watchlistCount', [String(shown.length), String(open.length)]) }}
      </p>

      <section class="card">
        <p v-if="!shown.length" class="muted">{{ i18n.t('watchlistNoMatches') }}</p>
        <ul v-else class="all">
          <li v-for="row in shown" :key="row.item.key">
            <span class="rating">
              <template v-if="row.rating">
                <span class="star">★</span> {{ number(row.rating, 1) }}
                <small>{{ number(row.votes) }}</small>
              </template>
              <small v-else>{{ i18n.t('watchlistNoRating') }}</small>
            </span>
            <span class="title">
              <a
                :href="`https://www.imdb.com/title/${row.item.tconst}/`"
                target="_blank"
                rel="noreferrer"
                >{{ row.item.title }}</a
              >
              <span class="muted">
                {{ row.item.year || '' }}
                · {{ i18n.t(row.item.kind === 'series' ? 'cardSeries' : 'cardMovie') }}
                <template v-if="statusLine(row)"> · {{ statusLine(row) }}</template>
                <template v-if="row.progress.next"> · {{ nextLine(row.progress) }}</template>
              </span>
            </span>
            <a
              v-if="row.item.url && row.item.service"
              :href="row.item.url"
              target="_blank"
              rel="noreferrer"
              >{{ i18n.t('watchlistOpenOn', [SERVICE_NAMES[row.item.service]]) }}</a
            >
            <span v-else-if="row.item.service" class="muted">
              {{ SERVICE_NAMES[row.item.service] }}
            </span>
            <button v-if="row.canCatchUp" type="button" class="secondary" @click="catchUp(row)">
              {{ i18n.t('watchlistCatchUp') }}
            </button>
            <button
              v-else-if="row.progress.label === 'caughtUp'"
              type="button"
              class="secondary"
              @click="notCaughtUp(row)"
            >
              {{ i18n.t('watchlistNotCaughtUp') }}
            </button>
            <button type="button" class="secondary" @click="remove([row.item.tconst])">
              {{ i18n.t('watchlistRemove') }}
            </button>
          </li>
        </ul>
      </section>
    </template>

    <section class="card">
      <h2>{{ i18n.t('watchlistDatesHeading') }}</h2>
      <p class="muted">{{ i18n.t('watchlistDatesHint') }}</p>
      <p>
        <label>
          <input
            type="checkbox"
            :checked="settings.airDates"
            :disabled="loadingDates"
            @change="onDatesChange"
          />
          {{ i18n.t('watchlistDatesToggle') }}
        </label>
      </p>
      <p v-if="loadingDates" class="muted">{{ i18n.t('watchlistDatesLoading') }}</p>
      <p v-if="datesFailed" role="alert">{{ i18n.t('watchlistDatesFailed') }}</p>
      <p class="muted">
        <a href="https://www.tvmaze.com" target="_blank" rel="noreferrer">{{
          i18n.t('watchlistDatesCredit')
        }}</a>
      </p>
    </section>

    <section class="card">
      <h2>{{ i18n.t('watchlistImportHeading') }}</h2>
      <p class="muted">{{ i18n.t('watchlistImportHint') }}</p>
      <button type="button" @click="file?.click()">{{ i18n.t('watchlistImportButton') }}</button>
      <input ref="file" type="file" accept=".csv,text/csv" hidden @change="onFile" />
      <p v-if="message" role="status">
        {{ message }}
        <button v-if="imported.length" type="button" class="secondary" @click="undoImport">
          {{ i18n.t('watchlistImportUndo') }}
        </button>
      </p>
    </section>

    <footer class="muted">{{ i18n.t('creditImdb') }}</footer>
  </main>
</template>

<style scoped>
.watchlist {
  max-width: 820px;
  margin: 0 auto;
  padding: 2rem 1rem;
}

.card {
  background: var(--wtw-surface);
  border: 1px solid var(--wtw-border);
  border-radius: var(--wtw-radius);
  padding: 0.5rem 1.25rem;
  margin-bottom: 1rem;
}

h2 {
  font-size: 1.05rem;
}

.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 1rem;
}

.filters label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.filters .check {
  flex-direction: row;
  align-items: center;
}

select {
  font: inherit;
  padding: 0.35rem 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--wtw-border);
  background: var(--wtw-bg);
  color: var(--wtw-text);
}

ul {
  list-style: none;
  margin: 0;
  padding: 0;
}

li {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.5rem 0;
  border-bottom: 1px solid var(--wtw-border);
}

li:last-child {
  border-bottom: 0;
}

a {
  color: inherit;
}

.rating {
  flex: 0 0 5.5rem;
}

.rating small {
  display: block;
  color: var(--wtw-muted);
}

.star {
  color: #f5c518;
}

.title {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.news li {
  justify-content: space-between;
}

.muted {
  color: var(--wtw-muted);
}

.secondary {
  background: transparent;
  color: var(--wtw-text);
  border: 1px solid var(--wtw-border);
}
</style>

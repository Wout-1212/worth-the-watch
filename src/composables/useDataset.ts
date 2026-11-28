import { computed, onMounted, onUnmounted, ref } from 'vue';
import { DATASET_FORMAT } from '@/dataset/model';
import { deleteDataset, getDatasetInfo, type MetaRecord } from '@/db/imdb';
import { datasetStatus, overallProgress, type DatasetStatus } from '@/shared/dataset-status';
import { sendMessage } from '@/shared/messaging';

/**
 * Dataset state for Vue pages: the stored info (from IndexedDB, readable from
 * any extension page) plus the live build status (from storage).
 */
export function useDataset() {
  const info = ref<MetaRecord | undefined>();
  const status = ref<DatasetStatus>({ state: 'idle' });
  let unwatch: (() => void) | undefined;

  const refreshInfo = async () => {
    info.value = await getDatasetInfo();
  };

  onMounted(async () => {
    status.value = await datasetStatus.getValue();
    await refreshInfo();
    unwatch = datasetStatus.watch((value) => {
      const finished = status.value.state === 'building' && value.state !== 'building';
      status.value = value;
      if (finished) void refreshInfo();
    });
  });
  onUnmounted(() => unwatch?.());

  const building = computed(() => status.value.state === 'building');
  const percent = computed(() =>
    status.value.state === 'building'
      ? Math.round(overallProgress(status.value.progress) * 100)
      : 0,
  );
  const outdated = computed(() => !!info.value && info.value.format !== DATASET_FORMAT);

  return {
    info,
    status,
    building,
    percent,
    outdated,
    start: () => sendMessage('dataset:start'),
    cancel: () => sendMessage('dataset:cancel'),
    remove: async () => {
      await deleteDataset();
      await refreshInfo();
      await sendMessage('dataset:changed').catch(() => {});
    },
  };
}

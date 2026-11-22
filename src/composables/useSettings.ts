import { onMounted, onUnmounted, ref } from 'vue';
import { DEFAULT_SETTINGS, settings, type Settings } from '@/shared/settings';

/**
 * Reactive view of the stored settings for Vue pages. `watch` keeps it in
 * sync when another page (e.g. the dashboard) changes a setting.
 */
export function useSettings() {
  const current = ref<Settings>({ ...DEFAULT_SETTINGS });
  let unwatch: (() => void) | undefined;

  onMounted(async () => {
    current.value = await settings.getValue();
    unwatch = settings.watch((value) => {
      current.value = value;
    });
  });

  onUnmounted(() => unwatch?.());

  async function update(patch: Partial<Settings>): Promise<void> {
    await settings.setValue({ ...current.value, ...patch });
  }

  return { settings: current, update };
}

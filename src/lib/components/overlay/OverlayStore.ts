import { writable } from 'svelte/store';
import type { OverlayItem } from '$lib/types/overlay';

export const overlays = writable<OverlayItem[]>([]);

export function addOverlay(item: OverlayItem) {
  overlays.update((arr) => [...arr, item]);
}

export function removeOverlay(id: string) {
  overlays.update((arr) => arr.filter((i) => i.id !== id));
}

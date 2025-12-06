import { writable } from 'svelte/store';
import type { OverlayItem } from '$lib/types/overlay';

export const videoDuration = writable(0); // in seconds
export const selectedOverlay = writable<OverlayItem | null>(null);

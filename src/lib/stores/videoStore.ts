// src/lib/stores/videoStore.ts
import { writable } from 'svelte/store';

export const selectedVideo = writable('');
export const currentTime = writable(0);
export const videoDuration = writable(0);

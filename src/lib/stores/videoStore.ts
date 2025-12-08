// $lib/stores/videoStore.ts
import { writable } from 'svelte/store';
import { browser } from '$app/environment';

// Initialize from localStorage if in browser
const storedVideo = browser ? localStorage.getItem('selectedVideo') : null;
const initialValue = storedVideo || null;

function createVideoStore() {
  const { subscribe, set, update } = writable<string | null>(initialValue);

  return {
    subscribe,
    set: (value: string | null) => {
      // Save to localStorage when setting
      if (browser) {
        if (value) {
          localStorage.setItem('selectedVideo', value);
          console.log('✅ Video saved to localStorage:', value);
        } else {
          localStorage.removeItem('selectedVideo');
          console.log('🗑️ Video removed from localStorage');
        }
      }
      set(value);
    },
    update,
    reset: () => {
      if (browser) {
        localStorage.removeItem('selectedVideo');
      }
      set(null);
    }
  };
}

export const selectedVideo = createVideoStore();
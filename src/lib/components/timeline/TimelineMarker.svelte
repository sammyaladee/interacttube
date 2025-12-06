<script lang="ts">
  import { createEventDispatcher } from 'svelte';
  import type { OverlayItem } from '$lib/types/overlay';

  export let item: OverlayItem;
  export let duration: number;

  const dispatch = createEventDispatcher();

  function handleStartChange(e: Event) {
    item.startTime = Number((e.target as HTMLInputElement).value);
    dispatch('update', item);
  }

  function handleEndChange(e: Event) {
    item.endTime = Number((e.target as HTMLInputElement).value);
    dispatch('update', item);
  }
</script>

<div style="margin-bottom: 0.25rem;">
  <strong>{item.type}</strong> ({item.content})
  <input
    type="range"
    min="0"
    max={duration}
    step="0.1"
    bind:value={item.startTime}
    on:input={handleStartChange}
    style="width:150px;"
  />
  <input
    type="range"
    min="0"
    max={duration}
    step="0.1"
    bind:value={item.endTime}
    on:input={handleEndChange}
    style="width:150px;"
  />
  {item.startTime.toFixed(1)}s - {item.endTime.toFixed(1)}s
</div>

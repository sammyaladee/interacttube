<script lang="ts">
  import { overlays } from '../overlay/OverlayStore.ts';
  import TimelineMarker from './TimelineMarker.svelte';
  import { videoDuration } from './TimelineStore.ts';
  import { onMount } from 'svelte';

  export let duration = 0; // video duration

  onMount(() => {
    videoDuration.set(duration);
  });

  function handleUpdate(item) {
    // overlays are updated automatically via reference
  }
</script>

<div style="background:#e5e7eb; padding:0.5rem; border-radius:0.25rem;">
  {#each $overlays as item (item.id)}
    <TimelineMarker {item} duration={duration} on:update={handleUpdate} />
  {/each}
</div>

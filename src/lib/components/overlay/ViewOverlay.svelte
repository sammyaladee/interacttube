<!-- src/lib/components/overlay/ViewOverlay.svelte -->
<script lang="ts">
  import OverlayItem from './OverlayItem.svelte';
  
  export let overlays: any[] = [];
  export let currentTime = 0;
</script>

<style>
  .overlay-container {
    position: absolute;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
    z-index: 10;
  }
  
  /* Allow overlay items to be interactive in view mode */
  .overlay-container :global(*) {
    pointer-events: auto;
  }
</style>

<div class="overlay-container">
  {#each overlays as item (item.id)}
    {#if currentTime >= item.startTime && currentTime <= item.endTime}
      <OverlayItem {item} editMode={false} />
    {/if}
  {/each}
</div>
<script lang="ts">
  import { overlays } from './OverlayStore.ts';
  import OverlayItem from './OverlayItem.svelte';

  export let currentTime = 0; // from player
  export let isEditMode = true; // default to edit mode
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

  .overlay-container.edit-mode {
    pointer-events: auto;
  }

  .overlay-container.preview-mode {
    pointer-events: none;
  }

  .overlay-container.preview-mode :global(*) {
    pointer-events: auto;
  }
</style>

<div 
  class="overlay-container"
  class:edit-mode={isEditMode}
  class:preview-mode={!isEditMode}
>
  {#each $overlays as item (item.id)}
    {#if currentTime >= item.startTime && currentTime <= item.endTime}
      <OverlayItem {item} editMode={isEditMode} />
    {/if}
  {/each}
</div>
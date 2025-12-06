<!-- src/routes/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';

  let videos: any[] = [];

  async function loadVideos() {
    const res = await fetch('/api/interactive_videos');
    videos = await res.json();
  }

  onMount(loadVideos);

  function createVideo() {
    goto('/create');
  }
</script>

<h1>Interactive Videos Dashboard</h1>
<button on:click={createVideo}>Create New Interactive Video</button>

{#if videos.length === 0}
  <p>No videos yet.</p>
{:else}
  <ul>
    {#each videos as v}
      <li>
        <a href={`/view/${v.id}`}>{v.title}</a>
      </li>
    {/each}
  </ul>
{/if}

<style>
  button { margin: 1rem 0; padding: 0.5rem 1rem; }
</style>

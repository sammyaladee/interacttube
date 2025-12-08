<!-- src/routes/view/[id]/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import VideoOverlay from '$lib/components/overlay/VideoOverlay.svelte';

  let videoUrl = '';
  let elements = [];
  let currentTime = 0;
  let duration = 0;
  let videoElement: HTMLVideoElement;

  $: projectId = $page.params.id;

  onMount(async () => {
    try {
      const res = await fetch(`/api/projects/${projectId}`);
      if (res.ok) {
        const data = await res.json();
        videoUrl = data.video_url;
        elements = data.overlays || [];
      }
    } catch (err) {
      console.error('Failed to load project:', err);
    }
  });

  function handleTimeUpdate() {
    if (videoElement) {
      currentTime = videoElement.currentTime;
      duration = videoElement.duration;
    }
  }
</script>

<div class="container">
  <h1>Preview Video</h1>

  <div class="video-container">
    {#if videoUrl}
      <video
        bind:this={videoElement}
        src={videoUrl}
        controls
        on:timeupdate={handleTimeUpdate}
        on:loadedmetadata={handleTimeUpdate}
      >
        <track kind="captions" />
      </video>
      <VideoOverlay {elements} {currentTime} />
    {:else}
      <p>Loading video...</p>
    {/if}
  </div>
</div>

<style>
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem;
  }

  h1 {
    margin-bottom: 1.5rem;
  }

  .video-container {
    position: relative;
    width: 100%;
    max-width: 640px;
    aspect-ratio: 16 / 9;
    background: #000;
    border: 1px solid #ccc;
    border-radius: 8px;
    overflow: hidden;
  }

  video {
    width: 100%;
    height: 100%;
    display: block;
  }

  p {
    position: absolute;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    color: white;
  }
</style>
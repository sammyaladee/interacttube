<!-- src/routes/view/[id]/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import YouTubePlayer from '../../../components/player/YoutubePlayer.svelte';
  import VideoOverlay from '../../../lib/components/overlay/VideoOverlay.svelte';

  let videoId = '';
  let elements = [];
  let currentTime = 0;
  let duration = 0;
  let player: any;

  $: vidId = $page.params.id;

  onMount(async () => {
    const res = await fetch(`/api/interactive_videos/${vidId}`);
    const data = await res.json();
    videoId = data.videoId;
    elements = data.elements || [];
  });

  function handleTimeUpdate(e) {
    currentTime = e.detail.currentTime;
    duration = e.detail.duration;
  }
</script>

<h1>Preview Video</h1>

<div style="position:relative; width:640px; height:360px; border:1px solid #ccc;">
  {#if videoId}
    <YouTubePlayer bind:this={player} {videoId} on:timeupdate={handleTimeUpdate} />
    <VideoOverlay {elements} {currentTime} />
  {/if}
</div>

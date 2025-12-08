<!-- src/routes/view/[id]/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { supabase } from '$lib/supabaseClient';
  import ViewOverlay from '$lib/components/overlay/ViewOverlay.svelte';

  let videoUrl = '';
  let elements = [];
  let currentTime = 0;
  let duration = 0;
  let videoElement: HTMLVideoElement;
  let loading = true;
  let error = '';

  $: projectId = $page.params.id;

  onMount(async () => {
    try {
      // Fetch project data from Supabase
      const { data, error: fetchError } = await supabase
        .from('projects')
        .select('*')
        .eq('id', projectId)
        .single();

      if (fetchError) {
        console.error('Error fetching project:', fetchError);
        error = 'Failed to load project';
        loading = false;
        return;
      }

      if (data) {
        videoUrl = data.video_url;
        elements = data.overlays || [];
        
        // Increment view count
        await supabase
          .from('projects')
          .update({ views: (data.views || 0) + 1 })
          .eq('id', projectId);
      }
      
      loading = false;
    } catch (err) {
      console.error('Failed to load project:', err);
      error = 'An error occurred while loading the project';
      loading = false;
    }
  });

  function handleTimeUpdate() {
    if (videoElement) {
      currentTime = videoElement.currentTime;
      duration = videoElement.duration;
    }
  }

  function handleLoadedMetadata() {
    if (videoElement) {
      duration = videoElement.duration;
      console.log('Video loaded, duration:', duration);
    }
  }

  function handleCanPlay() {
    console.log('Video can play');
  }

  function handleError(e: Event) {
    console.error('Video error:', e);
    const target = e.target as HTMLVideoElement;
    console.error('Video src:', target?.src);
    console.error('Video error details:', target?.error);
    error = 'Failed to load video. Please check the video file.';
  }

  function handlePlay() {
    console.log('Video started playing');
  }

  function handlePause() {
    console.log('Video paused');
  }
</script>

<div class="container">
  <div class="header">
    <button class="back-button" on:click={() => window.history.back()}>
      ← Back to Dashboard
    </button>
  </div>

  <div class="video-wrapper">
    {#if loading}
      <div class="loading-state">
        <div class="spinner"></div>
        <p>Loading video...</p>
      </div>
    {:else if error}
      <div class="error-state">
        <p>❌ {error}</p>
      </div>
    {:else if videoUrl}
      <div class="video-container">
        <video
          bind:this={videoElement}
          src={videoUrl}
          controls
          preload="auto"
          playsinline
          on:timeupdate={handleTimeUpdate}
          on:loadedmetadata={handleLoadedMetadata}
          on:canplay={handleCanPlay}
          on:error={handleError}
          on:play={handlePlay}
          on:pause={handlePause}
        >
          <track kind="captions" />
        </video>
        <ViewOverlay overlays={elements} {currentTime} />
      </div>
    {:else}
      <div class="error-state">
        <p>No video found</p>
      </div>
    {/if}
  </div>
</div>

<style>
  .container {
    max-width: 1400px;
    margin: 0 auto;
    padding: 2rem;
    min-height: 100vh;
    background: #f9fafb;
  }

  .header {
    margin-bottom: 2rem;
  }

  .back-button {
    background: white;
    color: #374151;
    padding: 0.75rem 1.5rem;
    border: 1px solid #e5e7eb;
    border-radius: 8px;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.05);
  }

  .back-button:hover {
    background: #f9fafb;
    border-color: #d1d5db;
    transform: translateY(-1px);
    box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  }

  .video-wrapper {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 500px;
  }

  .video-container {
    position: relative;
    width: 100%;
    max-width: 1000px;
    aspect-ratio: 16 / 9;
    background: #000;
    border-radius: 12px;
    overflow: visible;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  }

  video {
    width: 100%;
    height: 100%;
    display: block;
    object-fit: contain;
    position: relative;
    z-index: 1;
  }

  /* Ensure overlays don't block video controls */
  .video-container :global(.overlay-container) {
    pointer-events: none;
  }

  .video-container :global(.overlay-element) {
    pointer-events: auto;
  }

  .loading-state,
  .error-state {
    text-align: center;
    padding: 4rem 2rem;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
  }

  .spinner {
    display: inline-block;
    width: 50px;
    height: 50px;
    border: 5px solid #e5e7eb;
    border-radius: 50%;
    border-top-color: #667eea;
    animation: spin 0.8s linear infinite;
    margin-bottom: 1rem;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .loading-state p,
  .error-state p {
    color: #6b7280;
    font-size: 1rem;
    margin: 0;
  }

  .error-state p {
    color: #dc2626;
    font-size: 1.125rem;
  }

  @media (max-width: 768px) {
    .container {
      padding: 1rem;
    }

    .video-container {
      max-width: 100%;
      border-radius: 8px;
    }

    .back-button {
      padding: 0.625rem 1.25rem;
      font-size: 0.8125rem;
    }
  }
</style>
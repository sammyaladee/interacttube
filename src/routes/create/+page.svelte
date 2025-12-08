<script lang="ts">
  import { onMount } from 'svelte';
  import VideoSelector from '$lib/components/VideoSelector.svelte';
  import VideoOverlay from '$lib/components/overlay/VideoOverlay.svelte';
  import OverlayToolbar from '$lib/components/toolbar/OverlayToolbar.svelte';
  import Timeline from '$lib/components/timeline/Timeline.svelte';
  import BrowserVideoRecorder from '$lib/components/BrowserVideoRecorder.svelte';
  import { selectedVideo } from '$lib/stores/videoStore';
  import { supabase } from '$lib/supabaseClient';

  let currentTime = 0;
  let videoDuration = 0;
  let videoElement: HTMLVideoElement;
  let isEditMode = true;
  let projects: any[] = [];
  let loadingProjects = false;
  let currentProjectId: string | null = null;

  // Check if user explicitly wants to start fresh
  const urlParams = new URLSearchParams(window.location.search);
  const startFresh = urlParams.get('new') === 'true';

  // Load user's projects on mount
  onMount(async () => {
    console.log('=== PAGE MOUNTED ===');
    console.log('Start fresh mode:', startFresh);
    console.log('Current selectedVideo:', $selectedVideo);
    
    // Clear video if starting fresh
    if (startFresh) {
      console.log('Clearing video for new project');
      selectedVideo.set(null);
    }
    
    await loadProjects();
    
    console.log('Projects loaded:', projects.length);
    
    // Only auto-select if NOT starting fresh and no video currently selected
    if (!startFresh && !$selectedVideo && projects.length > 0) {
      console.log('Auto-selecting most recent project');
      selectProject(projects[0]);
    } else if ($selectedVideo) {
      console.log('Video already selected from store');
      // Find the project ID for the selected video
      const project = projects.find(p => p.video_url === $selectedVideo);
      if (project) {
        currentProjectId = project.id;
        console.log('Found matching project:', project.id);
      }
    }
    
    console.log('=== MOUNT COMPLETE ===');
    
    // Listen for new uploads from VideoSelector
    const handleProjectUpload = () => {
      console.log('New project uploaded, reloading...');
      loadProjects();
    };
    
    window.addEventListener('projectUploaded', handleProjectUpload);
    
    return () => {
      window.removeEventListener('projectUploaded', handleProjectUpload);
    };
  });

  async function loadProjects() {
    loadingProjects = true;
    try {
      const { data: { user } } = await supabase.auth.getUser();
      
      if (!user) {
        console.log('No authenticated user');
        return;
      }

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) {
        console.error('Error loading projects:', error);
        return;
      }

      projects = data || [];
      console.log('Loaded projects:', projects.length);
    } catch (err) {
      console.error('Failed to load projects:', err);
    } finally {
      loadingProjects = false;
    }
  }

  function selectProject(project: any) {
    selectedVideo.set(project.video_url);
    currentProjectId = project.id;
    console.log('Selected project:', project.title);
  }

  function onTimeUpdate(e: Event) {
    const video = e.target as HTMLVideoElement;
    currentTime = video.currentTime;
    videoDuration = video.duration;
  }

  function goHome() {
    window.location.href = '/';
  }

  function handleKeyPress(e: KeyboardEvent) {
    if ((e.key === 'e' || e.key === 'E') && !e.ctrlKey && !e.metaKey) {
      const target = e.target as HTMLElement;
      if (target.tagName !== 'INPUT' && target.tagName !== 'TEXTAREA') {
        e.preventDefault();
        isEditMode = !isEditMode;
      }
    }
  }

  function clearSelectedVideo() {
    selectedVideo.set(null);
    currentProjectId = null;
  }
</script>

<svelte:window on:keydown={handleKeyPress} />

<style>
  .header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 2rem;
  }

  .home-btn {
    padding: 0.5rem 1rem;
    background: #6366f1;
    color: white;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
    font-weight: 500;
  }

  .home-btn:hover {
    background: #4f46e5;
  }

  .mode-toggle {
    padding: 0.75rem 1.5rem;
    background: white;
    border: 2px solid #e5e7eb;
    border-radius: 0.5rem;
    cursor: pointer;
    font-weight: 600;
    transition: all 0.3s;
    font-size: 0.95rem;
    margin-left: 1rem;
  }

  .mode-toggle.edit-mode {
    background: #3b82f6;
    color: white;
    border-color: #3b82f6;
  }

  .mode-toggle.preview-mode {
    background: #f59e0b;
    color: white;
    border-color: #f59e0b;
  }

  .mode-toggle:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 8px rgba(0,0,0,0.1);
  }

  .header-right {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .mode-banner {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 0.75rem 1rem;
    border-radius: 0.5rem;
    margin-bottom: 1rem;
    font-size: 0.875rem;
    text-align: center;
  }

  .mode-banner.preview {
    background: linear-gradient(135deg, #f59e0b 0%, #dc2626 100%);
  }

  .projects-sidebar {
    background: white;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    padding: 1rem;
    margin-bottom: 1rem;
    max-height: 400px;
    overflow-y: auto;
  }

  .projects-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 1rem;
  }

  .project-item {
    padding: 0.75rem;
    border: 1px solid #e5e7eb;
    border-radius: 0.375rem;
    margin-bottom: 0.5rem;
    cursor: pointer;
    transition: all 0.2s;
  }

  .project-item:hover {
    background: #f9fafb;
    border-color: #3b82f6;
  }

  .project-item.active {
    background: #eff6ff;
    border-color: #3b82f6;
  }

  .project-title {
    font-weight: 500;
    margin-bottom: 0.25rem;
  }

  .project-date {
    font-size: 0.75rem;
    color: #6b7280;
  }

  .change-video-btn {
    padding: 0.5rem 1rem;
    background: #ef4444;
    color: white;
    border: none;
    border-radius: 0.25rem;
    cursor: pointer;
    font-size: 0.875rem;
  }

  .change-video-btn:hover {
    background: #dc2626;
  }
</style>

<div class="header">
  <h1>Create Interactive Video</h1>
  <div class="header-right">
    {#if $selectedVideo}
      <button 
        class="mode-toggle"
        class:edit-mode={isEditMode}
        class:preview-mode={!isEditMode}
        on:click={() => isEditMode = !isEditMode}
      >
        {#if isEditMode}
          ✏️ Edit Mode
        {:else}
          👁️ Preview Mode
        {/if}
        <span style="opacity: 0.8; font-size: 0.75rem; margin-left: 0.5rem;">(Press E)</span>
      </button>
    {/if}
    <button class="home-btn" on:click={goHome}>← Go Home</button>
  </div>
</div>

{#if !$selectedVideo}
  <!-- Step 1: Video selection -->
  
  <!-- Show recent projects if available -->
  {#if projects.length > 0 && !loadingProjects}
    <div class="projects-sidebar">
      <div class="projects-header">
        <h3 style="margin: 0; font-size: 1rem;">Recent Projects</h3>
      </div>
      {#each projects as project}
        <div 
          class="project-item"
          class:active={currentProjectId === project.id}
          on:click={() => selectProject(project)}
        >
          <div class="project-title">{project.title}</div>
          <div class="project-date">
            {new Date(project.created_at).toLocaleDateString()}
          </div>
        </div>
      {/each}
    </div>

    <div style="text-align: center; margin: 2rem 0;">
      <strong>OR upload a new video</strong>
    </div>
  {/if}

  <VideoSelector />
{:else}
  <!-- Mode Banner -->
  <div class="mode-banner" class:preview={!isEditMode}>
    {#if isEditMode}
      📐 <strong>Edit Mode:</strong> Drag and resize overlays to position them
    {:else}
      🎮 <strong>Preview Mode:</strong> Test your interactive elements (buttons, quizzes, hotspots)
    {/if}
    <button class="change-video-btn" on:click={clearSelectedVideo} style="float: right;">
      Change Video
    </button>
  </div>

  <!-- Step 2: Video player + overlay + timeline -->
  <div style="display:flex; gap:2rem; margin-top:1rem;">
    <!-- Left column: video + overlay + timeline + export -->
    <div>
      <div style="position:relative; width:640px; height:360px;">
        <video 
          bind:this={videoElement}
          src={$selectedVideo} 
          controls 
          on:timeupdate={onTimeUpdate}
          style="width:100%; height:100%;"
          crossorigin="anonymous"
        >
          <track kind="captions" src="/path/to/captions.vtt" srclang="en" label="English" />
        </video>

        <VideoOverlay {currentTime} {isEditMode} />
      </div>

      <Timeline duration={videoDuration} {currentTime} />

      <BrowserVideoRecorder {videoElement} />
    </div>

    <!-- Right column: overlay toolbar -->
    <OverlayToolbar />
  </div>
{/if}
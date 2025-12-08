<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { supabase } from '$lib/supabaseClient';
  import { selectedVideo } from '$lib/stores/videoStore';
  import Navbar from '$lib/components/Navbar.svelte';
  
  let videos: any[] = [];
  let loading = false;
  let deletingProjectId: string | null = null;
  let currentUser: any = null;
  let checking = true;

  onMount(async () => {
    // Check authentication
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      // Redirect to landing page if not logged in
      goto('/');
      return;
    }
    
    currentUser = user;
    checking = false;
    await loadVideos();
  });

  async function loadVideos() {
    loading = true;
    try {
      if (!currentUser) return;

      const { data, error } = await supabase
        .from('projects')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error loading projects:', error);
        videos = [];
      } else {
        videos = data || [];
        console.log('Loaded projects:', videos.length);
      }
    } catch (error) {
      console.error('Failed to load videos:', error);
      videos = [];
    } finally {
      loading = false;
    }
  }
  
  function createVideo() {
    // Clear any previously selected video and start fresh
    selectedVideo.set(null);
    goto('/create?new=true');
  }

  function openProject(project: any) {
    // Set the video in the store and navigate WITHOUT the ?new=true parameter
    // This way the create page will use the stored video
    selectedVideo.set(project.video_url);
    goto('/create');
  }

  function viewProject(project: any, event: Event) {
    event.stopPropagation();
    goto(`/view/${project.id}`);
  }

  async function deleteProject(project: any, event: Event) {
    event.stopPropagation();
    
    if (!confirm(`Are you sure you want to delete "${project.title || 'Untitled Project'}"? This action cannot be undone.`)) {
      return;
    }

    deletingProjectId = project.id;

    try {
      let videoPath = null;
      if (project.video_url) {
        const urlParts = project.video_url.split('/videos/');
        if (urlParts.length > 1) {
          videoPath = urlParts[1];
        }
      }

      if (videoPath) {
        const { error: storageError } = await supabase.storage
          .from('videos')
          .remove([videoPath]);

        if (storageError) {
          console.error('Error deleting video from storage:', storageError);
        } else {
          console.log('Video deleted from storage');
        }
      }

      if (project.thumbnail_url) {
        const thumbnailParts = project.thumbnail_url.split('/videos/');
        if (thumbnailParts.length > 1) {
          const thumbnailPath = thumbnailParts[1];
          const { error: thumbError } = await supabase.storage
            .from('videos')
            .remove([thumbnailPath]);

          if (thumbError) {
            console.error('Error deleting thumbnail:', thumbError);
          }
        }
      }

      const { error: dbError } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id);

      if (dbError) {
        console.error('Error deleting project from database:', dbError);
        alert('Failed to delete project. Please try again.');
      } else {
        console.log('Project deleted successfully');
        
        // If the deleted project was the currently selected one, clear it
        if ($selectedVideo === project.video_url) {
          selectedVideo.set(null);
        }
        
        await loadVideos();
      }
    } catch (error) {
      console.error('Failed to delete project:', error);
      alert('An error occurred while deleting the project.');
    } finally {
      deletingProjectId = null;
    }
  }
</script>

<style>
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem;
  }

  .section-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 2rem;
  }

  .section-header h2 {
    font-size: 2rem;
    color: #111827;
    font-weight: bold;
  }

  .create-button {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    padding: 1rem 2rem;
    border: none;
    border-radius: 10px;
    font-size: 1rem;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.2s, box-shadow 0.2s;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .create-button:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(102, 126, 234, 0.4);
  }

  .projects-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 2rem;
  }

  .project-card {
    background: white;
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
    transition: transform 0.3s, box-shadow 0.3s;
    cursor: pointer;
    position: relative;
  }

  .project-card:hover {
    transform: translateY(-8px);
    box-shadow: 0 12px 40px rgba(102, 126, 234, 0.2);
  }

  .project-card.deleting {
    opacity: 0.5;
    pointer-events: none;
  }

  .delete-button {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    background: rgba(239, 68, 68, 0.9);
    color: white;
    border: none;
    border-radius: 50%;
    width: 36px;
    height: 36px;
    display: flex;
    align-items: center;
    justify-content: center;
    cursor: pointer;
    font-size: 1.25rem;
    z-index: 10;
    transition: all 0.2s;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
  }

  .delete-button:hover {
    background: #dc2626;
    transform: scale(1.1);
  }

  .project-thumbnail {
    width: 100%;
    height: 180px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 4rem;
    position: relative;
    overflow: hidden;
  }

  .project-thumbnail img,
  .project-thumbnail video {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .project-thumbnail-fallback {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .project-info {
    padding: 1.5rem;
  }

  .project-title {
    font-size: 1.25rem;
    font-weight: 600;
    color: #111827;
    margin-bottom: 0.5rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .project-meta {
    display: flex;
    gap: 1rem;
    color: #6b7280;
    font-size: 0.875rem;
    margin-bottom: 1rem;
  }

  .project-meta span {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .project-actions {
    display: flex;
    gap: 0.75rem;
  }

  .action-button {
    flex: 1;
    padding: 0.625rem 1rem;
    border-radius: 8px;
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    border: none;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
  }

  .edit-button {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
  }

  .edit-button:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  }

  .view-button {
    background: #f3f4f6;
    color: #374151;
  }

  .view-button:hover {
    background: #e5e7eb;
  }

  .empty-projects {
    text-align: center;
    padding: 4rem 2rem;
    background: white;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
  }

  .empty-projects-icon {
    font-size: 4rem;
    margin-bottom: 1rem;
  }

  .empty-projects h3 {
    font-size: 1.5rem;
    color: #111827;
    margin-bottom: 0.5rem;
  }

  .empty-projects p {
    color: #6b7280;
    margin-bottom: 2rem;
  }

  .loading-state {
    text-align: center;
    padding: 4rem 2rem;
  }

  .spinner {
    display: inline-block;
    width: 40px;
    height: 40px;
    border: 4px solid #e5e7eb;
    border-radius: 50%;
    border-top-color: #667eea;
    animation: spin 0.8s linear infinite;
    margin-bottom: 1rem;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 768px) {
    .projects-grid {
      grid-template-columns: 1fr;
    }
  }
</style>

{#if checking}
  <div class="loading-state" style="min-height: 100vh; display: flex; justify-content: center; align-items: center;">
    <div class="spinner"></div>
  </div>
{:else}
  <Navbar />

  <div class="container">
    <section class="projects-section">
      <div class="section-header">
        <h2>Your Projects</h2>
        <button class="create-button" on:click={createVideo}>
          ➕ New Project
        </button>
      </div>

      {#if loading}
        <div class="loading-state">
          <div class="spinner"></div>
          <p>Loading your projects...</p>
        </div>
      {:else if videos.length === 0}
        <div class="empty-projects">
          <div class="empty-projects-icon">📹</div>
          <h3>No projects yet</h3>
          <p>Create your first interactive video to get started!</p>
          <button class="create-button" on:click={createVideo}>
            Create Your First Video
          </button>
        </div>
      {:else}
        <div class="projects-grid">
          {#each videos as video}
            <div class="project-card" class:deleting={deletingProjectId === video.id}>
              <button 
                class="delete-button" 
                on:click={(e) => deleteProject(video, e)}
                title="Delete project"
                disabled={deletingProjectId === video.id}
              >
                {#if deletingProjectId === video.id}
                  ⏳
                {:else}
                  🗑️
                {/if}
              </button>
              
              <div class="project-thumbnail">
                {#if video.thumbnail_url}
                  <img src={video.thumbnail_url} alt={video.title} />
                {:else if video.video_url}
                  <video src={video.video_url} muted></video>
                {:else}
                  <div class="project-thumbnail-fallback">
                    🎬
                  </div>
                {/if}
              </div>
              
              <div class="project-info">
                <div class="project-title">{video.title || 'Untitled Project'}</div>
                <div class="project-meta">
                  <span>📅 {new Date(video.created_at).toLocaleDateString()}</span>
                  <span>👁️ {video.views || 0} views</span>
                </div>
                <div class="project-actions">
                  <button class="action-button edit-button" on:click={() => openProject(video)}>
                    ✏️ Edit
                  </button>
                  <button class="action-button view-button" on:click={(e) => viewProject(video, e)}>
                    👁️ View
                  </button>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  </div>
{/if}
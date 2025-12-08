<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { user } from '$lib/supabaseClient';
  import { supabase } from '$lib/supabaseClient';
  import { selectedVideo } from '$lib/stores/videoStore';
  import Navbar from '$lib/components/Navbar.svelte';
  import image from '../../assets/video-maker@2x.jpg';
  
  let videos: any[] = [];
  let loading = false;
  let deletingProjectId: string | null = null;

  async function loadVideos() {
    loading = true;
    try {
      // Get current user
      const { data: { user: currentUser } } = await supabase.auth.getUser();
      
      if (!currentUser) {
        console.log('No authenticated user');
        videos = [];
        loading = false;
        return;
      }

      // Fetch projects from Supabase directly (same as create page)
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
  
  onMount(loadVideos);
  
  function createVideo() {
    if (!$user) {
      goto('/auth/login');
    } else {
      goto('/create');
    }
  }

  function openProject(project: any) {
    // Set the video in the store so the create page can pick it up
    selectedVideo.set(project.video_url);
    // Navigate to the create page
    goto('/create');
  }

  function viewProject(videoUrl: string) {
    // For viewing, navigate to a view page or open in new tab
    goto(`/view/${encodeURIComponent(videoUrl)}`);
  }

  async function deleteProject(project: any, event: Event) {
    event.stopPropagation(); // Prevent card click
    
    if (!confirm(`Are you sure you want to delete "${project.title || 'Untitled Project'}"? This action cannot be undone.`)) {
      return;
    }

    deletingProjectId = project.id;

    try {
      // Extract file path from the video URL
      // Format: https://[project-id].supabase.co/storage/v1/object/public/videos/[user-id]/[filename]
      let videoPath = null;
      if (project.video_url) {
        const urlParts = project.video_url.split('/videos/');
        if (urlParts.length > 1) {
          videoPath = urlParts[1]; // Gets "user-id/filename"
        }
      }

      // Delete from storage bucket if video path exists
      if (videoPath) {
        const { error: storageError } = await supabase.storage
          .from('videos')
          .remove([videoPath]);

        if (storageError) {
          console.error('Error deleting video from storage:', storageError);
          // Continue anyway to delete the database record
        } else {
          console.log('Video deleted from storage');
        }
      }

      // Delete thumbnail from storage if it exists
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

      // Delete from database
      const { error: dbError } = await supabase
        .from('projects')
        .delete()
        .eq('id', project.id);

      if (dbError) {
        console.error('Error deleting project from database:', dbError);
        alert('Failed to delete project. Please try again.');
      } else {
        console.log('Project deleted successfully');
        // Reload the projects list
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
    padding: 2px;
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    align-items: center;
    padding: 1.5rem 1.5rem;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border-radius: 16px;
    margin-bottom: 1.5rem;
    box-shadow: 0 20px 60px rgba(102, 126, 234, 0.3);
  }

  .hero-content {
    text-align: left;
  }

  .hero-content h1 {
    font-size: 2rem;
    font-weight: bold;
    margin-bottom: 1rem;
    line-height: 1.2;
  }

  .hero-content p {
    font-size: 1rem;
    opacity: 0.95;
    margin-bottom: 0.5rem;
    line-height: 1.1;
  }

  .hero-features {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin-bottom: 2rem;
  }

  .feature {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 1rem;
  }

  .feature-icon {
    font-size: 1.5rem;
  }

  .hero-image {
    display: flex;
    justify-content: center;
    align-items: center;
  }

  .hero-image img {
    max-width: 100%;
    height: auto;
    border-radius: 12px;
    box-shadow: 0 10px 40px rgba(0, 0, 0, 0.3);
  }

  .cta-buttons {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .create-button {
    background: white;
    color: #667eea;
    padding: 1rem 2.5rem;
    border: none;
    border-radius: 10px;
    font-size: 1.1rem;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.2s, box-shadow 0.2s;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .create-button:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 20px rgba(0, 0, 0, 0.3);
  }

  .secondary-button {
    background: rgba(255, 255, 255, 0.2);
    color: white;
    padding: 1rem 2.5rem;
    border: 2px solid white;
    border-radius: 10px;
    font-size: 1.1rem;
    font-weight: 600;
    cursor: pointer;
    transition: all 0.2s;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }

  .secondary-button:hover {
    background: rgba(255, 255, 255, 0.3);
    transform: translateY(-2px);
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

  .features-section {
    margin: 4rem 0;
  }

  .features-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
    gap: 2rem;
    margin-top: 2rem;
  }

  .feature-card {
    background: white;
    padding: 2rem;
    border-radius: 12px;
    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
    transition: transform 0.3s, box-shadow 0.3s;
  }

  .feature-card:hover {
    transform: translateY(-8px);
    box-shadow: 0 12px 40px rgba(102, 126, 234, 0.2);
  }

  .feature-card-icon {
    font-size: 3rem;
    margin-bottom: 1rem;
  }

  .feature-card h3 {
    font-size: 1.5rem;
    color: #111827;
    margin-bottom: 1rem;
  }

  .feature-card p {
    color: #6b7280;
    line-height: 1.6;
  }

  .stats-section {
    background: linear-gradient(135deg, #f3f4f6 0%, #e5e7eb 100%);
    padding: 3rem;
    border-radius: 16px;
    margin: 4rem 0;
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
    gap: 2rem;
    text-align: center;
  }

  .stat-item h4 {
    font-size: 3rem;
    font-weight: bold;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    margin-bottom: 0.5rem;
  }

  .stat-item p {
    color: #6b7280;
    font-size: 1.1rem;
  }

  @media (max-width: 768px) {
    .hero {
      grid-template-columns: 1fr;
      padding: 2rem 1.5rem;
    }

    .hero-content h1 {
      font-size: 2rem;
    }

    .hero-content p {
      font-size: 1rem;
    }

    .cta-buttons {
      flex-direction: column;
    }

    .create-button,
    .secondary-button {
      width: 100%;
      justify-content: center;
    }

    .projects-grid {
      grid-template-columns: 1fr;
    }

    .features-grid {
      grid-template-columns: 1fr;
    }
  }
</style>

<Navbar />

<div class="container">
  {#if $user}
    <!-- Projects Section (Only shown when logged in) -->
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
                  <img src={video.thumbnail_url} alt={video.title} style="width: 100%; height: 100%; object-fit: cover;" />
                {:else if video.video_url}
                  <video src={video.video_url} muted style="width: 100%; height: 100%; object-fit: cover;"></video>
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
                  <button class="action-button view-button" on:click={() => viewProject(video.video_url)}>
                    👁️ View
                  </button>
                </div>
              </div>
            </div>
          {/each}
        </div>
      {/if}
    </section>
  {:else}
    <!-- Hero Section (Only shown when logged out) -->
    <div class="hero">
      <div class="hero-content">
        <h1>Create Interactive Videos That Engage</h1>
        <p>Transform your videos into interactive experiences and branching storylines. Keep your audience engaged like never before.</p>
        
        <div class="hero-features">
          <div class="feature">
            <span class="feature-icon">🎯</span>
            <span>Make any video interactive</span>
          </div>
          <div class="feature">
            <span class="feature-icon">📊</span>
            <span>Track engagement and analytics</span>
          </div>
          <div class="feature">
            <span class="feature-icon">🚀</span>
            <span>Publish and share instantly</span>
          </div>
        </div>

        <div class="cta-buttons">
          <button class="create-button" on:click={createVideo}>
            Get Started Free
          </button>
          <a href="#features" class="secondary-button">
            Learn More
          </a>
        </div>
      </div>

      <div class="hero-image">
        <img src={image} alt="Interactive video creator interface" />
      </div>
    </div>

    <!-- Features Section (Only shown when logged out) -->
    <section class="features-section" id="features">
      <div class="features-grid">
        <div class="feature-card">
          <div class="feature-card-icon">🎬</div>
          <h3>Easy Video Upload</h3>
          <p>Upload your videos in any format. Our platform handles the rest, making it simple to get started.</p>
        </div>

        <div class="feature-card">
          <div class="feature-card-icon">🎨</div>
          <h3>Custom Branding</h3>
          <p>Customize colors, fonts, and styles to match your brand and create a cohesive experience.</p>
        </div>

        <div class="feature-card">
          <div class="feature-card-icon">📱</div>
          <h3>Mobile Responsive</h3>
          <p>Your interactive videos work perfectly on all devices - desktop, tablet, and mobile.</p>
        </div>

        <div class="feature-card">
          <div class="feature-card-icon">⚡</div>
          <h3>Lightning Fast</h3>
          <p>Optimized for speed and performance. Your videos load instantly and play smoothly.</p>
        </div>
      </div>
    </section>

    <!-- Stats Section (Only shown when logged out) -->
    <section class="stats-section">
      <div class="stats-grid">
        <div class="stat-item">
          <h4>10K+</h4>
          <p>Videos Created</p>
        </div>
        <div class="stat-item">
          <h4>50K+</h4>
          <p>Active Users</p>
        </div>
        <div class="stat-item">
          <h4>95%</h4>
          <p>Satisfaction Rate</p>
        </div>
        <div class="stat-item">
          <h4>24/7</h4>
          <p>Support Available</p>
        </div>
      </div>
    </section>
  {/if}
</div>
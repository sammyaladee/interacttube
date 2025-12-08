<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { supabase } from '$lib/supabaseClient';
  import Navbar from '$lib/components/Navbar.svelte';
  import image from '../../assets/video-maker@2x.jpg';
  
  let checking = true;

  onMount(async () => {
    // Check if user is already logged in
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      // Redirect to dashboard if logged in
      goto('/dashboard');
    } else {
      checking = false;
    }
  });

  function getStarted() {
    goto('/auth/login');
  }
</script>

<style>
  .container {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem;
  }

  .hero {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 2rem;
    align-items: center;
    padding: 3rem 2rem;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border-radius: 16px;
    margin-bottom: 3rem;
    box-shadow: 0 20px 60px rgba(102, 126, 234, 0.3);
  }

  .hero-content {
    text-align: left;
  }

  .hero-content h1 {
    font-size: 2.5rem;
    font-weight: bold;
    margin-bottom: 1rem;
    line-height: 1.2;
  }

  .hero-content p {
    font-size: 1.1rem;
    opacity: 0.95;
    margin-bottom: 2rem;
    line-height: 1.6;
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

  .cta-button {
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

  .cta-button:hover {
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

  .loading-state {
    display: flex;
    justify-content: center;
    align-items: center;
    min-height: 100vh;
  }

  .spinner {
    display: inline-block;
    width: 40px;
    height: 40px;
    border: 4px solid #e5e7eb;
    border-radius: 50%;
    border-top-color: #667eea;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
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

    .cta-button,
    .secondary-button {
      width: 100%;
      justify-content: center;
    }

    .features-grid {
      grid-template-columns: 1fr;
    }
  }
</style>

{#if checking}
  <div class="loading-state">
    <div class="spinner"></div>
  </div>
{:else}
  <Navbar />

  <div class="container">
    <!-- Hero Section -->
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
          <button class="cta-button" on:click={getStarted}>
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

    <!-- Features Section -->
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

    <!-- Stats Section -->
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
  </div>
{/if}
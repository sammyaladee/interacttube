<!-- src/routes/auth/callback/+page.svelte -->
<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { supabase } from '$lib/supabaseClient';

  let status = 'Processing authentication...';

  onMount(async () => {
    try {
      // Get the code from URL hash or query params
      const hashParams = new URLSearchParams(window.location.hash.substring(1));
      const queryParams = new URLSearchParams(window.location.search);
      
      const accessToken = hashParams.get('access_token') || queryParams.get('access_token');
      const refreshToken = hashParams.get('refresh_token') || queryParams.get('refresh_token');

      if (accessToken && refreshToken) {
        // Store tokens in cookies
        document.cookie = `sb-access-token=${accessToken}; path=/; max-age=3600; SameSite=Lax`;
        document.cookie = `sb-refresh-token=${refreshToken}; path=/; max-age=2592000; SameSite=Lax`;

        status = 'Authentication successful! Redirecting...';
        
        // Small delay to show success message
        setTimeout(() => {
          goto('/');
        }, 1000);
      } else {
        // Try to get session from Supabase
        const { data: { session }, error } = await supabase.auth.getSession();
        
        if (error) throw error;
        
        if (session) {
          document.cookie = `sb-access-token=${session.access_token}; path=/; max-age=3600; SameSite=Lax`;
          document.cookie = `sb-refresh-token=${session.refresh_token}; path=/; max-age=2592000; SameSite=Lax`;
          
          status = 'Authentication successful! Redirecting...';
          setTimeout(() => {
            goto('/');
          }, 1000);
        } else {
          throw new Error('No session found');
        }
      }
    } catch (error) {
      console.error('Auth callback error:', error);
      status = 'Authentication failed. Redirecting to login...';
      setTimeout(() => {
        goto('/auth/login');
      }, 2000);
    }
  });
</script>

<style>
  .container {
    min-height: 100vh;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  }

  .card {
    background: white;
    padding: 3rem;
    border-radius: 1rem;
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
    text-align: center;
    max-width: 400px;
  }

  .spinner {
    width: 50px;
    height: 50px;
    border: 4px solid #e5e7eb;
    border-top-color: #667eea;
    border-radius: 50%;
    animation: spin 1s linear infinite;
    margin: 0 auto 1.5rem;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  h2 {
    color: #1f2937;
    margin-bottom: 0.5rem;
  }

  p {
    color: #6b7280;
  }
</style>

<div class="container">
  <div class="card">
    <div class="spinner"></div>
    <h2>{status}</h2>
    <p>Please wait...</p>
  </div>
</div>
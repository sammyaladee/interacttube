<!-- src/lib/components/Navbar.svelte -->
<script lang="ts">
  import { user } from '$lib/supabaseClient';
  import { supabase } from '$lib/supabaseClient';
  import { goto } from '$app/navigation';

  let showDropdown = false;

  async function handleLogout() {
    await supabase.auth.signOut();
    
    // Clear cookies
    document.cookie = 'sb-access-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'sb-refresh-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    
    goto('/auth/login');
  }

  function toggleDropdown() {
    showDropdown = !showDropdown;
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.user-menu')) {
      showDropdown = false;
    }
  }
</script>

<svelte:window on:click={handleClickOutside} />

<style>
  nav {
    background: white;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    padding: 1rem 2rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
  }

  .logo {
    font-size: 1.5rem;
    font-weight: bold;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
  }

  .auth-links {
    display: flex;
    gap: 1rem;
    align-items: center;
  }

  .auth-link {
    padding: 0.5rem 1.25rem;
    text-decoration: none;
    border-radius: 0.5rem;
    font-weight: 500;
    font-size: 0.875rem;
    transition: all 0.2s;
  }

  .auth-link.login {
    color: #667eea;
    background: transparent;
    border: 1px solid #667eea;
  }

  .auth-link.login:hover {
    background: #f3f4f6;
  }

  .auth-link.signup {
    color: white;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border: none;
  }

  .auth-link.signup:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
  }

  .user-menu {
    position: relative;
  }

  .user-button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 1rem;
    background: #f3f4f6;
    border: none;
    border-radius: 0.5rem;
    cursor: pointer;
    transition: all 0.2s;
  }

  .user-button:hover {
    background: #e5e7eb;
  }

  .user-avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: 600;
    font-size: 0.875rem;
  }

  .user-email {
    color: #374151;
    font-size: 0.875rem;
    font-weight: 500;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 0.5rem);
    right: 0;
    background: white;
    border-radius: 0.5rem;
    box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);
    min-width: 200px;
    overflow: hidden;
    z-index: 100;
  }

  .dropdown-item {
    padding: 0.75rem 1rem;
    cursor: pointer;
    transition: background 0.2s;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    color: #374151;
    font-size: 0.875rem;
  }

  .dropdown-item:hover {
    background: #f3f4f6;
  }

  .dropdown-item.danger {
    color: #dc2626;
  }

  .dropdown-item.danger:hover {
    background: #fee2e2;
  }
</style>

<nav>
  <div class="logo">🎬 INTERACTTUBE</div>

  {#if $user}
    <div class="user-menu">
      <button class="user-button" on:click={toggleDropdown}>
        <div class="user-avatar">
          {$user.email?.charAt(0).toUpperCase()}
        </div>
        <span class="user-email">{$user.email}</span>
      </button>

      {#if showDropdown}
        <div class="dropdown">
          <div class="dropdown-item">
            <span>👤</span>
            <span>Profile</span>
          </div>
          <div class="dropdown-item">
            <span>⚙️</span>
            <span>Settings</span>
          </div>
          <div class="dropdown-item danger" on:click={handleLogout}>
            <span>🚪</span>
            <span>Logout</span>
          </div>
        </div>
      {/if}
    </div>
  {:else}
    <div class="auth-links">
      <a href="/auth/login" class="auth-link login">Login</a>
      <a href="/auth/signup" class="auth-link signup">Sign Up</a>
    </div>
  {/if}
</nav>
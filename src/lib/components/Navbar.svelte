<!-- src/lib/components/Navbar.svelte -->
<script lang="ts">
  import { user } from '$lib/supabaseClient';
  import { supabase } from '$lib/supabaseClient';
  import { goto } from '$app/navigation';

  let showDropdown = false;
  let showMobileMenu = false;

  async function handleLogout() {
    await supabase.auth.signOut();
    
    // Clear cookies
    document.cookie = 'sb-access-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    document.cookie = 'sb-refresh-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    
    showMobileMenu = false;
    goto('/auth/login');
  }

  function toggleDropdown() {
    showDropdown = !showDropdown;
  }

  function toggleMobileMenu() {
    showMobileMenu = !showMobileMenu;
  }

  function closeMobileMenu() {
    showMobileMenu = false;
  }

  // Close dropdown when clicking outside
  function handleClickOutside(event: MouseEvent) {
    const target = event.target as HTMLElement;
    if (!target.closest('.user-menu') && !target.closest('.mobile-menu-button')) {
      showDropdown = false;
      if (!target.closest('.mobile-menu')) {
        showMobileMenu = false;
      }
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
    position: relative;
  }

  .logo {
    font-size: 1.5rem;
    font-weight: bold;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    z-index: 101;
  }

  .desktop-nav {
    display: flex;
    gap: 1rem;
    align-items: center;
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
    white-space: nowrap;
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

  /* Mobile Menu */
  .mobile-menu-button {
    display: none;
    background: none;
    border: none;
    font-size: 1.5rem;
    cursor: pointer;
    padding: 0.5rem;
    color: #374151;
    z-index: 101;
  }

  .mobile-menu {
    position: fixed;
    top: 0;
    right: 0;
    width: 280px;
    height: 100vh;
    background: white;
    box-shadow: -4px 0 20px rgba(0, 0, 0, 0.2);
    transform: translateX(100%);
    transition: transform 0.3s ease-in-out;
    z-index: 100;
    padding: 5rem 2rem 2rem;
    overflow-y: auto;
  }

  .mobile-menu.open {
    transform: translateX(0);
  }

  .mobile-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0, 0, 0, 0.5);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.3s ease-in-out;
    z-index: 99;
  }

  .mobile-overlay.open {
    opacity: 1;
    pointer-events: auto;
  }

  .mobile-menu-content {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .mobile-user-info {
    padding: 1rem;
    background: #f3f4f6;
    border-radius: 0.5rem;
    margin-bottom: 1rem;
  }

  .mobile-user-avatar {
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    display: flex;
    align-items: center;
    justify-content: center;
    color: white;
    font-weight: 600;
    font-size: 1.25rem;
    margin-bottom: 0.5rem;
  }

  .mobile-user-email {
    color: #374151;
    font-size: 0.875rem;
    font-weight: 500;
    word-break: break-all;
  }

  .mobile-menu-item {
    padding: 1rem;
    text-decoration: none;
    color: #374151;
    font-weight: 500;
    border-radius: 0.5rem;
    transition: background 0.2s;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 1rem;
  }

  .mobile-menu-item:hover {
    background: #f3f4f6;
  }

  .mobile-auth-link {
    padding: 1rem;
    text-decoration: none;
    border-radius: 0.5rem;
    font-weight: 500;
    font-size: 1rem;
    transition: all 0.2s;
    text-align: center;
    display: block;
  }

  .mobile-auth-link.login {
    color: #667eea;
    background: transparent;
    border: 1px solid #667eea;
  }

  .mobile-auth-link.signup {
    color: white;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    border: none;
  }

  .mobile-logout {
    padding: 1rem;
    background: #fee2e2;
    color: #dc2626;
    border: none;
    border-radius: 0.5rem;
    font-weight: 500;
    cursor: pointer;
    width: 100%;
    text-align: left;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    font-size: 1rem;
    margin-top: auto;
  }

  @media (max-width: 768px) {
    nav {
      padding: 1rem 1.5rem;
    }

    .logo {
      font-size: 1.25rem;
    }

    .desktop-nav {
      display: none;
    }

    .mobile-menu-button {
      display: block;
    }

    .user-email {
      display: none;
    }

    .user-button {
      padding: 0.5rem;
    }
  }

  @media (max-width: 480px) {
    nav {
      padding: 1rem;
    }

    .logo {
      font-size: 1.1rem;
    }

    .mobile-menu {
      width: 100%;
    }
  }
</style>

<nav>
  <div class="logo">🎬 INTERACTTUBE</div>

  <!-- Desktop Navigation -->
  <div class="desktop-nav">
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
  </div>

  <!-- Mobile Menu Button -->
  <button class="mobile-menu-button" on:click={toggleMobileMenu}>
    {#if showMobileMenu}
      ✕
    {:else}
      ☰
    {/if}
  </button>
</nav>

<!-- Mobile Menu Overlay -->
<div class="mobile-overlay" class:open={showMobileMenu} on:click={closeMobileMenu}></div>

<!-- Mobile Menu -->
<div class="mobile-menu" class:open={showMobileMenu}>
  <div class="mobile-menu-content">
    {#if $user}
      <div class="mobile-user-info">
        <div class="mobile-user-avatar">
          {$user.email?.charAt(0).toUpperCase()}
        </div>
        <div class="mobile-user-email">{$user.email}</div>
      </div>

      <a href="/dashboard" class="mobile-menu-item" on:click={closeMobileMenu}>
        <span>📊</span>
        <span>Dashboard</span>
      </a>

      <a href="#" class="mobile-menu-item" on:click={closeMobileMenu}>
        <span>👤</span>
        <span>Profile</span>
      </a>

      <a href="#" class="mobile-menu-item" on:click={closeMobileMenu}>
        <span>⚙️</span>
        <span>Settings</span>
      </a>

      <button class="mobile-logout" on:click={handleLogout}>
        <span>🚪</span>
        <span>Logout</span>
      </button>
    {:else}
      <a href="/auth/login" class="mobile-auth-link login" on:click={closeMobileMenu}>
        Login
      </a>
      <a href="/auth/signup" class="mobile-auth-link signup" on:click={closeMobileMenu}>
        Sign Up
      </a>
    {/if}
  </div>
</div>
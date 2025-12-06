<script lang="ts">
  import { supabase } from '$lib/supabaseClient';
  import { goto } from '$app/navigation';

  let email = '';
  let password = '';

  async function signUp() {
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) alert(error.message);
    else alert('Check your email for confirmation!');
  }

  async function signIn() {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) alert(error.message);
    else goto('/create'); // redirect to video editor
  }

  async function signOut() {
    await supabase.auth.signOut();
    alert('Signed out!');
  }
</script>

<div style="max-width:400px; margin:auto; display:flex; flex-direction:column; gap:1rem;">
  <h2>Login / Signup</h2>
  <input type="email" placeholder="Email" bind:value={email} />
  <input type="password" placeholder="Password" bind:value={password} />

  <button on:click={signIn}>Login</button>
  <button on:click={signUp}>Sign Up</button>
  <button on:click={signOut}>Sign Out</button>
</div>

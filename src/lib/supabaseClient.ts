// src/lib/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';
import { writable } from 'svelte/store';
import { browser } from '$app/environment';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

// Only create client if we have valid credentials
export const supabase = (supabaseUrl && supabaseAnonKey) 
  ? createClient(supabaseUrl, supabaseAnonKey)
  : null as any;

// Store for user session
export const user = writable<any>(null);
export const isLoading = writable(true);

// Only run auth logic in browser with valid client
if (browser && supabase) {
  // Initialize auth state
  supabase.auth.getSession().then(({ data: { session } }) => {
    user.set(session?.user ?? null);
    isLoading.set(false);
  });

  // Listen for auth changes
  supabase.auth.onAuthStateChange((event, session) => {
    user.set(session?.user ?? null);
    isLoading.set(false);
  });
} else if (browser) {
  isLoading.set(false);
}
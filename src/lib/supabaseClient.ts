// src/lib/supabaseClient.ts
import { createClient } from '@supabase/supabase-js';
import { writable } from 'svelte/store';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || '';
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

// Store for user session
export const user = writable<any>(null);
export const isLoading = writable(true);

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
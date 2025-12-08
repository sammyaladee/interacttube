// src/hooks.server.ts
import { createClient } from '@supabase/supabase-js';
import { redirect, type Handle } from '@sveltejs/kit';

const supabaseUrl = process.env.SUPABASE_URL || '';
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const handle: Handle = async ({ event, resolve }) => {
  // Create a Supabase client for server-side
  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });

  // Get the session from cookies
  const accessToken = event.cookies.get('sb-access-token');
  const refreshToken = event.cookies.get('sb-refresh-token');

  if (accessToken && refreshToken) {
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    
    if (!error && user) {
      event.locals.user = user;
    }
  }

  // Public routes that don't require authentication
  const publicRoutes = ['/auth/login', '/auth/signup', '/auth/callback'];
  const isPublicRoute = publicRoutes.some(route => event.url.pathname.startsWith(route));

  // Redirect to login if not authenticated and trying to access protected route
  if (!event.locals.user && !isPublicRoute && !event.url.pathname.startsWith('/api/auth')) {
    throw redirect(303, '/auth/login');
  }

  // Redirect to home if authenticated and trying to access auth pages
  if (event.locals.user && (event.url.pathname === '/auth/login' || event.url.pathname === '/auth/signup')) {
    throw redirect(303, '/');
  }

  return resolve(event);
};
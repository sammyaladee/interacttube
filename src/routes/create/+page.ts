import type { PageLoad } from './$types';
import { supabase } from '$lib/supabaseClient';

export const load: PageLoad = async ({ url }) => {
  const { data: { user }, error } = await supabase.auth.getUser();

  if (!user) {
    // Redirect to login if user is not authenticated
    return {
      status: 302,
      redirect: '/login'
    };
  }

  return {}; // user is logged in, allow page to load
};

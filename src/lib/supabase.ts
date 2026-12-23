import 'react-native-url-polyfill/auto';
import { createClient, SupabaseClient } from '@supabase/supabase-js';

/**
 * Public app credentials, set in .env as EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY.
 * The anon key is safe to ship in the app: row-level security (supabase/migrations) only lets it
 * read visible listings. The service-role key belongs to the scraper only. Never put it here.
 */
// Accept the URL with or without a pasted /rest/v1/ suffix.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/(rest\/v1\/?)?$/, '');
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();

export const supabase: SupabaseClient | null =
  url && anonKey ? createClient(url, anonKey, { auth: { persistSession: false } }) : null;
// The sign-in step switches persistSession on with secure storage.

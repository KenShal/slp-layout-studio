// Shared-editing settings. Both values are PUBLIC by design (they ship to every browser);
// all protection comes from the Row Level Security rules in supabase/schema.sql + 02_private_helpers.sql.
// Leave them empty to run the app in local-only mode (work saved in the browser).
export const SUPABASE_URL = 'https://evyuxvpbbkxycsygyktj.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImV2eXV4dnBiYmt4eWNzeWd5a3RqIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyODYzNDgsImV4cCI6MjExMTg2MjM0OH0.iSis7Qj2TGFJJWzB0Yg-gJ_3vmxGmxiB4esZjlD3OCQ';

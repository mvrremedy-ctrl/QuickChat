# QuickChat

A responsive messaging app for the web and Android, built with Supabase and a Gemini-powered assistant called QuickBot.

**Tagline:** Connect. Chat. Stay close.

## Current features

- Responsive dark-purple chat interface with four selectable themes.
- Email/password sign-up and sign-in through Supabase Auth.
- Skip sign-in preview mode (preview only; real chats require an account).
- User profiles and username-based direct conversations.
- Private message storage and real-time delivery through Supabase.
- QuickBot AI chat through a server-side Supabase Edge Function.
- Progressive Web App manifest, service worker, and app icon.

## Backend setup

The browser configuration in `supabase-config.js` contains only the Supabase project URL and public publishable key. Never put a Gemini key, Supabase service-role key, or other server secret in browser code or GitHub.

1. Create a Supabase project and set the project URL and publishable key in `supabase-config.js`.
2. In Supabase SQL Editor, run `supabase/schema.sql`, then run `supabase/chat-policies.sql`.
3. In Supabase Dashboard → Edge Functions → Secrets, set `GEMINI_API_KEY` to your Gemini API key. Do not share or commit this value.
4. Install the Supabase CLI, authenticate, link this project, and deploy the function:

   ```sh
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase functions deploy quickbot
   ```

   The project ref is the ID shown in the Supabase project URL. The function config disables gateway JWT verification because the function validates the caller's bearer token itself against Supabase Auth. Requests without a valid signed-in session are still rejected by the function.

5. Sign in to QuickChat and send a message to QuickBot. If it fails, check the function logs in Supabase Dashboard → Edge Functions → quickbot → Logs.

The Edge Function uses the server-provided `SUPABASE_URL` and `SUPABASE_ANON_KEY` (or `SUPABASE_PUBLISHABLE_KEY`) environment value plus the `GEMINI_API_KEY` secret. Never add a service-role key.

## Run locally

Serve the repository over localhost or HTTPS. Opening the HTML file directly may prevent Supabase auth redirects and service-worker features from working.

## Known limitations

- Profile editing, profile photos, notification preferences, and privacy controls are not implemented yet.
- Username lookup currently requires an exact username; it is not a live global search.
- QuickBot requires a deployed Supabase Edge Function and a valid Gemini API key with available quota.
- GitHub Pages deploys the frontend only. It does not deploy Supabase database changes or Edge Functions.

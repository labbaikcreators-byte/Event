Grand Reunion 2027 — Live Deployment Guide
==========================================

1. Extract this ZIP folder.
2. Upload the folder to a new GitHub repository (or deploy directly via Vercel CLI: `npx vercel`).
3. In Vercel -> Project Settings -> Environment Variables, add:
   Name:  BREVO_API_KEY
   Value: (Your Brevo API Key)
4. Redeploy once so the API key takes effect.
5. Make sure you created your Admin user in Supabase -> Authentication -> Users, and added Storage policies on `event-media` bucket.

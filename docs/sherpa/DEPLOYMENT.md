# SHErpa deployment

- Local / develop first: `EXPO_PUBLIC_APP_ENV=development` and developer Supabase.
- Preview follows a push to `develop` when asked.
- Staging and production stay behind the release gate.
- Do not deploy the owned AWS host from this repo; its source is not here.
- Production OTA is manual and out of scope for this pass.

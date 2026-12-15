# Deploy to Production

## Goal
Deploy the SISU web application to the Coolify production environment at `xtrisisu.com`.

## When to Run
- After merging features to `main` branch
- For urgent hotfixes

## Prerequisites
- All changes committed and pushed to `main`
- Local build passes (`npm run build`)
- Coolify application `sisu-frontend` connected to the GitHub repository
- Production domain configured as `xtrisisu.com`

## Execution Steps
1. Commit changes:
   ```bash
   git add -A && git commit -m "description"
   ```

2. Push to GitHub:
   ```bash
   git push origin main
   ```

3. Trigger the `sisu-frontend` deployment in Coolify from the `main` branch
4. Wait for the deployment to finish and confirm the running image uses the expected commit

## Verification
- Check Coolify for the deployment status and logs
- Test `https://xtrisisu.com` after the deployment completes
- Verify critical flows: course selection, score display, chart rendering

## Rollback
If issues found in production:
```bash
# Revert to previous commit
git revert HEAD
git push origin main
```

## Edge Cases
- **Build fails**: Check Coolify build logs, usually TypeScript or dependency issues
- **API 500 errors**: Check Supabase connection and environment variables in Coolify

## Coolify specifics (2026-12)

- Coolify URL: `https://coolify.xtri.online`
- Application: `sisu-frontend` (repository `x-tri/sisu2025`, branch `main`, base directory `web`)
- Production is deployed from `main`. After pushing, open the application in Coolify and trigger **Redeploy**; wait for the deployment log to show `Finished`.
- The Coolify session is normally authenticated in the user's browser. There is no stored Coolify API token in the repo; if the session expires, the user must sign in again.
- Verify the deployed commit and the live API after deploy, e.g. `curl -s https://xtrisisu.com/api/stats | jq '.totals, .trending'`.
- Deploying web/API does **not** update installed iOS/Android apps. For client-visible changes, follow `directives/ios_app_store_release.md` (iOS) and build/upload Android separately.

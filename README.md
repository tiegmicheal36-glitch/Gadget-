# Tieg Gadget Store

A React and TypeScript gadget storefront frontend.

## Development

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
```

The build writes the compiled site to the repository root for GitHub Pages' `main`-branch publishing source. Commit the generated `index.html` and `assets/` after changing the app.

The app uses `https://gadget-backend-1-production-7a45f8d5.up.railway.app` by default. To build for a different API, set `VITE_API_URL` to its base URL before running the build. The backend's `FRONTEND_ORIGIN` must include the published site URL so browser requests are allowed and password-reset links return to the site.

New accounts are created after the customer enters the 6-digit email verification code. The backend must have `SL_API_KEY` and `SL_FROM` configured to send verification emails.

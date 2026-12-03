# ASHielder forensic workstation

The React workstation consumes the ASHielder FastAPI backend. With Node.js 24 installed, use `npm ci` to install dependencies, `npm run dev` for development, and `npm run build` for static assets. Start the backend before using sign-in or case features.

`npm test` executes the frontend's test groups. `npm run lint` checks all TypeScript. The browser smoke test and PostgreSQL deployment instructions are in the backend README.

GitHub Actions checks the npm lockfile, TypeScript, tests, and production build on pull requests to `main`. Vercel uses the same npm install and build commands. For a separately hosted API, set `VITE_API_BASE_URL` to its public HTTPS origin in the Vercel environment for that deployment. Allow the exact workstation origin in the backend CORS settings. Enable `VITE_GMAIL_PILOT` for deployments with Gmail OAuth configured on the API.

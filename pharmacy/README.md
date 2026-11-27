# Wereb Pharmacy

The application has a React/Vite client in `pharmacy/` and an Express/Mongoose
API in `backend/`. MongoDB credentials and JWT secrets belong only in backend
environment files. The frontend receives only a public API URL through
`VITE_API_URL`.

## Hosted website

1. Configure the hosted backend from `backend/.env.production.example`. Set
   `MONGO_URI` to the Atlas connection string, replace `JWT_SECRET` with a
   strong random value, and set `CORS_ORIGINS` to the deployed website origin.
2. Set `VITE_API_URL` to the deployed backend API URL, using
   `pharmacy/.env.production.example` as a template.
3. From `pharmacy/`, run:

   ```powershell
   npm install
   npm run build
   ```

4. Deploy `pharmacy/dist/` as the website and deploy `backend/` as the API.
   The mobile browser communicates with Atlas only through that API.

## Deploy frontend and API on Vercel

Create two Vercel projects from this repository, one for each workspace folder.
Keep the API and frontend secrets out of Git; enter the backend values directly
in the Vercel project settings.

1. Create the backend project with **Root Directory** `backend`. Vercel detects
   the Express app in `server.js`. Add these Production Environment Variables:
   `MONGO_URI`, `JWT_SECRET`, and `CORS_ORIGINS`. `MONGO_URI` must be the full
   Atlas connection URI, and `JWT_SECRET` must be a long random secret.
   `CORS_ORIGINS` must contain the exact frontend origin (no trailing slash).
   `ADMIN_EMAIL` and `ADMIN_PASSWORD` are only needed for initial admin
   registration. Configure MongoDB Atlas network access for the Vercel
   function's egress.
2. Deploy the backend and check `https://your-backend.vercel.app/healthz`; it
   should return `{"status":"ok"}` after MongoDB is reachable.
   A `503` from `/healthz` or `/api/users/login` means the backend could not
   connect to MongoDB; check that `MONGO_URI` is set in the backend project's
   **Production** environment, then inspect Vercel Function Logs for the
   connection error. Also verify the Atlas database user, password/URI encoding,
   database name, and Atlas Network Access rules. Never put these credentials
   in frontend variables or source files.
3. Create the frontend project with **Root Directory** `pharmacy`. Vercel
   detects Vite; set `VITE_API_URL` to
   `https://your-backend.vercel.app/api` in the frontend project's Production
   Environment Variables, then deploy.
4. After the backend environment is configured, create the first hosted
   administrator once using `POST /api/users/admin/register`. Remove
   `ADMIN_EMAIL` and `ADMIN_PASSWORD` from the backend project's environment
   variables and redeploy after registration; then sign in through the frontend.

The frontend project includes an SPA rewrite for client-side routes. If you
change either project's production domain, update the corresponding
`CORS_ORIGINS` or `VITE_API_URL` value and redeploy. Never put MongoDB
credentials, JWT secrets, or admin passwords in `VITE_*` variables.

## Local web development

The local API defaults to port `7000`. From separate terminals, run:

```powershell
Push-Location backend
npm run server
Pop-Location
Push-Location pharmacy
npm run dev
Pop-Location
```

The Vite development client defaults to `http://localhost:7000/api`. The
desktop build uses its separate local API on port `5001`.

## Windows desktop build

The desktop requires MongoDB Community Server installed and running as the
`MongoDB` Windows service. Back up any existing pharmacy database before
installing. The installer requests administrator permission, enables the `rs0`
replica-set configuration, backs up the MongoDB configuration before editing
it, and restarts the service if configuration changes are required.

From `pharmacy/`:

```powershell
npm ci
npm install --prefix ..\backend
npm run desktop:dev
npm run dist:win
```

Set `VITE_CLOUD_API_URL` in `pharmacy/.env.desktop` to the hosted API URL ending
in `/api` before building. It can also be entered on the desktop sign-in page.
The hosted backend must be configured from `backend/.env.production.example`
with Atlas credentials, a unique `JWT_SECRET`, and `ADMIN_EMAIL` /
`ADMIN_PASSWORD`. Create the first cloud administrator once by posting to
`/api/users/admin/register`; this endpoint is disabled after an admin exists.

The Windows installer is written to `pharmacy/release-0.0.6/`. The build checks
that every backend production dependency resolves before packaging. Electron runs the
existing Express API on `127.0.0.1:5001`, serves the production Vite build, and
uses context isolation, a sandboxed renderer, disabled Node integration, and a
limited preload bridge. The installer includes the backend's installed runtime
dependencies so the bundled Express API can start. Rebuild the installer after
changing backend dependencies. The desktop database defaults to
`mongodb://127.0.0.1:27017/pharmacy_management`.

On each desktop, an administrator must sign in online once to provision the
local account, register that device for cloud sync, and grant 72-hour offline
authorization to matching local accounts. Each seller who needs offline access
must also sign in online on that desktop once. Local authorization expires
after 72 hours and requires another hosted sign-in to renew. The desktop sync
worker retries pending sales, inventory, and expense operations, stores device
credentials using Windows secure storage, and reports conflicts in Settings.
Cloud stock and price are checked before accepting an offline sale; conflicts
are not silently forced. A disconnected device can revoke its own sync
registration from Settings, but there is not yet a remote admin screen for
revoking a lost device.

For an existing local database, reconcile its medicine catalog with the cloud
catalog before offline selling. Sync matches by shared medicine ID, legacy ID,
or exact medicine name, generic name, batch, strength, manufacturer, and unit.
Unmatched old local records remain local and can result in a visible sync
conflict if sold. Never copy MongoDB collections directly between databases.

## Verification and limitations

Run the unit tests and production builds from the repository root:

```powershell
Push-Location backend
npm test
Pop-Location
Push-Location pharmacy
npm run build
npm run build:desktop
npm run lint
Pop-Location
```

The transaction integration tests are opt-in. Point `MONGODB_TEST_URI` at a
local MongoDB replica set; tests create a random database and drop only that
database when finished:

```powershell
$env:MONGODB_TEST_URI = "mongodb://127.0.0.1:27017/?replicaSet=rs0"
Push-Location backend
npm test
Pop-Location
Remove-Item Env:\MONGODB_TEST_URI
```

The integration tests cover local sale/outbox persistence, retry and idempotent
cloud handlers, and worker behavior against a local fake API. They do not
replace a staging test with separate local and Atlas databases. No hosted API
domain or rotated Atlas credential is configured in this repository, so live
Atlas synchronization and multi-device conflict behavior remain unverified.
The installer has been built but not run against the installed MongoDB service.
Run a staging test before relying on the application for production inventory.

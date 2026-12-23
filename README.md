# Account Management App

A **React and TypeScript** dashboard for registration, sign-in, profile editing and password changes. An **Express API** saves account data in **MongoDB**. If a save fails, the form stays open and keeps the entered values so the user can correct them.

**[Open the live demo](https://account-management-ivan.onrender.com/)** and select **Try demo**. Edit the sample name, save and refresh to see the change. Each browser gets a separate profile that expires after 30 minutes. Use fictional data only. The server may take a minute to wake up after inactivity.

| Sign in | Edit a profile |
| :---: | :---: |
| ![Sign-in form with login and password fields](docs/images/sign-in.jpg) | ![Profile editor with the current first and last names](docs/images/edit-profile.jpg) |

## My contribution

I combined the client and server from a course project in one repository and separated the CORS configuration. With AI assistance, I replaced stored Basic Auth credentials with server-side sessions, connected form errors to API responses and added tests for account access and session changes.

The **React** client uses Redux Toolkit for the profile and session state. The **Express** API uses Joi for request validation, bcrypt for passwords and Mongoose for data access. The API also supports forum posts, comments and moderation. The web interface covers account management.

## Follow a profile update

1. [EditProfile](frontend/src/components/Profile/EditProfile.tsx) opens with the current names. The [request hook](frontend/src/app/hooks.ts) blocks repeat submissions while the [API client](frontend/src/features/api/accountApi.ts) sends a credentialed `PATCH /account/user/:user` request.
2. [Express](backend/src/app.js) checks the request origin and database readiness. The [account route](backend/src/routes/userAccount.routes.js) verifies the session, checks ownership and validates the submitted fields.
3. The [service](backend/src/services/userAccount.service.js) selects the two editable fields. The [repository](backend/src/repositories/userAccount.repository.js) updates the MongoDB document and returns the saved profile.
4. React updates Redux and closes the editor after success. On failure it shows the error next to the form. Refreshing the page restores the profile through `GET /account/me`.

## Run the isolated demo locally

On macOS with Node.js and Docker Desktop, run [AccountManagement_Demo.command](AccountManagement_Demo.command) and open [the local demo](http://127.0.0.1:5180/). Choose **Try demo** to explore a fictional account. Each browser gets its own profile with a 30-minute deadline and an option to delete it immediately.

Read the [demo guide](docs/demo.md) for real MongoDB cleanup checks and the optional free hosting setup. The regular project below includes additional API routes and keeps accounts after logout.

## Run locally

Use Node.js 22.20, npm and Docker with the MongoDB 8 image. Run the commands below from the repository root in a POSIX shell. The database is temporary and listens only on the local machine.

**Terminal 1 · Database and API**

```sh
docker run --rm -d --name account-demo-mongo -p 127.0.0.1:27018:27017 mongo:8.0
cd backend
npm ci
MONGO_URI=mongodb://127.0.0.1:27018 DB_NAME=account_demo PORT=8080 \
  CLIENT_ORIGIN=http://localhost:5173 npm start
```

Wait for the server to start. [Check API readiness](http://localhost:8080/health/ready) if the client cannot connect.

**Terminal 2 · Web client**

```sh
cd frontend
npm ci
VITE_API_URL=http://localhost:8080 npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [http://localhost:5173](http://localhost:5173) using `localhost` for both the browser and the API. Choose **Switch to Sign up** and use fictional data. A new password needs at least 15 characters and must fit in 72 UTF-8 bytes.

**Try it** — edit a name, save, refresh and confirm the change. Then clear one name and try to save. The form should stay open. Sign out and refresh to confirm that the session ended.

## Verify the project

From a third terminal at the repository root, run the unit tests, frontend build and lint checks.

```sh
(cd backend && npm test -- --runInBand)
(cd frontend && npm run build && npm run lint)
```

With the local API running against the disposable database, run the HTTP checks.

```sh
(cd backend && QA_API_URL=http://127.0.0.1:8080 QA_ORIGIN=http://localhost:5173 node qa/live.mjs)
```

| Test suite | What it covers |
| --- | --- |
| [52 Jest tests for the API](backend/qa/guards.test.js) | Configuration, validation, cookie settings, session expiry, permissions, error messages and request limits |
| [16 Jest tests for the demo](backend/qa/demo-config.test.js) | Database selection, HTTPS origin, cookies and limits |
| [Demo integration checks](backend/qa/demo.mjs) | Separate browser profiles, stale tabs, session changes, reset and MongoDB TTL removal |
| [45 HTTP checks](backend/qa/live.mjs) | Registration, sign-in, password changes, persistence, forum operations and access boundaries between two users |

Stop both Node processes with **Ctrl+C**. Run `docker stop account-demo-mongo` to remove the temporary database and its demo data.

## Scope and configuration

In the regular app, one session per account lasts up to eight hours. Signing in on a second device ends the previous session. Rate limits are local to one API process. The development setup uses loopback HTTP. A deployed instance requires HTTPS and a separate deployment review.

See the [API and environment guide](docs/api.md) for request examples, permissions and administrative setup, or the [client guide](frontend/README.md) for UI state and error handling.

# API and environment guide

[Local setup](../README.md#run-locally) · [Account routes](../backend/src/routes/userAccount.routes.js) · [Forum routes](../backend/src/routes/post.routes.js)

## Configuration

Use process environment variables or copy [backend/.env.example](../backend/.env.example) to `backend/.env` and [frontend/.env.example](../frontend/.env.example) to `frontend/.env`. Keep any existing local files. The examples have blank values. Set the database explicitly before starting the API.

| Variable | Used by | Local setting |
| --- | --- | --- |
| `MONGO_URI` | API | Required. The Docker example uses `mongodb://127.0.0.1:27018`. |
| `DB_NAME` | API | Use `account_demo` for the temporary container. The compatibility default is `java61`. |
| `HOST` and `PORT` | API | Defaults are `127.0.0.1` and `8080`. |
| `CLIENT_ORIGIN` | API | Exact browser origin, normally `http://localhost:5173`, without a trailing slash. |
| `VITE_API_URL` | Client | Public API base URL, normally `http://localhost:8080`. Restart Vite after changes. |
| `NODE_ENV` | API | Use `production` only with an HTTPS client origin. |

The API connects to MongoDB and pings it before listening. `GET /health/ready` reports readiness. If the connection fails at startup, the process exits with a nonzero status. A running instance returns 503 while disconnected.

## Account requests

The browser client uses `credentials: 'include'`. Writes require the configured Origin and the header `X-Requested-With: XMLHttpRequest`. Send request bodies as JSON. A new login must start with an ASCII letter or digit and use 3–48 ASCII letters, digits, dots, underscores or hyphens. The login `admin` is reserved. The name fields accept 1–80 characters after trimming.

| Method and path | Request or permission | Success |
| --- | --- | --- |
| `POST /account/register` | `login`, `password`, `firstName`, `lastName` | 201 with a profile and session cookie |
| `POST /account/login` | `login`, `password` | 200 with a profile and replacement cookie |
| `GET /account/me` | Current session | 200 with the current profile |
| `PATCH /account/user/:user` | Owner, at least one of `firstName` and `lastName` | 200 with the saved profile |
| `PATCH /account/password` | `oldPassword`, `newPassword` | 204 with a replacement cookie |
| `POST /account/logout` | Current session, if present | 204 and a cleared cookie |
| `GET /account/user/:user` | Owner or administrator | 200 with the profile |
| `DELETE /account/user/:user` | Owner or administrator | 200 with the removed profile |
| `PATCH` or `DELETE /account/user/:user/role/:role` | Administrator managing another account | 200 with the login and updated roles |

For example, the owner can send this body to `PATCH /account/user/maya.demo`.

```json
{"firstName":"Maya","lastName":"Levin"}
```

The API returns the saved profile.

```json
{"login":"maya.demo","firstName":"Maya","lastName":"Levin","roles":["USER"]}
```

Errors have a numeric `code` and a public `message`. For example, registration with an existing login returns HTTP 409.

```json
{"code":409,"message":"This login is already taken."}
```

## Sessions and permissions

MongoDB stores a hash of the session identifier and an expiration time. The browser receives an HttpOnly cookie with SameSite=Strict. HTTPS enables Secure. A new login or password change replaces the session. Changing a role invalidates the affected user's session. The API has a shared per-IP limit of 25 failed or pending registration, login and password-change requests per 15 minutes in each process.

Signed-in users can create posts and comments in their own name, like posts and search by author, tags or period. Only the author can edit a post. The author or a `MODERATOR` can delete it. An `ADMINISTRATOR` manages roles. These permissions are separate. Forum and role management are available through the API.

## Optional administrator setup

The server does not create an administrator on startup. Legacy accounts named `admin` require explicit setup before sign-in. Regular registration and the HTTP checks work without this step.

On a trusted machine, confirm the target database in `backend/.env` or the environment. The following **zsh** command runs from `backend`. It creates or resets the administrator, sets all three roles and ends the previous administrator session. The password is read without echoing it or including it in shell history.

```zsh
( read -rs 'new_password?New administrator password > ' && printf '%s' "$new_password" | node src/config/initAdmin.js --set-admin )
```

For a deployment, serve the UI and API over HTTPS on the same site. Review proxy routing and shared rate limiting before running multiple instances.

# Account Management portfolio demo

## Preview on macOS

Start Docker Desktop. With Node.js 22.20 and npm installed, double-click [AccountManagement_Demo.command](../AccountManagement_Demo.command) or run it in Terminal from the repository root.

```sh
./AccountManagement_Demo.command
```

Open [the local preview](http://127.0.0.1:5180/) using the exact address. Choose **Try demo**. Edit the name, refresh, change the sample password and sign back in. Use only fictional information and throwaway passwords. The sample details are shown inside the password form. **End demo and delete data → Delete now** removes this browser's demo immediately. Logout alone preserves the profile until its deadline.

The launcher copies source and lockfiles to a temporary folder, installs dependencies there, builds the client and runs Express on loopback. It creates a fresh MongoDB 8 container with RAM-backed data directories and an automatically assigned loopback port. It never copies local environment files. Press **Ctrl+C** in the launcher terminal to stop the preview and remove its container. If interrupted by a forced shutdown, check Docker Desktop for a leftover container with this launcher's printed name.

## Data lifecycle

- Each browser gets a random HttpOnly cookie for its own record and a separate login session cookie. The public sample credentials have no meaning outside that browser. Tabs in the same browser profile share cookies. Use a private window to try a second visitor.
- [The demo API](../backend/src/demo/accounts.js) stores a bcrypt password hash, hashes of opaque cookie values, fictional profile fields, a public instance ID and an absolute deadline in one document. Both cookies use SameSite Strict. On Render they also use Secure and a host-only prefix. A tab sends its current public ID with changes so an older tab cannot reset a newer demo.
- The API rejects expired records, even if the database has not yet deleted them. Editing, logging in and changing passwords never extend the 30-minute lifetime. MongoDB removes the entire document using an [absolute TTL index](https://www.mongodb.com/docs/manual/core/index-ttl/). Physical removal can lag behind expiry. It does not depend on a running web server or a scheduled job.
- Reset deletes the current record even after logout. Closing a tab or clearing cookies does not trigger deletion. Anyone with access to the same browser profile can resume the sample until reset or expiry. Treat the demo as disposable.
- Only the demo account routes and readiness endpoint are mounted alongside the built UI. No forum, role assignment, admin bootstrap or regular account collection is part of the demo server. The normal API keeps its existing behavior.
- Request budgets apply to a single process. Password operations have per-IP and process-wide limits, including successful requests. At most three such operations run concurrently. Check proxy behavior before scaling or changing hosts.

## Verify against real MongoDB

```sh
./AccountManagement_Demo.command --check
```

This uses a separate temporary database. [The integration test](../backend/qa/demo.mjs) simulates two visitors using the same login, changes a password, resumes a session, rejects stale writes and verifies that reset only deletes the intended record. It moves one test record past its deadline, checks immediate denial, then waits up to 85 seconds for actual MongoDB deletion. A delay longer than the test window can occur under load. The launcher removes its own temporary database on exit.

After installing dependencies in the two project directories, use the [usual checks](../README.md#verify-the-project) for the full app. The [additional configuration tests](../backend/qa/demo-config.test.js) run with Jest.

## Optional deployment on Render Free and MongoDB Atlas Free

No cloud credentials are required for the local launch. The [Blueprint](../render.yaml) defines one free Node web service with automatic deploys disabled. The UI and API share one HTTPS origin. No persistent disk or additional scheduler is required.

1. Use an isolated Atlas project and a [Free cluster](https://www.mongodb.com/docs/atlas/reference/free-shared-limitations/) with no real data and no backup snapshots. Create a dedicated database user with only the built-in readWrite role for `account_portfolio_demo` on that cluster. Keep the password in a password manager. Never reuse a normal application database or account.
2. After approval to publish, push the reviewed source. Create a Render Blueprint from this repository, choose the free plan and verify the region and spending settings. Supply `DEMO_MONGO_URI` privately in Render using the Atlas connection template. Insert the exact database name after the host, URL-encode credentials and keep TLS enabled. Never put the URI in a Git file, frontend variable, chat or build log.
3. Allow only the service's [outbound network ranges](https://render.com/docs/outbound-ip-addresses) in the Atlas project. These ranges are shared with other services in the region. Keep database authentication mandatory. If the first deploy starts before the allowlist is ready it will fail closed. Retry after adding the ranges.
4. Render supplies the port and HTTPS origin. [The server](../backend/src/demo/server.js) refuses to start if the dedicated database or TTL index is unavailable. Use the assigned onrender.com address. Revisit origin checks and proxy settings before adding a custom domain.
5. Check `/health/ready` and the complete demo from two isolated browser profiles. Confirm secure cookies, separation, reset and automatic deletion in the hosted database before linking the demo from a CV. If retiring the demo, disable the service and revoke its Atlas credentials and network entries.

[Free Render services](https://render.com/docs/free) sleep after 15 idle minutes and may need about a minute to wake up. The free quotas are shared across a workspace. Do not add any paid resources or artificial traffic to keep this service awake. Review free-tier availability again before publishing.

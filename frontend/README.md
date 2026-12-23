# Account dashboard

This is the React and TypeScript client for [Account Management App](../README.md). Start the API and MongoDB first using the [local setup](../README.md#run-locally).

## Where to start reading

| File | Responsibility |
| --- | --- |
| [main.tsx](src/main.tsx) | Removes the legacy browser state and starts the session check before rendering. |
| [App.tsx](src/App.tsx) | Routes guests to sign-in and authenticated users to their profile. Offers a retry if the API is unavailable. |
| [accountApi.ts](src/features/api/accountApi.ts) | Sends credentialed requests, handles HTTP errors and checks the profile response. |
| [userSlice.ts](src/features/user/userSlice.ts) | Keeps the session status and the public fields of the current profile in Redux. |
| [hooks.ts](src/app/hooks.ts) | Prevents duplicate submissions and handles an expired session. |
| [validation.ts](src/utils/validation.ts) | Checks logins, names and the character and byte limits on new passwords. |

## Form behavior

- **Sign in** supports Enter. Registration shows the error if the login is already taken.
- **Edit profile** starts with the current first and last names. Saving updates the view only after a successful response. Canceling keeps the existing profile.
- **Change password** checks the confirmation locally. If the current password is wrong, the server returns 400 and the editor remains open.
- **Logout** calls the API before clearing the profile. Reloading the page checks the server for an active session.

The browser sends the HttpOnly cookie automatically. Passwords stay out of Redux actions and persistent browser storage. The standard build uses the public API base URL in [.env.example](.env.example).

## Portfolio demo

Run `npm run build:demo` from this directory. This sets `VITE_DEMO=true` for the Vite build and writes `dist-demo/` for the dedicated demo server. The client uses same-origin API calls and ignores `VITE_API_URL` in this mode. Use the demo server to serve these files and provide the API.

1. Click **Try demo** to create a fictional Alex Morgan account, or use **Create a test account instead** with fictional details.
2. Edit a name and refresh the page. To test **Change password**, expand **Sample login and original password**. Use a throwaway password only.
3. Log out, then resume the sample account or enter your test credentials. The original 30-minute limit still applies. Only this browser can resume the demo.
4. Choose **End demo and delete data** and confirm with **Delete now**. This also works after logout. Otherwise, the server expires the record automatically.

The API sets the deadline in `X-Demo-Expires-At`. React clears the displayed profile and forms at expiry. The server enforces the deadline independently.

## Verification

From this directory, run `npm run build` for TypeScript checks and a production build, and `npm run lint` for ESLint. The integration checks in [backend/qa](../backend/qa/live.mjs) exercise HTTP endpoints. They do not render the React components.

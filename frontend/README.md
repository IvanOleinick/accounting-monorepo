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

The browser sends the HttpOnly cookie automatically. Passwords stay out of Redux actions and persistent browser storage. The only client setting is the public API base URL in [.env.example](.env.example).

From this directory, run `npm run build` for TypeScript checks and a production build, and `npm run lint` for ESLint. The integration checks in [backend/qa](../backend/qa/live.mjs) exercise HTTP endpoints. They do not render the React components.

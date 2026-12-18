# MocoStore (React + Firebase RTDB)

MocoStore is a **React (Vite + JavaScript + React Router)** single-page application powered by **Firebase Authentication** and **Firebase Realtime Database**, configured for SPA deployment with Vercel ([vercel.json](./vercel.json)).

## Project Structure

- `src/`, `public/`, `index.html`, `package.json`, `vite.config.js` — Vite + React + JavaScript SPA (`react-router-dom` + `firebase`)
- `vercel.json` — SPA rewrites, legacy `.html` redirects, and security/cache headers
- `dist/` — Production React build output
- `database.rules.json` — Firebase Realtime Database security rules

## Running Locally

### Development server
```bash
npm install
npm run dev
```
Open `http://localhost:5173`.

### Production build & local preview
```bash
npm run build
npm run preview
```

## Google One Tap Sign-In

MocoStore supports floating **Google One Tap** sign-in (`https://accounts.google.com/gsi/client`) wired into Firebase Authentication (`GoogleAuthProvider.credential` + `signInWithCredential`).

By default, it uses the Firebase project's Web Client ID (`96132308835-135034snl72mqd15e6ph31ls76re90i4.apps.googleusercontent.com`). To override it (or set `VITE_GOOGLE_CLIENT_ID=""` to disable One Tap):

1. Copy the **Web client ID** from **Firebase Console -> Authentication -> Sign-in method -> Google -> Web SDK configuration** (or Google Cloud Console -> APIs & Services -> Credentials).
2. Add it to your local `.env` file (and Vercel Environment Variables for production):
   ```bash
   VITE_GOOGLE_CLIENT_ID=your-web-client-id.apps.googleusercontent.com
   ```
3. Ensure your local and production origins (e.g., `http://localhost`, `http://localhost:5173`, `https://software.mocosn.in`) are listed under **Authorized JavaScript origins** in Google Cloud Console and **Authorized domains** in Firebase Authentication.

## Testing

```bash
npm test
```

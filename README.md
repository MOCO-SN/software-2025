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

## Testing

```bash
npm test
```

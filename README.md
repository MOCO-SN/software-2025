# MocoStore (React + Go Router + Firebase RTDB)

MocoStore has been converted to a **React (Vite + JavaScript + React Router)** single-page application paired with a **Go HTTP router (`main.go`)** that serves routes, legacy `.html` redirects, static assets, and `/healthz`, while keeping **Firebase Realtime Database** as the database.

## Project Structure

- `main.go`, `main_test.go`, `go.mod` — Go `net/http` route server (clean SPA routes, legacy `.html` 301 redirects preserving query strings, static asset caching, `/healthz`)
- `src/`, `public/`, `index.html`, `package.json`, `vite.config.js` — Vite + React + JavaScript SPA (`react-router-dom` + `firebase`)
- `dist/` — Built React bundle served by the Go router
- `database.rules.json` — Firebase Realtime Database security rules

## Running Locally

### 1. Build the React frontend
```bash
npm install
npm run build
```

### 2. Start the Go router (serves built React app from `./dist`)
```bash
go run .
```
Open `http://localhost:8080`.

### Development mode (Vite HMR)
```bash
npm run dev
```

## Testing

```bash
# React tests
npm test

# Go route tests
go test ./...
```

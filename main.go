package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"flag"
	"io"
	"io/fs"
	"log"
	"mime"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"path"
	"path/filepath"
	"strings"
	"syscall"
	"time"
)

var legacyRedirects = map[string]string{
	"/index.html":          "/",
	"/apps.html":           "/apps",
	"/login.html":          "/login",
	"/dashboard.html":      "/dashboard",
	"/upload.html":         "/upload",
	"/bugreport.html":      "/bugreport",
	"/bugreports.html":     "/bugreports",
	"/assets/contact.html": "/contact",
}

func sanitizeAppID(raw string) (string, bool) {
	id := strings.TrimSpace(raw)
	if id == "" || len(id) > 128 {
		return "", false
	}
	for i := 0; i < len(id); i++ {
		c := id[i]
		isAlphaNum := (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9')
		if !isAlphaNum && c != '-' && c != '_' {
			return "", false
		}
	}
	return id, true
}

func legacyAppIDFromPath(cleanPath string) (string, bool) {
	if !strings.HasPrefix(cleanPath, "/-") || strings.Contains(cleanPath[1:], "/") || strings.Contains(cleanPath, ".") {
		return "", false
	}
	candidate := strings.TrimPrefix(cleanPath, "/")
	if len(candidate) < 8 {
		return "", false
	}
	return sanitizeAppID(candidate)
}

var spaExactRoutes = map[string]bool{
	"/":           true,
	"/apps":       true,
	"/app":        true,
	"/login":      true,
	"/dashboard":  true,
	"/upload":     true,
	"/bugreport":  true,
	"/bugreports": true,
	"/contact":    true,
}

var staticAssetExts = map[string]bool{
	".js":    true,
	".mjs":   true,
	".css":   true,
	".png":   true,
	".jpg":   true,
	".jpeg":  true,
	".gif":   true,
	".svg":   true,
	".ico":   true,
	".webp":  true,
	".woff":  true,
	".woff2": true,
	".ttf":   true,
	".json":  true,
	".xml":   true,
	".txt":   true,
	".map":   true,
}

func isSPARoute(cleanPath string) bool {
	if spaExactRoutes[cleanPath] {
		return true
	}
	if strings.HasPrefix(cleanPath, "/app/") {
		rest := strings.TrimPrefix(cleanPath, "/app/")
		return rest != "" && !strings.Contains(rest, "/")
	}
	if strings.HasPrefix(cleanPath, "/dev/") {
		rest := strings.TrimPrefix(cleanPath, "/dev/")
		return rest != "" && !strings.Contains(rest, "/")
	}
	return false
}

func looksLikeAssetPath(cleanPath string) bool {
	if strings.HasPrefix(cleanPath, "/assets/") {
		return true
	}
	ext := strings.ToLower(path.Ext(cleanPath))
	return staticAssetExts[ext]
}

func withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
		next.ServeHTTP(w, r)
	})
}

func redirectWithQuery(w http.ResponseWriter, r *http.Request, target string, status int) {
	if r.URL.RawQuery != "" {
		target = target + "?" + r.URL.RawQuery
	}
	http.Redirect(w, r, target, status)
}

func serveSPAIndex(w http.ResponseWriter, r *http.Request, distFS fs.FS, statusCode int) {
	data, err := fs.ReadFile(distFS, "index.html")
	if err != nil {
		http.Error(
			w,
			"Frontend bundle not found. Build React app first with: npm run build",
			http.StatusServiceUnavailable,
		)
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	w.WriteHeader(statusCode)
	if r.Method != http.MethodHead {
		_, _ = w.Write(data)
	}
}

func serveStaticFile(w http.ResponseWriter, r *http.Request, distFS fs.FS, cleanPath string) bool {
	rel := strings.TrimPrefix(cleanPath, "/")
	if rel == "" || rel == "index.html" {
		return false
	}

	info, err := fs.Stat(distFS, rel)
	if err != nil || info.IsDir() {
		return false
	}

	f, err := distFS.Open(rel)
	if err != nil {
		return false
	}
	defer f.Close()

	if ctype := mime.TypeByExtension(filepath.Ext(rel)); ctype != "" {
		w.Header().Set("Content-Type", ctype)
	}

	if strings.HasPrefix(cleanPath, "/assets/") && (strings.HasSuffix(rel, ".js") || strings.HasSuffix(rel, ".css")) {
		w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=3600")
	}

	if rs, ok := f.(io.ReadSeeker); ok {
		http.ServeContent(w, r, info.Name(), info.ModTime(), rs)
		return true
	}

	raw, err := io.ReadAll(f)
	if err != nil {
		http.Error(w, "Failed to read file", http.StatusInternalServerError)
		return true
	}
	http.ServeContent(w, r, info.Name(), info.ModTime(), bytes.NewReader(raw))
	return true
}

// NewRouter builds the Go HTTP router for MocoStore's React SPA routes,
// legacy .html redirects, static assets, and health endpoint.
func NewRouter(distFS fs.FS) http.Handler {
	mux := http.NewServeMux()

	mux.HandleFunc("/healthz", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(http.StatusOK)
		if r.Method != http.MethodHead {
			_ = json.NewEncoder(w).Encode(map[string]string{
				"status":  "ok",
				"service": "mocostore-router",
			})
		}
	})

	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "Method Not Allowed", http.StatusMethodNotAllowed)
			return
		}

		cleanPath := path.Clean("/" + strings.TrimPrefix(r.URL.Path, "/"))

		if cleanPath == "/app.html" {
			if id, ok := sanitizeAppID(r.URL.Query().Get("id")); ok {
				http.Redirect(w, r, "/app?id="+url.QueryEscape(id), http.StatusMovedPermanently)
				return
			}
			http.Redirect(w, r, "/apps", http.StatusMovedPermanently)
			return
		}

		if cleanPath == "/" || cleanPath == "/index.html" {
			if id, ok := sanitizeAppID(r.URL.Query().Get("id")); ok {
				http.Redirect(w, r, "/app?id="+url.QueryEscape(id), http.StatusMovedPermanently)
				return
			}
		}

		if cleanPath == "/dev" {
			http.Redirect(w, r, "/apps", http.StatusMovedPermanently)
			return
		}

		if id, ok := legacyAppIDFromPath(cleanPath); ok {
			http.Redirect(w, r, "/app?id="+url.QueryEscape(id), http.StatusMovedPermanently)
			return
		}

		if target, ok := legacyRedirects[cleanPath]; ok {
			redirectWithQuery(w, r, target, http.StatusMovedPermanently)
			return
		}

		// Normalize trailing slashes for non-root paths (e.g. /apps/ -> /apps)
		if r.URL.Path != "/" && strings.HasSuffix(r.URL.Path, "/") && isSPARoute(cleanPath) {
			redirectWithQuery(w, r, cleanPath, http.StatusMovedPermanently)
			return
		}

		if isSPARoute(cleanPath) {
			serveSPAIndex(w, r, distFS, http.StatusOK)
			return
		}

		if serveStaticFile(w, r, distFS, cleanPath) {
			return
		}

		if looksLikeAssetPath(cleanPath) {
			http.NotFound(w, r)
			return
		}

		// Unknown page route: serve React SPA with 404 status so NotFoundPage renders cleanly
		serveSPAIndex(w, r, distFS, http.StatusNotFound)
	})

	return withSecurityHeaders(mux)
}

func resolveAddr(flagAddr string) string {
	if flagAddr != "" {
		return flagAddr
	}
	if port := strings.TrimSpace(os.Getenv("PORT")); port != "" {
		if strings.HasPrefix(port, ":") {
			return port
		}
		return ":" + port
	}
	return ":8080"
}

func resolveDistDir(flagDist string) string {
	if flagDist != "" {
		return flagDist
	}
	if envDist := strings.TrimSpace(os.Getenv("DIST_DIR")); envDist != "" {
		return envDist
	}
	if _, err := os.Stat(filepath.Join("dist", "index.html")); err == nil {
		return "dist"
	}
	legacyDist := filepath.Join("frontend", "dist")
	if _, err := os.Stat(filepath.Join(legacyDist, "index.html")); err == nil {
		return legacyDist
	}
	return "dist"
}

func main() {
	addrFlag := flag.String("addr", "", "HTTP listen address (defaults to :$PORT or :8080)")
	distFlag := flag.String("dist", "", "Path to built React dist directory (defaults to ./dist)")
	flag.Parse()

	addr := resolveAddr(*addrFlag)
	distDir := resolveDistDir(*distFlag)
	distFS := os.DirFS(distDir)

	srv := &http.Server{
		Addr:              addr,
		Handler:           NewRouter(distFS),
		ReadHeaderTimeout: 10 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	go func() {
		log.Printf("MocoStore Go router listening on %s (serving %s)", addr, distDir)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	<-ctx.Done()
	log.Println("shutting down server...")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
}

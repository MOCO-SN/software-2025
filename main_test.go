package main

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func newTestFS() fstest.MapFS {
	return fstest.MapFS{
		"index.html":          {Data: []byte("<!doctype html><html><body><div id=\"root\"></div></body></html>")},
		"manifest.json":       {Data: []byte(`{"name":"MocoStore"}`)},
		"robots.txt":          {Data: []byte("User-agent: *\nAllow: /\n")},
		"sitemap.xml":         {Data: []byte("<urlset></urlset>")},
		"icon.gif":            {Data: []byte("GIF89a")},
		"assets/app-123.js":   {Data: []byte("console.log('ok');")},
		"assets/app-123.css":  {Data: []byte("body{margin:0;}")},
		"assets/no_icon.gif":  {Data: []byte("GIF89a")},
	}
}

func TestHealthzRoute(t *testing.T) {
	router := NewRouter(newTestFS())

	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if !strings.Contains(rec.Body.String(), `"status":"ok"`) {
		t.Fatalf("unexpected healthz body: %s", rec.Body.String())
	}
	if got := rec.Header().Get("X-Content-Type-Options"); got != "nosniff" {
		t.Fatalf("expected X-Content-Type-Options=nosniff, got %q", got)
	}
}

func TestSPARoutesServeIndex(t *testing.T) {
	router := NewRouter(newTestFS())
	routes := []string{
		"/",
		"/apps",
		"/apps?sort=trending",
		"/app?id=-Oabc123",
		"/app/-Oabc123",
		"/dev/sachinpatel",
		"/login",
		"/dashboard",
		"/upload",
		"/upload?mode=edit",
		"/bugreport",
		"/bugreports",
		"/contact",
	}

	for _, route := range routes {
		req := httptest.NewRequest(http.MethodGet, route, nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != http.StatusOK {
			t.Errorf("route %s: expected 200, got %d", route, rec.Code)
		}
		if !strings.Contains(rec.Body.String(), `<div id="root"></div>`) {
			t.Errorf("route %s: expected SPA index html, got %q", route, rec.Body.String())
		}
		if cc := rec.Header().Get("Cache-Control"); !strings.Contains(cc, "no-cache") {
			t.Errorf("route %s: expected no-cache header, got %q", route, cc)
		}
	}
}

func TestLegacyHTMLRedirectsPreserveQuery(t *testing.T) {
	router := NewRouter(newTestFS())
	cases := []struct {
		from     string
		expected string
	}{
		{"/index.html", "/"},
		{"/index.html?search=game", "/?search=game"},
		{"/index.html?id=-OkjIhK6-Od12kC9uTrR", "/app?id=-OkjIhK6-Od12kC9uTrR"},
		{"/?id=-OkjIhK6-Od12kC9uTrR", "/app?id=-OkjIhK6-Od12kC9uTrR"},
		{"/-OkjIhK6-Od12kC9uTrR", "/app?id=-OkjIhK6-Od12kC9uTrR"},
		{"/apps.html?sort=trending&category=games", "/apps?sort=trending&category=games"},
		{"/app.html?id=-Oxyz", "/app?id=-Oxyz"},
		{"/app.html?id=-OkjIhK6-Od12kC9uTrR", "/app?id=-OkjIhK6-Od12kC9uTrR"},
		{"/app.html?id=-OkjIhK6-Od12kC9uTrR&ref=legacy", "/app?id=-OkjIhK6-Od12kC9uTrR"},
		{"/app.html", "/apps"},
		{"/login.html", "/login"},
		{"/dashboard.html", "/dashboard"},
		{"/upload.html?mode=edit", "/upload?mode=edit"},
		{"/bugreport.html?app=demo", "/bugreport?app=demo"},
		{"/bugreports.html", "/bugreports"},
		{"/assets/contact.html", "/contact"},
	}

	for _, tc := range cases {
		req := httptest.NewRequest(http.MethodGet, tc.from, nil)
		rec := httptest.NewRecorder()
		router.ServeHTTP(rec, req)

		if rec.Code != http.StatusMovedPermanently {
			t.Errorf("%s: expected 301, got %d", tc.from, rec.Code)
		}
		if loc := rec.Header().Get("Location"); loc != tc.expected {
			t.Errorf("%s: expected redirect to %q, got %q", tc.from, tc.expected, loc)
		}
	}
}

func TestStaticAssetsAndMissingAssets(t *testing.T) {
	router := NewRouter(newTestFS())

	req := httptest.NewRequest(http.MethodGet, "/assets/app-123.js", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 for existing asset, got %d", rec.Code)
	}
	if !strings.Contains(rec.Header().Get("Cache-Control"), "immutable") {
		t.Fatalf("expected immutable cache header on hashed JS asset, got %q", rec.Header().Get("Cache-Control"))
	}

	missingAsset := httptest.NewRequest(http.MethodGet, "/assets/missing.js", nil)
	missingRec := httptest.NewRecorder()
	router.ServeHTTP(missingRec, missingAsset)
	if missingRec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 for missing asset, got %d", missingRec.Code)
	}

	unknownPage := httptest.NewRequest(http.MethodGet, "/unknown-page", nil)
	unknownRec := httptest.NewRecorder()
	router.ServeHTTP(unknownRec, unknownPage)
	if unknownRec.Code != http.StatusNotFound {
		t.Fatalf("expected 404 status for unknown page, got %d", unknownRec.Code)
	}
	if !strings.Contains(unknownRec.Body.String(), `<div id="root"></div>`) {
		t.Fatalf("expected SPA shell on 404 page route")
	}
}

func TestMethodNotAllowed(t *testing.T) {
	router := NewRouter(newTestFS())
	req := httptest.NewRequest(http.MethodPost, "/apps", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("expected 405, got %d", rec.Code)
	}
}

// GW Piano: a single-file Windows app. Serves the embedded UI on loopback and shows it in WebView2.
package main

import (
	"embed"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"
)

const siteURL = "https://music.gwstudio.com.au/piano/"

var audioName = regexp.MustCompile(`^[\w-]+\.(mp3|m4a)$`)

//go:embed ui
var ui embed.FS

// dataFile keeps presets and progress beside the exe, so the app travels on a USB stick.
// If that folder is read-only, the user's config folder is used instead.
func dataFile() string {
	exe, _ := os.Executable()
	p := filepath.Join(filepath.Dir(exe), "GW-Piano-data.json")
	if f, err := os.OpenFile(p, os.O_RDWR, 0o644); err == nil {
		f.Close()
		return p
	}
	if t, err := os.CreateTemp(filepath.Dir(p), ".gwp"); err == nil {
		t.Close()
		os.Remove(t.Name())
		return p
	}
	cfg, _ := os.UserConfigDir()
	dir := filepath.Join(cfg, "GWPiano")
	os.MkdirAll(dir, 0o755)
	return filepath.Join(dir, "GW-Piano-data.json")
}

func serve() (string, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:47653")
	if err != nil {
		if ln, err = net.Listen("tcp", "127.0.0.1:0"); err != nil {
			return "", err
		}
	}
	host := ln.Addr().String()
	sub, _ := fs.Sub(ui, "ui")
	files := http.FileServer(http.FS(sub))
	path := dataFile()
	h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != host { // blocks DNS rebinding from other sites
			http.Error(w, "forbidden", 403)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		name, isAudio := strings.CutPrefix(r.URL.Path, "/audio/")
		if r.URL.Path == "/songs" || isAudio && audioName.MatchString(name) { // Grant's songs, fetched from the website
			c, from := http.Client{Timeout: 8 * time.Second}, siteURL+"songs.json"
			if isAudio {
				c.Timeout, from = 2*time.Minute, siteURL+"audio/"+name
			}
			res, err := c.Get(from)
			if err != nil || res.StatusCode != 200 {
				http.Error(w, "offline", 502)
				return
			}
			defer res.Body.Close()
			w.Header().Set("Content-Type", res.Header.Get("Content-Type"))
			io.Copy(w, io.LimitReader(res.Body, 32<<20))
			return
		}
		if r.URL.Path != "/data" {
			files.ServeHTTP(w, r)
			return
		}
		switch r.Method {
		case "GET":
			b, err := os.ReadFile(path)
			if err != nil {
				b = []byte("{}")
			}
			w.Header().Set("Content-Type", "application/json")
			w.Write(b)
		case "PUT":
			if r.Header.Get("X-GW-Piano") != "1" { // other origins can't send this without CORS
				http.Error(w, "forbidden", 403)
				return
			}
			b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 1<<20))
			if err == nil {
				if err = os.WriteFile(path+".tmp", b, 0o644); err == nil {
					err = os.Rename(path+".tmp", path)
				}
			}
			if err != nil {
				http.Error(w, err.Error(), 500)
			}
		default:
			http.Error(w, "method", 405)
		}
	})
	go http.Serve(ln, h)
	return "http://" + host + "/", nil
}

func main() {
	url, err := serve()
	if err != nil {
		fmt.Fprintln(os.Stderr, err)
		os.Exit(1)
	}
	show(url)
}

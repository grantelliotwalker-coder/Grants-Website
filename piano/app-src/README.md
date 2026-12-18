# GW Piano

Source for `../GW-Piano.exe`, a portable Windows app (Go + WebView2, UI in `ui/`).

- **Build:** `./build.sh` (needs Go, git, perl, ImageMagick).
- **Preview without Windows:** after one build, `go run -mod=mod .` and open the printed address in Chrome.
- **Add an online lesson:** edit `../lessons.json`. No rebuild needed; it appears in the app's "Grant's lessons" tab.
- **Change the built-in course:** edit `ui/lessons.js`, then rebuild.

Uses go-webview2 and go-winloader (MIT/ISC), golang.org/x/sys (BSD-3-Clause), and the Fraunces and Instrument Sans fonts (SIL OFL 1.1).

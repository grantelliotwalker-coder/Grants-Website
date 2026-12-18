package main

import (
	"os"
	"path/filepath"
	"runtime"

	webview2 "github.com/jchv/go-webview2"
	"github.com/jchv/go-webview2/webviewloader"
	"golang.org/x/sys/windows"
)

func show(url string) {
	runtime.LockOSThread()
	// Let a MIDI key make sound before the first mouse click.
	os.Setenv("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", "--autoplay-policy=no-user-gesture-required")
	if v, err := webviewloader.GetInstalledVersion(); err == nil && v != "" {
		cache, _ := os.UserCacheDir()
		w := webview2.NewWithOptions(webview2.WebViewOptions{
			AutoFocus: true,
			DataPath:  filepath.Join(cache, "GWPiano"),
			WindowOptions: webview2.WindowOptions{
				Title: "GW Piano", Width: 1280, Height: 820, IconId: 2, Center: true,
			},
		})
		if w != nil {
			defer w.Destroy()
			user32 := windows.NewLazySystemDLL("user32.dll")
			scale := 1.0
			if p := user32.NewProc("GetDpiForSystem"); p.Find() == nil {
				dpi, _, _ := p.Call()
				scale = float64(dpi) / 96
			}
			w.SetSize(int(900*scale), int(600*scale), webview2.HintMin)
			user32.NewProc("ShowWindow").Call(uintptr(w.Window()), windows.SW_MAXIMIZE)
			w.Navigate(url)
			w.Run()
			return
		}
	}
	// No WebView2 runtime: use the default browser and keep serving until the box is closed.
	verb, _ := windows.UTF16PtrFromString("open")
	u, _ := windows.UTF16PtrFromString(url)
	windows.ShellExecute(0, verb, u, nil, nil, windows.SW_SHOWNORMAL)
	t, _ := windows.UTF16PtrFromString("GW Piano is open in your web browser.\n\nLeave this box open while you play. Press OK to quit.")
	c, _ := windows.UTF16PtrFromString("GW Piano")
	windows.MessageBox(0, t, c, windows.MB_OK|windows.MB_ICONINFORMATION)
}

module gwpiano

go 1.21

require (
	github.com/jchv/go-webview2 v0.0.0
	golang.org/x/sys v0.28.0
)

require github.com/jchv/go-winloader v0.0.0 // indirect

// build.sh fetches these at pinned versions.
replace github.com/jchv/go-webview2 => ./.deps/go-webview2

replace github.com/jchv/go-winloader => ./.deps/go-winloader

replace golang.org/x/sys => ./.deps/sys

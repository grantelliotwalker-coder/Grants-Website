#!/bin/sh
# Builds ../GW-Piano.exe from Linux, macOS or Git Bash. Needs Go, git and perl.
set -e
cd "$(dirname "$0")"
rm -rf ui && cp -r ../play ui # the app is the same page as the web version
get() { # name url commit-or-tag
  [ -d ".deps/$1" ] && return
  git init -q ".deps/$1"
  git -C ".deps/$1" fetch -q --depth 1 "$2" "$3"
  git -C ".deps/$1" checkout -q FETCH_HEAD
}
get go-webview2 https://github.com/jchv/go-webview2 56598839c808a2340edee99204db479f410e9bf4
get go-winloader https://github.com/jchv/go-winloader c1995be93bd1362cba4d3d0ba6bfe0efdd0bcaf8
get sys https://github.com/golang/sys refs/tags/v0.28.0
get rsrc https://github.com/akavel/rsrc 936343600d578fb5da472acf6987ed76935a389b
# Allow MIDI (11) and autoplay (9) without a permission pop-up. Nothing else is pre-allowed.
grep -q 'PermissionKind(11)' .deps/go-webview2/webview.go || perl -0pi -e 's/(\tchromium\.SetPermission\([^\n]+\n)/$1\tchromium.SetPermission(edge.CoreWebView2PermissionKind(11), edge.CoreWebView2PermissionStateAllow)\n\tchromium.SetPermission(edge.CoreWebView2PermissionKind(9), edge.CoreWebView2PermissionStateAllow)\n/' .deps/go-webview2/webview.go
# app.ico is committed. The large sizes are ../play/logo.png; 32 px and below are ../play/icon.svg.
(cd .deps/rsrc && GOFLAGS=-mod=mod go build -o ../rsrc-tool .)
.deps/rsrc-tool -arch amd64 -manifest app.manifest -ico app.ico -o rsrc_windows_amd64.syso
GOFLAGS=-mod=mod GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w -H windowsgui" -o ../GW-Piano.exe .
ls -la ../GW-Piano.exe

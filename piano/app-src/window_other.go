//go:build !windows

package main

import "fmt"

// Development only: open the printed address in Chrome.
func show(url string) { fmt.Println(url); select {} }

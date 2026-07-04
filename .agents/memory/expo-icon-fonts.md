---
name: Expo vector-icon font preloading
description: Why @expo/vector-icons fonts must be preloaded via useFonts in Expo apps, not left to lazy render-time download.
---

# Expo @expo/vector-icons font preloading

Preload every `@expo/vector-icons` family you use (e.g. `MaterialCommunityIcons`, `Feather`) by spreading their `.font` maps into the app's `useFonts({...})` call, behind the splash gate.

**Why:** If icon fonts are not preloaded, `@expo/vector-icons` downloads the font asset lazily the first time an icon renders. On a real device over the Expo dev tunnel that per-render asset fetch intermittently fails and surfaces as an **uncaught promise rejection**: "Unable to download asset from url: …/assets/?unstable_path=…@expo/vector-icons…/<Family>…_font". Only preloading Google fonts (Inter) does NOT cover the icon fonts. This was diagnosed from a real iOS Expo Go device error, not reproducible on web.

**How to apply:** In the root layout's `useFonts` call, add `...MaterialCommunityIcons.font`, `...Feather.font`, etc. alongside the text fonts. When introducing a NEW icon family anywhere in the app, add its `.font` map to the same preload list — otherwise the new family reintroduces the lazy-download failure.

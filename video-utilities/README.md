# WorksBien Windows Video Utilities

One native Windows codebase, six focused paid utilities:

| Slug | Store name | Paid outcome |
|---|---|---|
| `date-time-stamp` | Add Date & Time Stamp to Video | Clean stamped export |
| `remove-silence` | Remove Silence From Video | Edited export |
| `censor-swear-words` | Censor Swear Words in Video | Censored export |
| `translate-subtitles` | Translate Video Subtitles | Translated subtitle/video export |
| `repair-corrupt-video` | Repair Corrupt Video | Repaired playable file |
| `dashcam-gps` | Dashcam Viewer & GPS Export | Evidence bundle export |

The suite uses WinUI 3, .NET 10, Windows App SDK, FFmpeg/FFprobe and a build-time product profile. Processing happens locally except when the subtitle translator is configured to use a remote translation provider.

## Build one product

On Windows 11 with the .NET 10 SDK:

```powershell
./scripts/build-product.ps1 -Slug date-time-stamp -RuntimeIdentifier win-x64
```

The unsigned CI package is written to `artifacts/<slug>/<rid>/`. For a Store-uploadable package, reserve the product in Partner Center and pass its exact identity values:

```powershell
./scripts/build-product.ps1 `
  -Slug date-time-stamp `
  -RuntimeIdentifier win-x64 `
  -IdentityName '<Partner Center package identity name>' `
  -Publisher '<Partner Center publisher ID>'
```

The first Store submission remains a manual Partner Center action. No workflow in this repository publishes or submits a product.

## Product standard

- Native Fluent/WinUI interface with Mica, system theme and keyboard access.
- The original file is never modified.
- Free import, configuration and preview. Payment is requested only for the clean final output.
- No advertising and no account requirement.
- 28 in-app languages. Eighteen priority storefront locales receive complete listing copy and screenshot captions at launch.
- x64 and ARM64 packages are produced independently.
- Icons are outcome-specific; screenshots are captured from the real executable in deterministic demo states.

See `docs/RELEASE-CHECKLIST.md`, `docs/MONETIZATION.md`, and `docs/LOCALIZATION.md` before publishing.


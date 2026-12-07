# Release checklist

## One-time Partner Center work per app

1. Reserve the final product name.
2. Copy the exact package identity name and publisher ID into the repository environment variables for that product.
3. Create the add-on product IDs listed in `product.json` and replace the empty Store IDs.
4. Complete the first submission manually in Partner Center. Microsoft requires the first submission before API/CLI update automation can be used.

## Build evidence

- Both x64 and ARM64 CI packages pass.
- Core tests pass.
- Install and launch a signed package on a clean Windows 11 machine.
- Test import, preview, cancellation, purchase cancellation, paid export, paths with Unicode, long files and low disk space.
- Confirm the original video hash does not change.
- Verify the three English screenshots were captured from the same release executable.
- Inspect the icon at 1024, 128, 64 and 48 pixels.
- Run Windows App Certification Kit against the signed Store-identity package.

## Store handoff

Use the GitHub Actions artifacts only after `testIdentity` is `false` in `release-manifest.json`. Upload the two architecture packages and the relevant `store-assets` folder. Nothing in CI submits to the Store.


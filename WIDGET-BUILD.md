# Rebuild the reviewed Vota widget

Use a clean checkout of `DoraFactory/ping-widget`. In the Explorer checkout, read the commit, container image and lockfile checksum from `widget-manifest.json`. In the widget checkout, switch to that commit, verify the SHA-256 of `package-lock.json`, and build in the same container path as CI. The widget polyfill embeds its absolute build path in the JavaScript.

```sh
docker run --rm --platform linux/amd64 --cpus 2 --memory 6g \
  -v "$PWD:/work" -w /work \
  node@sha256:7725a5c2c83eed1d36258c66efae14b1ceccd021db9ed1d9559d3335ed3d68ed \
  sh -c 'npm ci && node --test tests/*.test.mjs && npm run build'
```

Set `VOTA_WIDGET_DIST` to the absolute path of the resulting `dist`. With Node 24 and Yarn 1.22.22, run `yarn install --frozen-lockfile` and `yarn dev-build` from the Explorer checkout. The build verifies every widget and SDK file against its manifest.

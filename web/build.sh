#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"
blood="${BLOOD:-$HOME/.blood/bin/blood}"
cc="${BLOOD_CC:-$(command -v /usr/bin/clang || command -v clang)}"
wasm_ld="${BLOOD_WASM_LD:-$(command -v /usr/bin/wasm-ld || command -v wasm-ld)}"

echo "==> Syncing real src/sdlc.blood into web/sim/src/sdlc.blood"
cp "$root/src/sdlc.blood" "$here/sim/src/sdlc.blood"

echo "==> Copying illustrations"
mkdir -p "$here/site/assets"
cp "$root/docs/img/hero-factory-line.svg" "$here/site/assets/hero-factory-line.svg"
cp "$root/docs/img/three-doors.svg" "$here/site/assets/three-doors.svg"

echo "==> Checking & testing Blood simulator"
(
  cd "$here/sim"
  "$blood" check
  BLOOD_NO_VERDICT_CACHE=1 "$blood" test
)

echo "==> Compiling Blood simulator to wasm32-unknown-unknown (--opt z)"
(
  cd "$here/sim"
  BLOOD_CC="$cc" BLOOD_WASM_LD="$wasm_ld" "$blood" build \
    --emit cdylib \
    --target wasm32-unknown-unknown \
    --opt z \
    -o "$here/site/transfusion_sim.wasm"
)

raw_bytes=$(wc -c < "$here/site/transfusion_sim.wasm")
gz_bytes=$(gzip -c "$here/site/transfusion_sim.wasm" | wc -c)
echo "==> WASM size: ${raw_bytes} bytes raw / ${gz_bytes} bytes gzipped"

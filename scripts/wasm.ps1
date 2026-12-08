$ErrorActionPreference = 'Stop'
Push-Location (Join-Path $PSScriptRoot '..')
try {
  $env:RUSTFLAGS = '-C target-feature=+simd128'
  cargo build --locked --release --target wasm32-unknown-unknown
  if ($LASTEXITCODE) { throw 'Rust build failed.' }
  $target = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'target' }
  foreach ($module in 'pdf_wasm_core','pdf_wasm_render') {
    wasm-bindgen "$target/wasm32-unknown-unknown/release/$module.wasm" --target web --out-dir apps/web/public/wasm --no-typescript
    if ($LASTEXITCODE) { throw 'Binding generation failed.' }
    if (Get-Command wasm-opt -ErrorAction SilentlyContinue) {
      $path = "apps/web/public/wasm/${module}_bg.wasm"
      wasm-opt $path -Oz --enable-simd --enable-bulk-memory --enable-sign-ext --enable-nontrapping-float-to-int --enable-mutable-globals --enable-reference-types --enable-multivalue -o "$path.opt"
      if ($LASTEXITCODE) { throw 'WASM optimization failed.' }
      Move-Item -LiteralPath "$path.opt" -Destination $path -Force
    }
  }
} finally { Pop-Location }


// Initialize Node's crypto provider before esbuild-wasm starts on Windows.
if (process.platform === 'win32') {
  process.env.NODE_OPTIONS = [process.env.NODE_OPTIONS, '--require=./scripts/crypto-init.cjs']
    .filter(Boolean).join(' ')
}
await import('../node_modules/vite/bin/vite.js')

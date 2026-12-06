import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/examples/')) return 'three-fx';
          if (id.includes('node_modules/three/')) return 'three-core';
          if (id.includes('node_modules/peerjs')) return 'net-peerjs';
          if (id.includes('node_modules/qrcode')) return 'booth-qr';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});

import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.API_PROXY_TARGET || 'http://127.0.0.1:4000';
  // Extra hostnames the dev server should answer for (e.g. a cloud preview URL).
  const extraHosts = env.PREVIEW_HOST ? [env.PREVIEW_HOST] : undefined;

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: Number(env.PORT || 3000),
      strictPort: true,
      allowedHosts: extraHosts,
      proxy: {
        '/api': { target: apiTarget, changeOrigin: true },
        // Uploaded product images are served by the API, not Vite.
        '/uploads': { target: apiTarget, changeOrigin: true },
      },
    },
    preview: {
      host: '0.0.0.0',
      port: Number(env.PORT || 3000),
    },
    build: {
      outDir: 'dist',
      sourcemap: false,
    },
  };
});

import { existsSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { fileURLToPath, URL } from 'node:url';

// `vite build --mode static` gera a versão online: um único HTML, só Modo Demo.
export default defineConfig(({ mode }) => {
  const isStatic = mode === 'static';
  return {
    root: 'client',
    base: isStatic ? './' : '/',
    plugins: [
      react(),
      // A versão por omissão também chega ao script do <head>, que aplica o tema antes de pintar.
      { name: 'welly-default-version', transformIndexHtml: (html: string) => html.replace('__WELLY_DEFAULT_VERSION__', process.env.WELLY_DEFAULT_VERSION ?? 'viva') },
      ...(isStatic ? [viteSingleFile()] : []),
    ],
    define: {
      'import.meta.env.VITE_STATIC': JSON.stringify(isStatic ? '1' : '0'),
      // Pré-visualizações: versão de design por omissão (1 ou 2) e abrir logo na demo em vez da landing page.
      'import.meta.env.VITE_DEFAULT_VERSION': JSON.stringify(process.env.WELLY_DEFAULT_VERSION ?? 'viva'),
      'import.meta.env.VITE_START_DEMO': JSON.stringify(process.env.WELLY_START_DEMO ?? '0'),
    },
    resolve: {
      alias: {
        // Estúdio Ana Belchior: os dados reais (só no computador de quem os importou) têm prioridade sobre os anonimizados.
        '@belchior': fileURLToPath(new URL(existsSync(new URL('./shared/belchior.local.json', import.meta.url)) ? './shared/belchior.local.json' : './shared/belchior.json', import.meta.url)),
        '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
        '@': fileURLToPath(new URL('./client/src', import.meta.url)),
      },
    },
    server: {
      port: 5173,
      proxy: { '/api': { target: 'http://localhost:3001', changeOrigin: true } },
    },
    build: { outDir: isStatic ? '../dist-static' : '../dist', emptyOutDir: true },
  };
});

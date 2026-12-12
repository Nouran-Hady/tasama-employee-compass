import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react-swc';
import path from 'node:path';
export default defineConfig({ plugins: [react()], resolve: { alias: { '@': path.resolve(__dirname, './src'), 'npm:@lovable.dev/ai-gateway@0.2.1': '@lovable.dev/ai-gateway' } }, test: { environment: 'jsdom', globals: true, include: ['src/**/*.{test,spec}.{ts,tsx}'], setupFiles: ['./src/test/setup.ts'] } });

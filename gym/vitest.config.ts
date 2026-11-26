import { defineConfig } from 'vitest/config';

process.env.TZ = 'Europe/Rome';               // date locali deterministiche (INV-224, INV-029)

export default defineConfig({
  root: import.meta.dirname,
  test: {
    restoreMocks: true,
    env: { TZ: 'Europe/Rome' },
    projects: [
      { extends: true, test: { name: 'node', environment: 'node',
          include: ['tests/**/*.test.ts'], exclude: ['tests/**/*.dom.test.ts'] } },
      { extends: true, test: { name: 'dom', environment: 'happy-dom',
          include: ['tests/**/*.dom.test.ts'] } },
    ],
  },
});

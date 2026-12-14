import { defineConfig } from 'vitest/config';

// Run tests from inside the project directory only: `npx vitest run`.
// Never pass --root outside this project (server memory safety).
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Few workers: each loads the four ADF images (~3.6 MB) and decodes them.
    maxWorkers: 2,
    testTimeout: 60_000,
  },
});

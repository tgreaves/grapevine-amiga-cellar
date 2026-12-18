import { defineConfig } from 'vitest/config';
import { cpSync } from 'node:fs';
import { writeCorpus } from './src/search/build.js';

// Run tests from inside the project directory only: `npx vitest run`.
// Never pass --root outside this project (server memory safety).
export default defineConfig({
  // The original disk images are served untouched (PROPOSAL D1): /adf/*.adf
  // is read from the project root in dev and copied into dist/ on build.
  publicDir: false,
  plugins: [
    {
      name: 'copy-adfs',
      apply: 'build',
      closeBundle() {
        cpSync('adf', 'dist/adf', { recursive: true });
      },
    },
    {
      // The search corpus, made from the disk images with the site's own decoders (SPEC 20).
      name: 'search-corpus',
      apply: 'build',
      closeBundle() {
        const index = writeCorpus('.', 'dist');
        this.info?.(`search corpus: ${index.length} files, ${index.reduce((n, e) => n + e.articles, 0)} articles`);
      },
    },
  ],
  test: {
    include: ['test/**/*.test.ts'],
    environment: 'node',
    // Few workers: each loads the four ADF images (~3.6 MB) and decodes them.
    maxWorkers: 2,
    testTimeout: 60_000,
  },
});

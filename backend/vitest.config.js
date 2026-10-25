import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.js'],
    // One in-memory MongoDB shared by all test files, run sequentially.
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 180_000,
    setupFiles: ['test/setup.js'],
    env: {
      NODE_ENV: 'test',
      UPLOAD_DIR: './.test-uploads',
      GITHUB_TOKEN: '',
      REDIS_URL: '',
      APP_URL: 'http://ossc.test',
      GOOGLE_CLIENT_ID: 'google-id',
      GOOGLE_CLIENT_SECRET: 'google-secret',
      GITHUB_OAUTH_CLIENT_ID: 'github-id',
      GITHUB_OAUTH_CLIENT_SECRET: 'github-secret',
      LINKEDIN_CLIENT_ID: 'linkedin-id',
      LINKEDIN_CLIENT_SECRET: 'linkedin-secret',
    },
  },
});

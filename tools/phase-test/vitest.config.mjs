// npx vitest run -c tools/phase-test/vitest.config.mjs
export default { test: { include: ['tools/phase-test/*.test.ts'], setupFiles: ['./vitest.setup.ts'], testTimeout: 60_000 } };

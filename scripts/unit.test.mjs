import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const session = new Map();
globalThis.sessionStorage = {
  getItem: key => session.get(key) ?? null,
  setItem: (key, value) => session.set(key, value),
  removeItem: key => session.delete(key),
};
const server = await createServer({
  mode: 'test',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, ws: false, watch: null },
});
after(() => server.close());

for (const [file, validation] of [
  ['foundations', 'runFoundationsValidation'],
  ['shell', 'runShellValidation'],
  ['aiml-threatintel', 'runAimlThreatIntelValidation'],
]) {
  test(file, async () => {
    const module = await server.ssrLoadModule(`/src/tests/unit/${file}.test.ts`);
    const result = await module[validation]();
    assert.equal(result.failed, 0, result.errors.join('\n'));
    assert.ok(result.passed > 0);
  });
}

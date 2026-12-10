const cache = require('../../src/cache/cache');

afterEach(() => cache.setClientForTests(null));

describe('cache connection handling', () => {
  test('close() quits AND disconnects, so a connection that never opened cannot keep a script alive', async () => {
    const calls = [];
    cache.setClientForTests({
      quit: async () => {
        calls.push('quit');
        throw new Error('Connection is closed.'); // what ioredis does on a connection that never opened
      },
      disconnect: () => calls.push('disconnect'),
    });

    await cache.close();

    expect(calls).toEqual(['quit', 'disconnect']);
  });

  test('close() with no client does nothing', async () => {
    await expect(cache.close()).resolves.toBeUndefined();
  });

  test('warmUp() returns at once when Redis is off or already connected', async () => {
    await expect(cache.warmUp()).resolves.toBeUndefined(); // tests never configure REDIS_URL
    cache.setClientForTests({ status: 'ready' });
    await expect(cache.warmUp()).resolves.toBeUndefined();
  });
});

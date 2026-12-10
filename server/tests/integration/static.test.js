const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

// The server can serve the built React app (that is how the Docker image works). To test that
// without a real build, we create a tiny fake one in a temporary folder and point STATIC_DIR at it.
// jest.isolateModules loads a FRESH copy of the app that reads that setting.

let dir;
let app;
let appWithoutBuild;

function loadApp(staticDir) {
  let loaded;
  process.env.STATIC_DIR = staticDir;
  jest.isolateModules(() => {
    loaded = require('../../src/app');
  });
  return loaded;
}

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sweety-static-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Sweety test page</title><div id="root"></div>');
  fs.mkdirSync(path.join(dir, 'assets'));
  fs.writeFileSync(path.join(dir, 'assets', 'app.js'), 'console.log("hello");');

  app = loadApp(dir);
  appWithoutBuild = loadApp(path.join(dir, 'does-not-exist'));
});

afterAll(() => {
  delete process.env.STATIC_DIR;
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('serving the built React app', () => {
  test('the home page is index.html', async () => {
    const res = await request(app).get('/');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('Sweety test page');
  });

  test('files from the build are served with the right type', async () => {
    const res = await request(app).get('/assets/app.js');

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/javascript/);
    expect(res.text).toContain('hello');
  });

  test.each(['/readings', '/reports', '/login', '/register', '/some/deep/page', '/reports?date=2026-10-15'])(
    'a React page address (%s) answers with index.html, so reloading it works',
    async (url) => {
      const res = await request(app).get(url);

      expect(res.status).toBe(200);
      expect(res.text).toContain('Sweety test page');
    },
  );
});

describe('the page fallback does not swallow errors', () => {
  test('a missing file (it has an extension) is a real 404, not index.html', async () => {
    const res = await request(app).get('/assets/missing.js');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route not found.' } });
  });

  test('an unknown API address is still the JSON 404', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route not found.' } });
  });

  test('API routes still answer normally', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', service: 'sweety-api' });
  });

  test('protected API routes still require a login (the fallback never hides them)', async () => {
    const res = await request(app).get('/api/readings');

    expect(res.status).toBe(401);
  });

  test('only GET requests get the page; a POST to a page address is a 404', async () => {
    const res = await request(app).post('/readings').send({});

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Route not found.');
  });
});

describe('without a build (normal development)', () => {
  test('the server serves no pages: the home page is the JSON 404', async () => {
    const res = await request(appWithoutBuild).get('/');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { message: 'Route not found.' } });
  });

  test('the API still works', async () => {
    const res = await request(appWithoutBuild).get('/api/health');

    expect(res.status).toBe(200);
  });
});

describe('security headers', () => {
  test('helmet headers are present on pages too', async () => {
    const res = await request(app).get('/');

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
  });

  test('over plain http the policy does not force https (so http://localhost works)', async () => {
    // cookieSecure is false in tests, which is the plain-http situation.
    const res = await request(app).get('/');

    expect(res.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');
  });
});

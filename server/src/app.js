const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const config = require('./config');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const readingRoutes = require('./routes/readings');
const reportRoutes = require('./routes/reports');
const profileRoutes = require('./routes/profile');
const doctorRoutes = require('./routes/doctor');
const myDoctorsRoutes = require('./routes/myDoctors');
const { errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        // The default tells browsers to upgrade every request to https. That is right behind
        // HTTPS, but breaks a plain-http demo such as http://localhost:4000, so only keep it
        // when the cookie is HTTPS-only too.
        'upgrade-insecure-requests': config.cookieSecure ? [] : null,
      },
    },
  }),
);
app.use(cors({ origin: config.clientOrigin, credentials: true }));
app.use(express.json());
app.use(cookieParser());

app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/readings', readingRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/doctor', doctorRoutes);
app.use('/api/my-doctors', myDoctorsRoutes);

// Serve the built React app when it is present (the Docker image puts it in `public/`).
// In development the Vite dev server does this instead, so this block does nothing there.
const indexFile = path.join(config.staticDir, 'index.html');
if (fs.existsSync(indexFile)) {
  app.use(express.static(config.staticDir));
  // React Router handles addresses like /readings in the browser. If the page is reloaded there,
  // the server must answer with index.html. Only for page requests: anything under /api, and
  // anything that looks like a file (it has an extension), keeps its normal 404.
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api') || path.extname(req.path)) return next();
    return res.sendFile(indexFile);
  });
}

app.use((req, res) => {
  res.status(404).json({ error: { message: 'Route not found.' } });
});

app.use(errorHandler); // must be last

module.exports = app;

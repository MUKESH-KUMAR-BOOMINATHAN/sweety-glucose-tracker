const AppError = require('../utils/AppError');
const config = require('../config');

// Express recognises an error handler by its 4 parameters. It must be registered last.
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let error = err;

  if (err.type === 'entity.parse.failed') {
    error = new AppError(400, 'Request body must be valid JSON.');
  } else if (err.code === '23505') {
    // Postgres unique violation that slipped past our own checks (e.g. a race).
    error = new AppError(409, 'That item already exists.');
  }

  const status = error.status || 500;
  if (status === 500) {
    console.error(err); // real bugs are logged on the server only
  }

  res.status(status).json({
    error: {
      message: status === 500 ? 'Something went wrong. Please try again.' : error.message,
      ...(error.field && { field: error.field }),
      ...(status === 500 && config.env === 'development' && { detail: err.message }),
    },
  });
}

module.exports = { errorHandler };

// An error that carries the HTTP status code and an optional field name,
// so the central error handler can turn it into a proper JSON response.
class AppError extends Error {
  constructor(status, message, field) {
    super(message);
    this.status = status;
    this.field = field;
  }
}

module.exports = AppError;

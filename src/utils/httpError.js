'use strict';

class HttpError extends Error {
  constructor(statusCode, message, options = null) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;

    if (Array.isArray(options)) {
      this.code = null;
      this.errors = options;
    } else if (options && typeof options === 'object') {
      this.code = options.code || null;
      this.errors = options.errors || null;
    } else {
      this.code = null;
      this.errors = null;
    }
  }
}

module.exports = HttpError;

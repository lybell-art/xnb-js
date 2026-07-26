export class XnbError extends Error {
  constructor(message: string = '') {
    super(message);
    this.name = 'XnbError';
    // captureStackTrace is V8-specific (Node.js/Chrome)
    if (Error.captureStackTrace) {
        Error.captureStackTrace(this, XnbError);
    }
  }
}

export class UnsupportedWindowSizeRange extends Error {
  constructor(message: string = '') {
    super(message);
    this.name = 'UnsupportedWindowSizeRange';
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, UnsupportedWindowSizeRange);
    }
  }
}

export default { UnsupportedWindowSizeRange, XnbError };
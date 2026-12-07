class AppError extends Error {
  status: number;
  // Optional machine-readable code (e.g. 'RUN_EXISTS') and extra fields, added to the JSON body.
  code?: string;
  details?: Record<string, unknown>;

  constructor(message: string, status = 400, code?: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export default AppError;

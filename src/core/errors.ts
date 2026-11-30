export class NotesError extends Error {
  constructor(
    public readonly code: 'validation' | 'storage' | 'conflict' | 'recovery',
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'NotesError';
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'An unexpected error occurred. Please retry.';
}

export function storageError(error: unknown): NotesError {
  if (error instanceof NotesError) return error;
  const name = typeof error === 'object' && error !== null && 'name' in error && typeof error.name === 'string' ? error.name : '';
  if (name === 'ConstraintError') {
    return new NotesError('validation', 'An item with this name already exists in this folder.', { cause: error });
  }
  if (name === 'QuotaExceededError') {
    return new NotesError('storage', 'Browser storage is full. Your changes have not been saved. Free some space and retry.', { cause: error });
  }
  return new NotesError('storage', 'Browser storage is unavailable. Keep this page open and retry; your changes have not been saved.', { cause: error });
}

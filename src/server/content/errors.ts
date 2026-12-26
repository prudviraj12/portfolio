import 'server-only';
import { AppError, type FieldErrors } from '../http/errors';

/** No entry with that kind and slug, or it was deleted. */
export class EntryNotFoundError extends AppError {
  override name = 'EntryNotFoundError';
  constructor() {
    super(404, 'not-found', 'There is no entry with that address.');
  }
}

/** Somebody else, or another tab, changed the entry first. Nothing was saved. */
export class EntryConflictError extends AppError {
  override name = 'EntryConflictError';
  constructor(message = 'This entry was changed somewhere else. Reload it, then make your change again.') {
    super(409, 'conflict', message);
  }
}

/** The text does not fit the content schema, or the action makes no sense for this entry. */
export class InvalidContentError extends AppError {
  override name = 'InvalidContentError';
  constructor(fields: FieldErrors, message = 'Some fields need attention.') {
    super(422, 'invalid', message, { fields });
  }
}

/** There is no database to read from or write to. */
export class StorageAbsentError extends AppError {
  override name = 'StorageAbsentError';
  constructor() {
    super(503, 'storage-unavailable', 'Storage is not available, so nothing was read or saved.');
  }
}

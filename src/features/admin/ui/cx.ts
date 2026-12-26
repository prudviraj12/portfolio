/** Everything `condition && 'name'` can produce when the condition does not hold. */
type Nothing = false | null | undefined | 0 | 0n | '';

/** Joins class names or ids and skips the empty ones. */
export const cx = (...names: readonly (string | Nothing)[]): string => names.filter(Boolean).join(' ');

import { formatDate, formatDateTime, type Moment } from './format';

/** A moment in Indian time, readable by people and by software. */
export function DateTime({ value, dayOnly = false }: { value: Moment; dayOnly?: boolean }) {
  const moment = new Date(value);
  const text = dayOnly ? formatDate(value) : formatDateTime(value);
  return Number.isNaN(moment.getTime()) ? (
    <span>{text}</span>
  ) : (
    <time dateTime={moment.toISOString()}>{text}</time>
  );
}

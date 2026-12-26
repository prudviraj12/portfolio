/** A moment as it comes from the database, from JSON or from the browser. */
export type Moment = Date | string | number;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* Only numbers are taken from Intl. Its month names differ between Node and browsers ("Sep", "Sept"). */
const CLOCK = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function inIndia(value: Moment): { date: string; time: string } | null {
  const moment = new Date(value);
  if (Number.isNaN(moment.getTime())) return null;
  const part = Object.fromEntries(CLOCK.formatToParts(moment).map(({ type, value: text }) => [type, text]));
  return {
    date: `${Number(part.day)} ${MONTHS[Number(part.month) - 1]} ${part.year}`,
    time: `${part.hour}:${part.minute}`,
  };
}

/** "26 Dec 2026, 14:05", always in Indian time, wherever the server or the browser is. */
export function formatDateTime(value: Moment): string {
  const moment = inIndia(value);
  return moment ? `${moment.date}, ${moment.time}` : 'Unknown time';
}

/** "26 Dec 2026", the calendar day in India at that moment. */
export function formatDate(value: Moment): string {
  return inIndia(value)?.date ?? 'Unknown date';
}

/** "1 message", "3 messages". Pass the plural when adding an s is not enough. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

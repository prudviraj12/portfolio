import 'server-only';
import { github } from '@/lib/stats';
// Read only the precise count in each public tooltip. Never infer it from the colour.
export function publicDays(markup: string) {
  const counts = new Map<string, number>();
  for (const [, id, raw] of markup.matchAll(
    /<tool-tip\b[^>]*\bfor="(contribution-day-component-\d+-\d+)"[^>]*>\s*(No|[\d,]+) contributions? on /gi,
  )) {
    if (id && raw) counts.set(id, raw.toLowerCase() === 'no' ? 0 : Number(raw.replaceAll(',', '')));
  }
  const days = [];
  for (const [tag] of markup.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const id = tag.match(/\bid="([^"]+)"/)?.[1];
    const date = tag.match(/data-date="([^"]+)"/)?.[1];
    if (!id || !date || !counts.has(id)) throw Error('Incomplete calendar');
    days.push({ date, count: counts.get(id)! });
  }
  if (!days.length) throw Error('Missing calendar');
  return github.shape.calendar.parse(days.sort((a, b) => a.date.localeCompare(b.date)).slice(-365));
}
export async function publicCalendar(login: string, signal: AbortSignal) {
  const response = await fetch('https://github.com/users/' + login + '/contributions', {
    headers: { 'Accept-Language': 'en' },
    redirect: 'error',
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw Error('Calendar unavailable');
  return publicDays(await response.text());
}

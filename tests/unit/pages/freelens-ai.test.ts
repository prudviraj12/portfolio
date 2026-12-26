import { describe, expect, it } from 'vitest';
import {
  AGENCIES,
  ask,
  bankOf,
  MISSING,
  MOST,
  NOTHING_LEARNED,
  QUESTIONS,
  retain,
} from '@/features/projects/freelens-ai/memory';

describe('recall', () => {
  it('uses only memories of the agency that asks', () => {
    for (const question of QUESTIONS) {
      const { used } = ask('northlight', question.id, NOTHING_LEARNED);
      const own = bankOf('northlight', NOTHING_LEARNED);
      expect(used.every((memory) => own.includes(memory))).toBe(true);
      expect(used.length).toBeLessThanOrEqual(MOST);
    }
  });
  it('lets every number in an answer point to a memory that was used', () => {
    const learned = retain('northlight', MISSING, NOTHING_LEARNED);
    for (const question of QUESTIONS) {
      const reply = ask('northlight', question.id, learned);
      expect(reply.known).toBe(true);
      const numbers = reply.parts.filter((part) => typeof part === 'number');
      expect(numbers.length).toBe(reply.used.length);
      for (const number of numbers) expect(reply.used[number]).toBeDefined();
    }
  });
  it('says that it does not know instead of guessing', () => {
    const reply = ask('northlight', 'approval', NOTHING_LEARNED);
    expect(reply).toMatchObject({ known: false, used: [] });
    expect(reply.parts.join(' ')).toContain('not sure');
    expect(reply.parts.join(' ')).not.toContain('Anya');
  });
});

describe('separate memories', () => {
  it('share nothing: the other agency cannot answer any of the questions', () => {
    const learned = retain('northlight', MISSING, NOTHING_LEARNED);
    for (const question of QUESTIONS) {
      const reply = ask('harbour', question.id, learned);
      expect(reply.known).toBe(false);
      expect(reply.parts.join(' ')).toContain(question.subject);
    }
    expect(bankOf('harbour', learned)).toEqual(AGENCIES[1]!.memories);
  });
  it('store a fact once', () => {
    const once = retain('northlight', MISSING, NOTHING_LEARNED);
    expect(retain('northlight', MISSING, once)).toBe(once);
    expect(NOTHING_LEARNED.northlight).toEqual([]);
  });
});

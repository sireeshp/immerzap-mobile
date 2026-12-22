import type { Template } from '@/shows/builder';
import { instructionFor, intentOf, pickTemplate, wantedCount } from '@/shows/chatPlan';

const t = (templateId: string, title: string): Template => ({
  templateId, title, description: '', minPlayers: 1, maxPlayers: 8, items: { label: 'question', min: 5, max: 30, fields: [] },
});
const all = [t('quiz', 'Trivia Quiz'), t('bluff', 'Bluff Game'), t('draw', 'Draw and Guess')];

test('picks a format only when the message names exactly one', () => {
  expect(pickTemplate('a quiz about cricket', all)?.templateId).toBe('quiz');
  expect(pickTemplate('a bluff round', all)?.templateId).toBe('bluff');
  expect(pickTemplate('something fun about cricket', all)).toBeUndefined();
  expect(pickTemplate('a quiz or a bluff', all)).toBeUndefined();
});

test('uses a number that fits the format, else ten', () => {
  expect(wantedCount('make 12 questions', 5, 30)).toBe(12);
  expect(wantedCount('make 100 questions', 5, 30)).toBe(10);
  expect(wantedCount('cricket history', 5, 30)).toBe(10);
  expect(wantedCount('cricket', 12, 30)).toBe(12);
});

test('short commands act, long messages are ideas', () => {
  expect(intentOf('Save')).toBe('save');
  expect(intentOf('submit it')).toBe('save');
  expect(intentOf('open a room')).toBe('host');
  expect(intentOf('change format')).toBe('format');
  expect(intentOf('a quiz about saving money for kids and families')).toBe('write');
  expect(intentOf('cricket history')).toBe('write');
});

test('the instruction keeps the idea and fits the limit', () => {
  expect(instructionFor('', 'cricket quiz', 500)).toBe('cricket quiz');
  const out = instructionFor('a quiz about cricket history', 'make it harder', 500);
  expect(out).toBe('a quiz about cricket history. Now: make it harder');
  expect(instructionFor('x'.repeat(600), 'make it harder', 100).length).toBeLessThanOrEqual(100);
  expect(instructionFor('x'.repeat(600), 'make it harder', 100)).toContain('make it harder');
});

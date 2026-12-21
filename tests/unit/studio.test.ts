import { autoTool, body, findTools, kindOfLink, layoutOf, missing, nextFor, summaryOf, valuesFor, type Input, type Tool } from '@/studio/tools';

const tool = (id: string, output_type: Tool['output_type'], available = true): Tool =>
  ({ id, title: id, description: '', credits_cost: 1, output_type, available });
const edit: Input[] = [
  { id: 'image', type: 'image_upload', label: 'Upload image', required: true },
  { id: 'instruction', type: 'text', label: 'Editing instruction', required: true },
  { id: 'strength', type: 'slider', label: 'Edit strength', default: 0.7 },
];

it('picks a tool from the words and the attached file', () => {
  expect(autoTool('A match day poster')).toBe('F01');
  expect(autoTool('a highlight reel of the final')).toBe('F20');
  expect(autoTool('write a story about the keeper')).toBe('F27');
  expect(autoTool('a song for the fans')).toBe('F14');
  expect(autoTool('animate it', { kind: 'image', url: 'u' })).toBe('F08');
  expect(autoTool('make the sky red', { kind: 'image', url: 'u' })).toBe('F02');
  expect(autoTool('add subtitles', { kind: 'video', url: 'u' })).toBe('F15');
});

it('puts the typed words and the file where the tool wants them', () => {
  const file = { kind: 'image' as const, url: 'https://x.test/a.png' };
  const at = layoutOf(edit, file);
  expect([at.prompt?.id, at.slot?.id, at.needed.length, at.options.map(i => i.id)]).toEqual(['instruction', 'image', 0, ['strength']]);
  const values = valuesFor(edit, ' red sky ', {}, file);
  expect(missing(edit, values)).toEqual([]);
  expect(body(edit, values)).toEqual({ image: file.url, instruction: 'red sky', strength: 0.7 });
});

it('asks for what is missing', () => {
  expect(layoutOf(edit).needed.map(i => i.id)).toEqual(['image']);
  expect(missing(edit, valuesFor(edit, '', {}))).toEqual(['Upload image', 'Editing instruction']);
});

it('never offers a tool that is switched off', () => {
  const tools = [tool('F01', 'image'), tool('F06', 'image', false), tool('F08', 'video'), tool('F25', 'text')];
  expect(findTools(tools, 'all', '').map(t => t.id)).toEqual(['F01', 'F08', 'F25']);
  expect(findTools(tools, 'chat', '').map(t => t.id)).toEqual(['F25']);
  expect(findTools(tools, 'story', '')).toEqual([]);
  expect(nextFor(tools, 'image', 'F01').map(t => t.id)).toEqual(['F08']);
});

it('tells a video or sound link from a picture', () => {
  expect(kindOfLink('https://x.test/a.MP4?sig=1')).toBe('video');
  expect(kindOfLink('https://x.test/a.mp3')).toBe('audio');
  expect(kindOfLink('https://x.test/a')).toBe('image');
});

it('titles a creation by what was asked, not by a setting or a link', () => {
  const job = { id: 'j', feature_id: 'F08', status: 'queued' };
  expect(summaryOf({ ...job, inputs_json: { duration: '5', image: 'https://x.test/a.png' }, prompt_summary: '5' })).toBe('');
  expect(summaryOf({ ...job, inputs_json: { duration: '5', motion_prompt: 'slow push in' } })).toBe('slow push in');
});

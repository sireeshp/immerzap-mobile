/** What the Studio knows about the server's tools: which one fits a request, and what each still needs. */

export type Kind = 'image' | 'video' | 'audio' | 'text';
export interface Tool {
  id: string; title: string; description: string; credits_cost: number; output_type: Kind; available: boolean;
}
export interface Input {
  id: string; type: string; label: string; required?: boolean; placeholder?: string;
  options?: { value: string; label: string }[]; min?: number; max?: number; default?: string | number;
}
export interface Job {
  id: string; feature_id: string; status: string; result_url?: string | null; error?: string | null;
  prompt_summary?: string | null; inputs_json?: Record<string, unknown> | null;
  credits_reserved?: number; credits_settled?: number | null; created_at?: string;
}
export interface Attached { kind: Kind; url: string; name?: string }

export const CATEGORIES = [
  { id: 'all', label: 'All' }, { id: 'image', label: 'Image' }, { id: 'video', label: 'Video' },
  { id: 'audio', label: 'Audio' }, { id: 'story', label: 'Story' }, { id: 'chat', label: 'Chat' },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];

export function categoryOf(t: Tool): Category {
  if (t.id === 'F25') return 'chat';
  return t.output_type === 'text' ? 'story' : t.output_type;
}

export function findTools(tools: Tool[], category: Category, search: string): Tool[] {
  const q = search.trim().toLowerCase();
  return tools.filter(t => t.available
    && (category === 'all' || categoryOf(t) === category)
    && (!q || `${t.title} ${t.description}`.toLowerCase().includes(q)));
}

/** "Auto": the tool that fits what was typed and attached. The person sees the choice and its price first. */
export function autoTool(text: string, attached?: Attached): string {
  const has = (re: RegExp) => re.test(text.toLowerCase());
  if (attached?.kind === 'video') {
    if (has(/subtitle|caption/)) return 'F15';
    if (has(/translat|dub/)) return 'F16';
    if (has(/highlight|reel/)) return 'F20';
    if (has(/replay/)) return 'F32';
    return 'F10';
  }
  if (attached?.kind === 'audio') return 'F11';
  if (attached) {
    if (has(/animat|video|clip|move/)) return 'F08';
    if (has(/upscal|sharp|\b4k\b|resolution/)) return 'F03';
    if (has(/background|cut ?out/)) return 'F04';
    if (has(/avatar/)) return 'F17';
    if (has(/try.?on|wear/)) return 'F21';
    return 'F02';
  }
  if (has(/highlight|reel/)) return 'F20';
  if (has(/subtitle/)) return 'F15';
  if (has(/translat|dub/)) return 'F16';
  if (has(/animat/)) return 'F08';
  if (has(/thumbnail/)) return 'F24';
  if (has(/poster|picture|image|photo|logo|drawing/)) return has(/360/) ? 'F19' : 'F01';
  if (has(/360|panorama/)) return 'F19';
  if (has(/podcast|audio.?drama/)) return 'F31';
  if (has(/music|song|anthem|beat|chant/)) return 'F14';
  if (has(/video|clip|movie|footage/)) return 'F07';
  if (has(/voice|narrat|read (this|it)|say\b/)) return 'F12';
  if (has(/story|fan.?fiction|chapter/)) return 'F27';
  return 'F01';
}

export const isFile = (i: Input) => i.type.endsWith('_upload');
export const fileKind = (i: Input) => i.type.replace('_upload', '') as Kind;

/** The file field an attached link fills, if this tool takes that kind of file. */
export const slotFor = (inputs: Input[], attached?: Attached) =>
  attached && inputs.find(i => isFile(i) && fileKind(i) === attached.kind);

/** The field the main text box writes to. */
export const promptField = (inputs: Input[]) =>
  inputs.find(i => i.type === 'text' && i.required) ?? inputs.find(i => i.type === 'text');

/** Split a tool's fields: the text box, what must also be filled in, and the extras under Options. */
export function layoutOf(inputs: Input[], attached?: Attached) {
  const prompt = promptField(inputs);
  const slot = slotFor(inputs, attached);
  const rest = inputs.filter(i => i !== prompt && i !== slot);
  return { prompt, slot, needed: rest.filter(i => i.required), options: rest.filter(i => !i.required) };
}

export function valuesFor(inputs: Input[], prompt: string, values: Record<string, string>, attached?: Attached) {
  const at = layoutOf(inputs, attached);
  return Object.fromEntries(inputs.map(i => {
    const v = i === at.prompt ? prompt : i === at.slot ? attached!.url : values[i.id] ?? String(i.default ?? '');
    return [i.id, v.trim()];
  }));
}

/** What is still missing, in the server's own field names; empty when it can be made. */
export const missing = (inputs: Input[], values: Record<string, string>) =>
  inputs.filter(i => i.required && !values[i.id]).map(i => i.label);

export function body(inputs: Input[], values: Record<string, string>) {
  return Object.fromEntries(inputs.filter(i => values[i.id])
    .map(i => [i.id, i.type === 'slider' ? Number(values[i.id]) : values[i.id]]));
}

export const kindOfLink = (url: string): Kind =>
  /\.(mp4|mov|m4v|webm|m3u8)(\?|#|$)/i.test(url) ? 'video' : /\.(mp3|wav|m4a|aac|ogg)(\?|#|$)/i.test(url) ? 'audio' : 'image';

const NEXT: Record<Kind, string[]> = {
  image: ['F08', 'F03', 'F04', 'F02'], video: ['F20', 'F15', 'F16', 'F10'], audio: ['F11'], text: [],
};
/** What a finished result can go into next. */
export const nextFor = (tools: Tool[], kind: Kind, madeBy: string) =>
  NEXT[kind].flatMap(id => tools.filter(t => t.id === id && t.available && id !== madeBy));

export const IDEAS = [
  { label: 'Make a poster', tool: 'F01', prompt: 'A match day poster, floodlit stadium' },
  { label: 'Animate a photo', tool: 'F08', prompt: '' },
  { label: 'Highlight reel', tool: 'F20', prompt: '' },
  { label: 'Write a story', tool: 'F27', prompt: '' },
];

export const running = (j: Job) => !['completed', 'failed', 'cancelled'].includes(j.status);
export const newestFirst = (jobs: Job[]) => [...jobs].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
/** The fields that hold what the person asked for, as opposed to a length, a style or a link. */
const WORDS = ['prompt', 'instruction', 'motion_prompt', 'scene_prompt', 'text', 'topic', 'message', 'scenario', 'match', 'characters', 'player_name', 'scene_1'];
export const summaryOf = (j: Job) => {
  if (!j.inputs_json) return j.prompt_summary ?? '';
  const asked = WORDS.map(k => j.inputs_json![k]).find(v => typeof v === 'string' && v);
  return typeof asked === 'string' ? asked : '';
};

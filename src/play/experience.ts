/** What the server says may sit around a piece of content, and the games for it. */
export interface Manifest { contentId: string; kind: string; surface: string; modules: { moduleId: string; title: string; zone: string }[] }
export interface PlaySection { sectionId: string; title: string; games: { gameId: string; title: string; playAt: string }[] }

// Under a match: the games about what is happening in it.
const WITH_A_MATCH = ['predictions', 'sports', 'fantasy'];

/** The sections to offer, or null when this content has no play to it at all. */
export function playSections(manifest: Manifest | undefined, menu: PlaySection[]): PlaySection[] | null {
  if (!manifest) return null;
  if (manifest.kind === 'sports_match') {
    const found = WITH_A_MATCH.flatMap(id => menu.filter(s => s.sectionId === id));
    return found.length ? found : null;
  }
  return manifest.modules.some(m => m.moduleId === 'game') && menu.length ? menu : null;
}

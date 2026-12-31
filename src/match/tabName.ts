/** The match page has no Play tab any more: a link that names "play" (or the old "bet") opens Predict. */
export const matchTab = (t: string): string => (t === 'play' || t === 'bet' ? 'predict' : t);

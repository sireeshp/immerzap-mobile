import { darkColors, lightColors, resolveColors, colors, saveThemeMode, savedThemeMode } from '@/theme/tokens';

describe('theme', () => {
  it('is dark unless told otherwise', () => {
    expect(resolveColors('dark')).toBe(darkColors);
    expect(resolveColors('system')).toBe(darkColors);
    expect(resolveColors('system', 'light')).toBe(lightColors);
    expect(resolveColors('light', 'dark')).toBe(lightColors);
    expect(colors.void).toBe(darkColors.void);
  });
  it('keeps the choice', () => {
    expect(savedThemeMode()).toBe('dark');
    expect(['restart', 'same', 'reloaded']).toContain(saveThemeMode('dark'));
  });
});

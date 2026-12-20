export const GITHUB_LANGUAGE_COLORS = {
  Assembly: '#6E4C13',
  Astro: '#ff5a03',
  'BibTeX Style': '#778899',
  C: '#555555',
  'C++': '#f34b7d',
  Go: '#00ADD8',
  Java: '#b07219',
  'Jupyter Notebook': '#DA5B0B',
  Lua: '#000080',
  Modelica: '#de1d31',
  Python: '#3572A5',
  Rust: '#dea584',
  Shell: '#89e051',
  TeX: '#3D6117',
  TypeScript: '#3178c6'
} as const satisfies Readonly<Record<string, string>>;

export const LANGUAGE_COLOR_FALLBACK = 'var(--text-faint)';

export function getLanguageColor(language: string | null | undefined): string {
  if (!language) return LANGUAGE_COLOR_FALLBACK;
  return (
    GITHUB_LANGUAGE_COLORS[language as keyof typeof GITHUB_LANGUAGE_COLORS] ??
    LANGUAGE_COLOR_FALLBACK
  );
}

import type { Category, Sample } from '../hooks/useAuroraView';

// Host values cross an IPC boundary and can differ from their TypeScript types.
export function validateCatalog(samples: Sample[], categories: Record<string, Category>): void {
  if (!Array.isArray(samples) || !categories || typeof categories !== 'object' || Array.isArray(categories)) {
    throw new TypeError('Invalid catalog payload');
  }
  for (const group of Object.values(categories)) {
    if (!group || typeof group.title !== 'string' || typeof group.description !== 'string') {
      throw new TypeError('Invalid sample category');
    }
  }
  const ids = new Set<string>();
  for (const sample of samples) {
    if (!sample || typeof sample.id !== 'string' || !sample.id || ids.has(sample.id)
      || typeof sample.title !== 'string' || typeof sample.description !== 'string'
      || typeof sample.source_file !== 'string' || typeof sample.category !== 'string'
      || !Object.hasOwn(categories, sample.category)
      || (sample.tags != null && (!Array.isArray(sample.tags) || !sample.tags.every(tag => typeof tag === 'string')))) {
      throw new TypeError('Invalid sample entry');
    }
    ids.add(sample.id);
  }
}

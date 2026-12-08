import fs from 'fs';
import path from 'path';
import { SEED_GUIDES } from '@/data/seed-guides';
import { OAuthGuide } from '@/lib/types';

const DATA_FILE = path.join(process.cwd(), 'data', 'generated-guides.json');
const TMP_DATA_FILE = '/tmp/oauth-guidebook-generated-guides.json';

function resolveDataFile(): string {
  try {
    const dir = path.dirname(DATA_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.accessSync(dir, fs.constants.W_OK);
    return DATA_FILE;
  } catch {
    return TMP_DATA_FILE;
  }
}

export function readGeneratedGuides(): OAuthGuide[] {
  for (const file of [DATA_FILE, TMP_DATA_FILE]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ file, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore malformed or unreadable file and continue
    }
  }
  return [];
}

export function getAllGuides(): OAuthGuide[] {
  const generated = readGeneratedGuides();
  const bySlug = new Map<string, OAuthGuide>();
  for (const g of SEED_GUIDES) {
    bySlug.set(g.slug, g);
  }
  for (const g of generated) {
    bySlug.set(g.slug, g);
  }
  return Array.from(bySlug.values()).sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );
}

export function getGuideBySlug(slug: string): OAuthGuide | undefined {
  const normalized = slug.toLowerCase().trim();
  return getAllGuides().find((g) => g.slug === normalized);
}

export function saveGeneratedGuide(guide: OAuthGuide): OAuthGuide {
  const file = resolveDataFile();
  const existing = readGeneratedGuides().filter((g) => g.slug !== guide.slug);
  const updated = [guide, ...existing];
  fs.writeFileSync(file, JSON.stringify(updated, null, 2), 'utf-8');
  return guide;
}

export function deleteGeneratedGuide(slug: string): boolean {
  const normalized = slug.toLowerCase().trim();
  let removed = false;
  for (const file of [DATA_FILE, TMP_DATA_FILE]) {
    try {
      if (fs.existsSync(/*turbopackIgnore: true*/ file)) {
        const raw = fs.readFileSync(/*turbopackIgnore: true*/ file, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const filtered = parsed.filter((g) => g.slug !== normalized);
          if (filtered.length !== parsed.length) {
            fs.writeFileSync(file, JSON.stringify(filtered, null, 2), 'utf-8');
            removed = true;
          }
        }
      }
    } catch {
      // Ignore unreadable/readonly file
    }
  }
  return removed;
}

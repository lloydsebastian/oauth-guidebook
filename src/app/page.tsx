import { getSessionIdFromCookies } from '@/lib/session';
import { getAllGuides } from '@/lib/store';
import { DirectoryClient } from '@/components/DirectoryClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessionId = await getSessionIdFromCookies();
  const guides = await getAllGuides(sessionId);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <DirectoryClient initialGuides={guides} />
    </main>
  );
}

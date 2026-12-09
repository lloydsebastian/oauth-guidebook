import { extractUserIdFromSession } from '@/lib/auth';
import { getSessionIdFromCookies } from '@/lib/session';
import { findUserById, getAllGuides } from '@/lib/store';
import { DirectoryClient } from '@/components/DirectoryClient';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const sessionId = await getSessionIdFromCookies();
  const userId = extractUserIdFromSession(sessionId);
  const user = userId ? await findUserById(userId) : null;
  const isAuthenticated = Boolean(user);
  const guides = await getAllGuides(isAuthenticated ? sessionId : null);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <DirectoryClient
        initialGuides={guides}
        isAuthenticated={isAuthenticated}
      />
    </main>
  );
}

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { McpClient } from '@/components/McpClient';

export default function McpPage() {
  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
      <Link
        href="/"
        className="mb-6 inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to OAuth Library
      </Link>

      <McpClient />
    </main>
  );
}

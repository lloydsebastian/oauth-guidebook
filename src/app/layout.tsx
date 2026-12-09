import type { Metadata } from 'next';
import Link from 'next/link';
import { AuthStatusNav } from '@/components/AuthStatusNav';
import './globals.css';

export const metadata: Metadata = {
  title: 'OAuth Guidebook · Agent-Ready OAuth Setup & Approval Guides',
  description:
    'Clear, evidence-backed OAuth app setup and approval guides for AI agent builders, plus a live research agent and MCP server.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
            <Link href="/" className="flex items-center gap-2 font-bold text-slate-900">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
                OA
              </span>
              <span>OAuth Guidebook</span>
            </Link>
            <nav className="flex items-center gap-3 text-xs font-medium text-slate-600">
              <Link href="/" className="hover:text-slate-900">
                Library
              </Link>
              <Link
                href="/mcp"
                className="rounded-md bg-indigo-50 px-2.5 py-1 text-indigo-700 hover:bg-indigo-100"
              >
                MCP Server
              </Link>
              <AuthStatusNav />
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}

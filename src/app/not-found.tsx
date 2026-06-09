import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-3xl font-bold text-navy">Page not found</h1>
      <p className="text-sm text-gray-600">
        That page doesn&apos;t exist or you don&apos;t have access to it.
      </p>
      <Link
        href="/dashboard"
        className="rounded-md bg-royal px-4 py-2 text-sm font-medium text-white hover:opacity-90"
      >
        Go home
      </Link>
    </main>
  );
}

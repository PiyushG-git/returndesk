import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-center">
      <h1 className="text-xl font-bold">Page not found</h1>
      <Link href="/requests" className="text-indigo-700 hover:underline">
        Go to return requests
      </Link>
    </div>
  );
}

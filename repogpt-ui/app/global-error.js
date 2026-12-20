'use client';

export default function GlobalError({ error, reset }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col items-center justify-center bg-black text-white p-6 font-mono">
        <h2 className="text-xl font-bold mb-4">Application Error</h2>
        <p className="text-sm text-zinc-400 mb-6 max-w-md text-center">
          {error?.message || "An unexpected error occurred."}
        </p>
        <button
          onClick={() => reset()}
          className="px-4 py-2 rounded bg-white text-black text-sm font-semibold hover:bg-zinc-200 transition"
        >
          Try again
        </button>
      </body>
    </html>
  );
}


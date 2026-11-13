'use client';

// The error page says whose problem it is: ours. What the visitor typed in a form on the page before is not lost by
// going back.
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="min-h-[60vh] grid place-items-center p-6 text-center">
      <div>
        <h1 className="text-3xl font-bold mb-2">Something went wrong on our side</h1>
        <p className="text-gray-600 mb-6">It is not something you did. Try again, and if it happens twice, write to us and we will sort it out.</p>
        <button onClick={reset} className="px-6 py-3 bg-[#0A0A0A] text-white font-medium">Try again</button>
      </div>
    </main>
  );
}

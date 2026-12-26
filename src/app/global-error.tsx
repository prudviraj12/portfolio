'use client';

/** Last resort when even the layout fails. Deliberately free of dependencies. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeContent: 'center',
          gap: 16,
          padding: 24,
          background: '#080808',
          color: '#f5f5f7',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <title>Something went wrong</title>
        <h1 style={{ margin: 0 }}>Something went wrong.</h1>
        <p style={{ margin: 0 }}>Please try again in a moment.</p>
        <button
          type="button"
          onClick={reset}
          style={{
            justifySelf: 'start',
            minHeight: 44,
            padding: '0 20px',
            borderRadius: 22,
            border: 0,
            background: '#f5f5f7',
            color: '#080808',
            font: 'inherit',
          }}
        >
          Try again
        </button>
      </body>
    </html>
  );
}

"use client";

import { useEffect, useRef, useState } from "react";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const latestRequest = useRef(0);
  const copiedTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copiedTimeout.current) {
        clearTimeout(copiedTimeout.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    const requestId = ++latestRequest.current;

    if (copiedTimeout.current) {
      clearTimeout(copiedTimeout.current);
      copiedTimeout.current = null;
    }

    setError("");
    setCopied(false);

    try {
      await navigator.clipboard.writeText(text);

      if (requestId !== latestRequest.current) return;

      setCopied(true);

      copiedTimeout.current = setTimeout(() => {
        if (requestId === latestRequest.current) {
          setCopied(false);
        }
        copiedTimeout.current = null;
      }, 2000);
    } catch (err) {
      if (requestId !== latestRequest.current) return;

      console.error("Failed to copy text", err);
      setError("Couldn't copy automatically. Please copy the invite code manually.");
    }
  };

  return (
    <div>
      <button
        type="button"
        onClick={handleCopy}
        className="px-3 py-1 bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 rounded text-xs font-mono transition-colors"
      >
        {copied ? "Copied! ✓" : label}
      </button>
      {error && (
        <p role="alert" className="mt-1 text-xs text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

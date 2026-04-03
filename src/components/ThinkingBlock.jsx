import { useState } from "react";
import Markdown from "react-markdown";

export default function ThinkingBlock({ thinking, isThinking }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="mb-2 border-l-2 border-gray-600 pl-3">
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-xs text-gray-400 hover:text-gray-300 flex items-center gap-1 transition"
      >
        <span className={`transition-transform ${expanded ? "rotate-90" : ""}`}>▶</span>
        <span>Thought process</span>
        {isThinking && (
          <span className="inline-flex gap-0.5 ml-1">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="w-1 h-1 bg-gray-400 rounded-full animate-bounce"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </span>
        )}
      </button>
      {expanded && (
        <div className="mt-1 text-xs text-gray-400 prose prose-invert prose-xs max-w-none">
          <Markdown>{thinking}</Markdown>
        </div>
      )}
    </div>
  );
}

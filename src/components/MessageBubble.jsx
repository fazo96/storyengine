import Markdown from "react-markdown";
import ThinkingBlock from "./ThinkingBlock";

function LoadingDots() {
  return (
    <div className="flex gap-1 py-2">
      {[0, 1, 2].map((i) => (
        <span
          key={i}
          className="w-2 h-2 bg-gray-400 rounded-full animate-bounce"
          style={{ animationDelay: `${i * 0.15}s` }}
        />
      ))}
    </div>
  );
}

function StreamingCursor() {
  return (
    <span className="inline-block w-2 h-4 ml-1 bg-gray-400 rounded-sm animate-pulse align-middle" />
  );
}

export default function MessageBubble({ role, content, thinking, isStreaming, compaction }) {
  const isUser = role === "user";
  const isEmpty = !content || content.trim() === "";
  const hasThinking = thinking && thinking.trim() !== "";
  const isActivelyThinking = isStreaming && hasThinking && isEmpty;

  if (compaction) {
    return (
      <div className="flex justify-start">
        <div className="max-w-[85%] rounded-lg border border-indigo-500/40 bg-indigo-950/40 overflow-hidden">
          <div className="bg-indigo-900/50 px-4 py-1.5 text-xs font-semibold text-indigo-300 uppercase tracking-wide">
            Story Summary
          </div>
          <div className="px-4 py-2 prose prose-invert prose-sm text-gray-200">
            {isStreaming && isEmpty ? (
              <LoadingDots />
            ) : (
              <>
                <Markdown>{content}</Markdown>
                {isStreaming && <StreamingCursor />}
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
      <div
        className={`max-w-[75%] rounded-lg px-4 py-2 prose prose-invert prose-sm ${
          isUser
            ? "bg-indigo-600 text-white"
            : "bg-gray-700 text-gray-100"
        }`}
      >
        {hasThinking && (
          <ThinkingBlock thinking={thinking} isThinking={isActivelyThinking} />
        )}
        {isStreaming && isEmpty && !hasThinking ? (
          <LoadingDots />
        ) : (
          <>
            <Markdown>{content}</Markdown>
            {isStreaming && <StreamingCursor />}
          </>
        )}
      </div>
    </div>
  );
}

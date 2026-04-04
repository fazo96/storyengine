import Markdown, { defaultUrlTransform } from "react-markdown";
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

function LorebookImg({ src, alt, lorebook, node, ...props }) {
  if (src?.startsWith("lorebook:")) {
    const entryName = decodeURIComponent(src.slice("lorebook:".length)).trim();
    const entry = lorebook?.find((e) => e.name.toLowerCase() === entryName.toLowerCase());
    if (entry?.image) {
      return <img src={entry.image} alt={alt || entryName} className="rounded-lg max-w-full" />;
    }
    return null;
  }
  return <img src={src} alt={alt} {...props} />;
}

function preprocessLorebookImages(text) {
  if (!text) return text;
  return text.replace(/!\[([^\]]*)\]\(lorebook:\s*([^)]+)\)/g, (_, alt, name) =>
    `![${alt}](lorebook:${encodeURIComponent(name.trim())})`
  );
}

export default function MessageBubble({ role, content, thinking, isStreaming, compaction, lorebook }) {
  const isUser = role === "user";
  const isEmpty = !content || content.trim() === "";
  const hasThinking = thinking && thinking.trim() !== "";
  const isActivelyThinking = isStreaming && hasThinking && isEmpty;
  const markdownComponents = {
    img: (props) => <LorebookImg {...props} lorebook={lorebook} />,
  };
  const urlTransform = (url) => {
    if (url.startsWith("lorebook:")) return url;
    return defaultUrlTransform(url);
  };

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
                <Markdown components={markdownComponents} urlTransform={urlTransform}>{preprocessLorebookImages(content)}</Markdown>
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
            <Markdown components={markdownComponents} urlTransform={urlTransform}>{preprocessLorebookImages(content)}</Markdown>
            {isStreaming && <StreamingCursor />}
          </>
        )}
      </div>
    </div>
  );
}

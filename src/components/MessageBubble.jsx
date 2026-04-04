import { useState } from "react";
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

function LorebookImg({ src, alt, lorebook, sessionId, node, ...props }) {
  if (src?.startsWith("lorebook:")) {
    const entryName = decodeURIComponent(src.slice("lorebook:".length)).trim();
    const entry = lorebook?.find((e) => e.name.toLowerCase() === entryName.toLowerCase());
    if (entry?.imageUrl) {
      return <img src={entry.imageUrl} alt={alt || entryName} className="rounded-lg max-w-full" />;
    }
    if (entry?.hasImage && sessionId) {
      const url = `/api/sessions/${sessionId}/lorebook/${encodeURIComponent(entry.name)}/image`;
      return <img src={url} alt={alt || entryName} className="rounded-lg max-w-full" />;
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

function parseCharTags(text) {
  if (!text) return [{ type: "text", content: text }];

  const segments = [];
  let remaining = text;

  const closedRe = /<char\s+name="([^"]+)">([\s\S]*?)<\/char>/g;
  let lastIndex = 0;
  let match;

  while ((match = closedRe.exec(remaining)) !== null) {
    if (match.index > lastIndex) {
      const before = remaining.slice(lastIndex, match.index);
      if (before.trim()) segments.push({ type: "text", content: before });
    }
    segments.push({ type: "char", name: match[1], content: match[2] });
    lastIndex = closedRe.lastIndex;
  }

  const tail = remaining.slice(lastIndex);

  const unclosedRe = /<char\s+name="([^"]+)">([\s\S]*)$/;
  const unclosedMatch = tail.match(unclosedRe);

  if (unclosedMatch) {
    const beforeUnclosed = tail.slice(0, unclosedMatch.index);
    if (beforeUnclosed.trim()) segments.push({ type: "text", content: beforeUnclosed });
    segments.push({ type: "char", name: unclosedMatch[1], content: unclosedMatch[2] });
  } else if (tail.trim()) {
    segments.push({ type: "text", content: tail });
  }

  return segments.length > 0 ? segments : [{ type: "text", content: text }];
}

function AvatarPopup({ src, alt, onClose }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={onClose}>
      <img src={src} alt={alt} className="max-w-[90vw] max-h-[90vh] rounded-lg object-contain" />
    </div>
  );
}

function CharacterSegment({ name, content, lorebook, sessionId, markdownComponents, urlTransform, onAvatarClick }) {
  const entry = lorebook?.find((e) => e.name.toLowerCase() === name.toLowerCase());
  let avatarSrc = null;
  if (entry?.imageUrl) {
    avatarSrc = entry.imageUrl;
  } else if (entry?.hasImage && sessionId) {
    avatarSrc = `/api/sessions/${sessionId}/lorebook/${encodeURIComponent(entry.name)}/image`;
  }

  return (
    <div className="my-1 first:mt-0 last:mb-0 grid grid-cols-[4.5rem_1fr] gap-2 items-start">
      <div className="flex items-start -mt-0.5">
        {avatarSrc ? (
          <button type="button" className="cursor-pointer flex-shrink-0" onClick={() => onAvatarClick(avatarSrc, name)}>
            <img src={avatarSrc} alt={name} className="w-18 h-18 rounded-md object-cover" />
          </button>
        ) : (
          <div className="w-18 h-18 rounded-md bg-indigo-600 flex items-center justify-center text-xl font-bold text-white flex-shrink-0">
            {name.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className="min-w-0">
        <span className="text-xs font-semibold text-indigo-300">{name}</span>
        <div className="prose prose-invert prose-sm">
          <Markdown components={markdownComponents} urlTransform={urlTransform}>
            {preprocessLorebookImages(content)}
          </Markdown>
        </div>
      </div>
    </div>
  );
}

export default function MessageBubble({ role, content, thinking, isStreaming, compaction, lorebook, sessionId }) {
  const [popupAvatar, setPopupAvatar] = useState(null);
  const isUser = role === "user";
  const isEmpty = !content || content.trim() === "";
  const hasThinking = thinking && thinking.trim() !== "";
  const isActivelyThinking = isStreaming && hasThinking && isEmpty;
  const markdownComponents = {
    img: (props) => <LorebookImg {...props} lorebook={lorebook} sessionId={sessionId} />,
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

  const segments = !isUser && content ? parseCharTags(content) : null;
  const hasCharTags = segments?.some((s) => s.type === "char");

  const renderContent = () => {
    if (isStreaming && isEmpty && !hasThinking) return <LoadingDots />;

    if (!isUser && hasCharTags) {
      return (
        <>
          {segments.map((seg, i) =>
            seg.type === "char" ? (
              <CharacterSegment
                key={i}
                name={seg.name}
                content={seg.content}
                lorebook={lorebook}
                sessionId={sessionId}
                markdownComponents={markdownComponents}
                urlTransform={urlTransform}
                onAvatarClick={(src, alt) => setPopupAvatar({ src, alt })}
              />
            ) : (
              <Markdown key={i} components={markdownComponents} urlTransform={urlTransform}>
                {preprocessLorebookImages(seg.content)}
              </Markdown>
            )
          )}
          {isStreaming && <StreamingCursor />}
        </>
      );
    }

    return (
      <>
        <Markdown components={markdownComponents} urlTransform={urlTransform}>{preprocessLorebookImages(content)}</Markdown>
        {isStreaming && <StreamingCursor />}
      </>
    );
  };

  return (
    <>
      {popupAvatar && (
        <AvatarPopup src={popupAvatar.src} alt={popupAvatar.alt} onClose={() => setPopupAvatar(null)} />
      )}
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
          {renderContent()}
        </div>
      </div>
    </>
  );
}

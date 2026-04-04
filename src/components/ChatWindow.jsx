import { useState, useRef, useEffect } from "react";
import MessageBubble from "./MessageBubble";
import DebugBar from "./DebugBar";

function ToolResultBubble({ message }) {
  const isSuccess = message.result === "heads";
  return (
    <div className="flex justify-start">
      <div
        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
          isSuccess
            ? "bg-emerald-900/50 text-emerald-300"
            : "bg-red-900/50 text-red-300"
        }`}
      >
        <span>{isSuccess ? "+" : "-"}</span>
        <span>{message.action} — {isSuccess ? "success" : "failure"}</span>
      </div>
    </div>
  );
}

function LorebookToolBubble({ message }) {
  if (message.tool === "lorebook_read") {
    const found = !message.error;
    return (
      <div className="flex justify-start">
        <div
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium ${
            found ? "bg-blue-900/50 text-blue-300" : "bg-gray-700/50 text-gray-400"
          }`}
        >
          <span>{found ? "\u{1F4D6}" : "?"}</span>
          <span>
            {found
              ? `Read "${message.name}"`
              : `Lorebook entry not found`}
          </span>
        </div>
      </div>
    );
  }
  // lorebook_write
  return (
    <div className="flex justify-start">
      <div className="inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium bg-purple-900/50 text-purple-300">
        <span>{message.action === "created" ? "+" : "\u{270F}\u{FE0F}"}</span>
        <span>{message.action === "created" ? "Created" : "Updated"} "{message.name}"</span>
      </div>
    </div>
  );
}

export default function ChatWindow({ messages, onSend, onExit, isStreaming, metrics, totalCost, onOpenSettings, contextLimitReached, onCompact, isCompacting, title, onTitleChange, lorebook, sessionId }) {
  const [input, setInput] = useState("");
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState("");
  const titleInputRef = useRef(null);
  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (input.trim() && !isStreaming) {
      onSend(input.trim());
      setInput("");
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  return (
    <div className="h-screen bg-gray-900 flex flex-col max-w-3xl mx-auto">
      <header className="bg-gray-800 px-4 py-3 flex items-center justify-between shadow shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {editingTitle ? (
            <input
              ref={titleInputRef}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={() => {
                if (titleDraft.trim()) onTitleChange?.(titleDraft.trim());
                setEditingTitle(false);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") { e.target.blur(); }
                if (e.key === "Escape") { setEditingTitle(false); }
              }}
              className="bg-gray-700 text-white font-bold text-lg rounded px-2 py-0.5 focus:outline-none focus:ring-2 focus:ring-indigo-500 min-w-0"
            />
          ) : (
            <>
              <h1 className="text-white font-bold text-lg truncate">{title || "StoryEngine"}</h1>
              {onTitleChange && (
                <button
                  onClick={() => { setTitleDraft(title || ""); setEditingTitle(true); setTimeout(() => titleInputRef.current?.focus(), 0); }}
                  className="text-gray-500 hover:text-gray-300 transition shrink-0"
                  title="Edit title"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                    <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                  </svg>
                </button>
              )}
            </>
          )}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={onCompact}
            disabled={isCompacting || isStreaming}
            className="text-gray-400 hover:text-white disabled:opacity-30 transition"
            title="Compact story"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M4 3a1 1 0 011-1h10a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V3zm0 6a1 1 0 011-1h10a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V9zm1 5a1 1 0 00-1 1v2a1 1 0 001 1h10a1 1 0 001-1v-2a1 1 0 00-1-1H5z" clipRule="evenodd" />
            </svg>
          </button>
          <button
            onClick={onOpenSettings}
            className="text-gray-400 hover:text-white transition"
            title="Settings"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" />
            </svg>
          </button>
          <button
            onClick={onExit}
            className="text-gray-400 hover:text-white text-sm transition"
          >
            Menu
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.map((msg, i) =>
          msg.role === "tool" && (msg.tool === "lorebook_read" || msg.tool === "lorebook_write") ? (
            <LorebookToolBubble key={i} message={msg} />
          ) : msg.role === "tool" ? (
            <ToolResultBubble key={i} message={msg} />
          ) : (
            <MessageBubble
              key={i}
              role={msg.role}
              content={msg.content}
              thinking={msg.thinking}
              compaction={msg.compaction}
              isStreaming={(isStreaming || (isCompacting && msg.compaction)) && i === messages.length - 1 && msg.role === "assistant"}
              lorebook={lorebook}
              sessionId={sessionId}
            />
          )
        )}
        <div ref={bottomRef} />
      </div>

      <DebugBar metrics={metrics} totalCost={totalCost} messageCount={messages.length} />

      {contextLimitReached && (
        <div className="bg-amber-900/60 text-amber-200 text-sm px-4 py-3 text-center space-y-2">
          <p>Context limit reached ({metrics?.usage?.total_tokens?.toLocaleString()} tokens). Compact the story to continue playing — the AI will summarize the conversation so far, freeing up context space.</p>
          <button
            onClick={onCompact}
            disabled={isCompacting}
            className="bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-sm font-semibold px-4 py-1.5 rounded-lg transition"
          >
            {isCompacting ? "Compacting..." : "Compact Story"}
          </button>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-gray-800 p-4 flex gap-2 shrink-0"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={isCompacting ? "Compacting story..." : contextLimitReached ? "Context limit reached" : "Type a message..."}
          rows={1}
          disabled={contextLimitReached || isCompacting}
          className="flex-1 bg-gray-700 text-white rounded-lg p-3 resize-none focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-40"
        />
        <button
          type="submit"
          disabled={!input.trim() || isStreaming || isCompacting || contextLimitReached}
          className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white font-semibold py-2 px-4 rounded-lg transition"
        >
          Send
        </button>
      </form>
    </div>
  );
}

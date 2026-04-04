import { useState, useCallback, useEffect, useRef } from "react";
import ChatWindow from "./components/ChatWindow";
import SettingsModal from "./components/SettingsModal";
import Launcher from "./components/Launcher";

export default function App() {
  const [view, setView] = useState("launcher");
  const [sessionId, setSessionId] = useState(null);
  const [cart, setCart] = useState(null);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [messages, setMessages] = useState([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [metrics, setMetrics] = useState(null);
  const [settings, setSettings] = useState({ model: "zai-org/glm-5:thinking", maxContextTokens: 18000 });
  const [showSettings, setShowSettings] = useState(false);
  const [contextLimitReached, setContextLimitReached] = useState(false);
  const [isCompacting, setIsCompacting] = useState(false);
  const [createdAt, setCreatedAt] = useState(null);
  const [totalCost, setTotalCost] = useState(0);
  const [lorebook, setLorebook] = useState([]);
  const saveTimeout = useRef(null);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then((s) => {
      if (s?.model) setSettings(s);
    }).catch(() => {});
  }, []);

  const persistSession = (msgs, prompt, lb) => {
    if (!sessionId || !cart || msgs.length <= 1) return;
    clearTimeout(saveTimeout.current);
    saveTimeout.current = setTimeout(() => {
      fetch(`/api/sessions/${sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: sessionId,
          cart,
          messages: msgs,
          systemPrompt: prompt,
          lorebook: lb,
          metrics,
          totalCost,
          createdAt,
          updatedAt: new Date().toISOString(),
        }),
      }).catch(() => {});
    }, 500);
  };

  const handleStartGame = (parsedCart) => {
    const id = crypto.randomUUID().slice(0, 8);
    const prompt = parsedCart.systemPrompt + "\n\n## Scenario\n\n" + parsedCart.scenario;
    const initialMessages = [{ role: "assistant", content: parsedCart.firstMessage }];
    const initialLorebook = parsedCart.lorebook || [];
    const now = new Date().toISOString();

    setSessionId(id);
    setCart(parsedCart);
    setSystemPrompt(prompt);
    setMessages(initialMessages);
    setLorebook(initialLorebook);
    setMetrics(null);
    setTotalCost(0);
    setContextLimitReached(false);
    setCreatedAt(now);
    setView("game");

    fetch(`/api/sessions/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        cart: parsedCart,
        messages: initialMessages,
        systemPrompt: prompt,
        lorebook: initialLorebook,
        totalCost: 0,
        createdAt: now,
        updatedAt: now,
      }),
    }).catch(() => {});
  };

  const handleResumeGame = (session) => {
    setSessionId(session.id);
    setCart(session.cart);
    setSystemPrompt(session.systemPrompt);
    setMessages(session.messages);
    setLorebook(session.lorebook || []);
    setMetrics(session.metrics || null);
    setTotalCost(session.totalCost || 0);
    setContextLimitReached(false);
    setCreatedAt(session.createdAt);
    setView("game");
  };

  const handleTitleChange = (newName) => {
    const updatedCart = cart ? { ...cart, name: newName } : cart;
    setCart(updatedCart);
    if (sessionId && updatedCart) {
      fetch(`/api/sessions/${sessionId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: sessionId,
          cart: updatedCart,
          messages,
          systemPrompt,
          lorebook,
          metrics,
          totalCost,
          createdAt,
          updatedAt: new Date().toISOString(),
        }),
      }).catch(() => {});
    }
  };

  const handleExit = () => {
    setView("launcher");
    setSessionId(null);
    setCart(null);
    setMessages([]);
    setLorebook([]);
    setSystemPrompt("");
    setIsStreaming(false);
    setMetrics(null);
    setTotalCost(0);
    setContextLimitReached(false);
    setCreatedAt(null);
  };

  const sendMessage = useCallback(
    async (text) => {
      if (metrics?.usage?.total_tokens >= settings.maxContextTokens) {
        setContextLimitReached(true);
        return;
      }

      const userMessage = { role: "user", content: text };
      const updatedMessages = [...messages, userMessage];
      setMessages([...updatedMessages, { role: "assistant", content: "", thinking: "" }]);
      setIsStreaming(true);
      let currentLorebook = lorebook;

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: updatedMessages, systemPrompt, model: settings.model, lorebook, sessionId }),
        });

        if (!response.ok) throw new Error("API request failed");

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let assistantContent = "";
        let assistantThinking = "";
        let pendingMessages = [];
        let currentEvent = "message";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop();

          for (const line of lines) {
            const trimmed = line.trim();

            if (trimmed.startsWith("event: ")) {
              currentEvent = trimmed.slice(7);
              continue;
            }

            if (!trimmed.startsWith("data: ")) continue;
            const data = trimmed.slice(6);
            if (data === "[DONE]") break;

            try {
              const parsed = JSON.parse(data);

              if (currentEvent === "lorebook") {
                currentLorebook = parsed;
                setLorebook(parsed);
                currentEvent = "message";
                continue;
              }

              if (currentEvent === "metrics") {
                setMetrics(parsed);
                setTotalCost(prev => prev + (parsed.cost || 0));
                currentEvent = "message";
                continue;
              }

              if (currentEvent === "tool") {
                if (assistantContent || assistantThinking) {
                  pendingMessages.push({ role: "assistant", content: assistantContent, thinking: assistantThinking });
                }
                pendingMessages.push({ role: "tool", ...parsed });
                assistantContent = "";
                assistantThinking = "";
                currentEvent = "message";
                setMessages([...updatedMessages, ...pendingMessages, { role: "assistant", content: "", thinking: "" }]);
                continue;
              }

              const reasoning = parsed.choices?.[0]?.delta?.reasoning;
              if (reasoning) {
                assistantThinking += reasoning;
              }
              const delta = parsed.choices?.[0]?.delta?.content;
              if (delta) {
                assistantContent += delta;
              }
              if (reasoning || delta) {
                setMessages([
                  ...updatedMessages,
                  ...pendingMessages,
                  { role: "assistant", content: assistantContent, thinking: assistantThinking },
                ]);
              }
            } catch {
              // skip malformed JSON chunks
            }

            currentEvent = "message";
          }
        }

        if (assistantContent || assistantThinking) {
          pendingMessages.push({ role: "assistant", content: assistantContent, thinking: assistantThinking });
        }
        const finalMessages = [...updatedMessages, ...pendingMessages];
        setMessages(finalMessages);
        persistSession(finalMessages, systemPrompt, currentLorebook);
      } catch (err) {
        console.error("Stream error:", err);
        const errorMessages = [
          ...updatedMessages,
          { role: "assistant", content: "Error: Failed to get response." },
        ];
        setMessages(errorMessages);
        persistSession(errorMessages, systemPrompt, currentLorebook);
      } finally {
        setIsStreaming(false);
      }
    },
    [messages, systemPrompt, settings, metrics, sessionId, cart, totalCost, lorebook]
  );

  const compactSession = useCallback(async () => {
    setIsCompacting(true);
    setMessages([{ role: "assistant", content: "", compaction: true }]);
    try {
      const response = await fetch("/api/compact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages, systemPrompt, model: settings.model }),
      });

      if (!response.ok) throw new Error("Compact request failed");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let summaryContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop();

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);
          if (data === "[DONE]") break;

          try {
            const parsed = JSON.parse(data);
            const delta = parsed.choices?.[0]?.delta?.content;
            if (delta) {
              summaryContent += delta;
              setMessages([{ role: "assistant", content: summaryContent, compaction: true }]);
            }
          } catch {}
        }
      }

      if (summaryContent) {
        const compactedMessages = [{ role: "assistant", content: summaryContent, compaction: true }];
        setMessages(compactedMessages);
        setContextLimitReached(false);
        setMetrics(prev => prev ? { ...prev, usage: null } : null);
        persistSession(compactedMessages, systemPrompt, lorebook);
      }
    } catch (err) {
      console.error("Compaction error:", err);
    } finally {
      setIsCompacting(false);
    }
  }, [messages, systemPrompt, settings.model, sessionId, cart]);

  const handleSaveSettings = (newSettings) => {
    setSettings(newSettings);
    setShowSettings(false);
    fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newSettings),
    }).catch(() => {});
  };

  if (view === "launcher") {
    return <Launcher onStartGame={handleStartGame} onResumeGame={handleResumeGame} />;
  }

  return (
    <>
      <ChatWindow
        messages={messages}
        onSend={sendMessage}
        onExit={handleExit}
        isStreaming={isStreaming}
        metrics={metrics}
        totalCost={totalCost}
        onOpenSettings={() => setShowSettings(true)}
        contextLimitReached={contextLimitReached}
        onCompact={compactSession}
        isCompacting={isCompacting}
        title={cart?.name}
        onTitleChange={handleTitleChange}
        lorebook={lorebook}
        sessionId={sessionId}
      />
      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={handleSaveSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </>
  );
}

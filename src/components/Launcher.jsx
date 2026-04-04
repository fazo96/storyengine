import { useState, useEffect } from "react";

export default function Launcher({ onStartGame, onResumeGame }) {
  const [carts, setCarts] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      fetch("/api/carts").then((r) => r.json()),
      fetch("/api/sessions").then((r) => r.json()),
    ])
      .then(([c, s]) => {
        setCarts(c);
        setSessions(s);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(fetchData, []);

  const handleDownload = (cart) => {
    const a = document.createElement("a");
    a.href = `/api/carts/${cart.source}/${cart.slug}/download`;
    a.download = `${cart.slug}.cart.md`;
    a.click();
  };

  const handlePlay = async (cart) => {
    const data = await fetch(`/api/carts/${cart.source}/${cart.slug}`).then((r) => r.json());
    onStartGame(data);
  };

  const handleUpload = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.cart.md,.zip";
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      let body, headers;
      if (file.name.endsWith(".zip")) {
        body = await file.arrayBuffer();
        headers = { "Content-Type": "application/zip" };
      } else {
        body = await file.text();
      }
      const parsed = await fetch("/api/carts/upload", { method: "POST", body, headers }).then((r) => r.json());
      if (parsed.error) {
        alert(parsed.error);
        return;
      }
      onStartGame(parsed);
    };
    input.click();
  };

  const handleResume = async (sessionId) => {
    const session = await fetch(`/api/sessions/${sessionId}`).then((r) => r.json());
    onResumeGame(session);
  };

  const handleDelete = async (sessionId) => {
    await fetch(`/api/sessions/${sessionId}`, { method: "DELETE" });
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <p className="text-gray-400">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-8">
        <div className="flex flex-col items-center gap-3">
          <img src="/icon.jpg" alt="StoryEngine" className="w-40 h-40 rounded-2xl" />
          <h1 className="text-white font-bold text-3xl">StoryEngine</h1>
        </div>

        {/* Saved Games */}
        <section className="space-y-3">
          <h2 className="text-gray-400 text-sm font-semibold uppercase tracking-wide">Saved Games</h2>
          {sessions.length === 0 ? (
            <p className="text-gray-500 text-sm">No saved games</p>
          ) : (
            sessions.map((session) => (
              <div key={session.id} className="bg-gray-800 rounded-lg p-4 space-y-2">
                <div className="flex gap-3 items-start">
                  {session.cartImage ? (
                    <img
                      src={session.cartImage}
                      alt=""
                      className="w-24 h-24 rounded object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded bg-gray-700 flex items-center justify-center flex-shrink-0">
                      <span className="text-gray-500 text-lg">?</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-white font-semibold">
                      {session.cartName}
                      <span className="text-gray-500 font-normal ml-2 text-sm">
                        {session.messageCount} msgs
                      </span>
                    </h3>
                    {session.updatedAt && (
                      <p className="text-gray-500 text-xs">
                        Last played {new Date(session.updatedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => handleDelete(session.id)}
                    className="text-red-400 hover:text-red-300 text-sm px-3 py-1 rounded border border-red-800 hover:border-red-600 transition"
                  >
                    Delete
                  </button>
                  <button
                    onClick={() => handleResume(session.id)}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-1 rounded transition"
                  >
                    Resume
                  </button>
                </div>
              </div>
            ))
          )}
        </section>

        {/* Upload */}
        <button
          onClick={handleUpload}
          className="w-full border-2 border-dashed border-gray-600 hover:border-gray-400 text-gray-400 hover:text-white rounded-lg py-3 text-sm transition"
        >
          Upload a Cart File
        </button>

        {/* Available Carts */}
        <section className="space-y-3">
          <h2 className="text-gray-400 text-sm font-semibold uppercase tracking-wide">Available Carts</h2>
          {carts.length === 0 ? (
            <p className="text-gray-500 text-sm">No cart files found</p>
          ) : (
            carts.map((cart) => (
              <div key={`${cart.source}/${cart.slug}`} className="bg-gray-800 rounded-lg p-4 space-y-2">
                <div className="flex gap-3 items-start">
                  {cart.imageUrl ? (
                    <img
                      src={cart.imageUrl}
                      alt=""
                      className="w-24 h-24 rounded object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded bg-gray-700 flex items-center justify-center flex-shrink-0">
                      <span className="text-gray-500 text-lg">?</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-white font-semibold">{cart.name || cart.slug}</h3>
                    {cart.description && (
                      <p className="text-gray-400 text-sm">{cart.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => handleDownload(cart)}
                    className="text-gray-400 hover:text-white text-sm px-3 py-1 rounded border border-gray-600 hover:border-gray-400 transition"
                  >
                    Download
                  </button>
                  <button
                    onClick={() => handlePlay(cart)}
                    className="bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold px-4 py-1 rounded transition"
                  >
                    Play
                  </button>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}

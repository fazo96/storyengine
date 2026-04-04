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

  const handleDownload = (filename) => {
    const a = document.createElement("a");
    a.href = `/api/carts/${encodeURIComponent(filename)}`;
    a.download = filename;
    a.click();
  };

  const handlePlay = async (cart) => {
    // Fetch full cart data (listCarts only returns metadata)
    const filename = cart.filename;
    const raw = await fetch(`/api/carts/${encodeURIComponent(filename)}`).then((r) => r.text());
    const parsed = await fetch("/api/carts/parse", { method: "POST", body: raw }).then((r) => r.json());
    onStartGame(parsed);
  };

  const handleUpload = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".md,.cart.md";
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const text = await file.text();
      const parsed = await fetch("/api/carts/parse", { method: "POST", body: text }).then((r) => r.json());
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
                      src={session.cartImage.startsWith("data:") ? session.cartImage : `data:image/png;base64,${session.cartImage}`}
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
            <p className="text-gray-500 text-sm">No cart files found in content/</p>
          ) : (
            carts.map((cart) => (
              <div key={cart.filename} className="bg-gray-800 rounded-lg p-4 space-y-2">
                <div className="flex gap-3 items-start">
                  {cart.image ? (
                    <img
                      src={cart.image.startsWith("data:") ? cart.image : `data:image/png;base64,${cart.image}`}
                      alt=""
                      className="w-24 h-24 rounded object-cover flex-shrink-0"
                    />
                  ) : (
                    <div className="w-24 h-24 rounded bg-gray-700 flex items-center justify-center flex-shrink-0">
                      <span className="text-gray-500 text-lg">?</span>
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-white font-semibold">{cart.name || cart.filename}</h3>
                    {cart.description && (
                      <p className="text-gray-400 text-sm">{cart.description}</p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 justify-end">
                  <button
                    onClick={() => handleDownload(cart.filename)}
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

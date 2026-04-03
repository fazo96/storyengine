import { useState, useEffect, useMemo } from "react";

export default function SettingsModal({ settings, onSave, onClose }) {
  const [model, setModel] = useState(settings.model);
  const [maxContextTokens, setMaxContextTokens] = useState(settings.maxContextTokens);
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    fetch("/api/models")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setModels(data);
        setModelsLoading(false);
      })
      .catch(() => setModelsLoading(false));
  }, []);

  const filteredModels = useMemo(() => {
    if (!filter.trim()) return models;
    const q = filter.toLowerCase();
    return models.filter(
      (m) =>
        m.id?.toLowerCase().includes(q) || m.name?.toLowerCase().includes(q)
    );
  }, [models, filter]);

  const handleSave = () => {
    onSave({ model, maxContextTokens: Number(maxContextTokens) || 18000 });
  };

  const formatPrice = (price) => {
    if (price == null) return "?";
    return `$${Number(price).toFixed(2)}`;
  };

  return (
    <div
      className="fixed inset-0 bg-black/60 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="bg-gray-800 rounded-xl shadow-xl w-full max-w-lg mx-4 max-h-[80vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-gray-700">
          <h2 className="text-white font-bold text-lg">Settings</h2>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          <div>
            <label className="block text-gray-300 text-sm font-medium mb-1">
              Model
            </label>
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Search models..."
              className="w-full bg-gray-700 text-white rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 mb-2"
            />
            <div className="bg-gray-900 rounded-lg max-h-52 overflow-y-auto">
              {modelsLoading ? (
                <p className="text-gray-500 text-sm p-3">Loading models...</p>
              ) : filteredModels.length === 0 ? (
                <p className="text-gray-500 text-sm p-3">No models found</p>
              ) : (
                filteredModels.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setModel(m.id)}
                    className={`w-full text-left px-3 py-2 text-sm transition ${
                      model === m.id
                        ? "bg-indigo-600/40 text-white"
                        : "text-gray-300 hover:bg-gray-800"
                    }`}
                  >
                    <div className="font-medium">{m.name || m.id}</div>
                    <div className="text-xs text-gray-500 flex gap-3">
                      <span>{m.id}</span>
                      {m.context_length && (
                        <span>{(m.context_length / 1000).toFixed(0)}k ctx</span>
                      )}
                      {m.pricing && (
                        <span>
                          {formatPrice(m.pricing.prompt)}/
                          {formatPrice(m.pricing.completion)} per 1M
                        </span>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Selected: {model}
            </p>
          </div>

          <div>
            <label className="block text-gray-300 text-sm font-medium mb-1">
              Max Context Tokens
            </label>
            <input
              type="number"
              value={maxContextTokens}
              onChange={(e) => setMaxContextTokens(e.target.value)}
              min={1000}
              step={1000}
              className="w-full bg-gray-700 text-white rounded-lg p-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <p className="text-xs text-gray-500 mt-1">
              Chat input will be disabled when total tokens exceed this limit.
            </p>
          </div>
        </div>

        <div className="px-5 py-4 border-t border-gray-700 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-white text-sm px-4 py-2 transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-sm px-4 py-2 rounded-lg transition"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

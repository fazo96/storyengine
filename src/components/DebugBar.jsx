export default function DebugBar({ metrics, totalCost, messageCount }) {
  const usage = metrics?.usage;
  const model = metrics?.model;
  const toolRounds = metrics?.toolRounds;

  return (
    <div className="border-t border-gray-700 px-4 py-1.5 flex items-center gap-4 text-xs text-gray-500">
      {model && <span>{model}</span>}
      <span>{messageCount} msgs</span>
      {usage && (
        <>
          <span>prompt: {usage.prompt_tokens}</span>
          <span>completion: {usage.completion_tokens}</span>
          <span>total: {usage.total_tokens}</span>
        </>
      )}
      {totalCost > 0 && <span>${totalCost.toFixed(6)}</span>}
      {toolRounds > 1 && <span>tool rounds: {toolRounds}</span>}
    </div>
  );
}

export function terminalAssistantMessage(content: string, model: string) {
  return {
    role: "assistant",
    content,
    provider: "unit-test",
    model,
    stopReason: "stop",
    __o: { runId: "terminal-run" },
  };
}

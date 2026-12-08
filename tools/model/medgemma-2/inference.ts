import { mkdtemp, rm, stat } from "node:fs/promises";
import { isAbsolute, join } from "node:path";

type CompletionRequest = {
  messages: { role: "system" | "user" | "assistant"; content: string }[];
  response_format?: { type: "json_schema"; json_schema: { name: string; schema: object } };
  temperature?: number;
  seed?: number;
  max_tokens: number;
};

export async function complete(modelPath: string, request: CompletionRequest): Promise<string> {
  if (!isAbsolute(modelPath) || !(await stat(modelPath).catch(() => null))?.isFile()) {
    throw new Error("Expected an absolute path to a local MedGemma 2 GGUF file");
  }
  const llama = Bun.which("llama");
  if (!llama) throw new Error("Install the pinned llama.cpp version providing the llama command");

  // macOS limits Unix socket paths to 103 bytes; use a short private directory.
  const directory = await mkdtemp("/tmp/medgemma-");
  const socket = join(directory, "llama.sock");
  const started = performance.now();
  const deadline = AbortSignal.timeout(240_000);
  try {
    const server = Bun.spawn([
      llama, "serve", "--model", modelPath, "--offline", "--host", socket, "--no-webui",
      "--ctx-size", "8192", "--parallel", "1", "--gpu-layers", "all",
      "--reasoning", "off", "--no-warmup", "--log-disable",
    ], {
      env: { HOME: process.env.HOME, PATH: process.env.PATH },
      stdin: "ignore", stdout: "ignore", stderr: "ignore", timeout: 250_000,
    });
    try {
      while (!deadline.aborted && server.exitCode === null) {
        const health = await fetch("http://localhost/health", { unix: socket, signal: deadline }).catch(() => null);
        if (health && (await health.json().catch(() => null))?.status === "ok") break;
        await Bun.sleep(100);
      }
      if (deadline.aborted || server.exitCode !== null) throw new Error("Local model failed to start");
      const ready = performance.now();
      const response = await fetch("http://localhost/v1/chat/completions", {
        unix: socket,
        signal: deadline,
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      }).catch(() => null);
      if (!response?.ok) throw new Error(`Local inference failed${response ? ` (HTTP ${response.status})` : ""}`);
      const result = await response.json().catch(() => null);
      const choice = result?.choices?.[0];
      if (choice?.finish_reason !== "stop" || typeof choice.message?.content !== "string") {
        throw new Error("Local inference did not finish a response");
      }
      console.error(`Model ready: ${Math.round(ready - started)} ms; inference: ${Math.round(performance.now() - ready)} ms`);
      return choice.message.content;
    } finally {
      server.kill();
      await server.exited;
    }
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

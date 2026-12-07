export type Provider = {
  id: string;
  label: string;
  baseUrl: string;
  keyEnv: string;
  models: { id: string; label: string }[];
};

// Every provider here speaks the OpenAI-compatible chat API, so one code path serves all of them.
// To add another (Mistral, Cerebras, Together...), add an entry and set its key.
export const PROVIDERS: Provider[] = [
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    keyEnv: "GROQ_API_KEY",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B" },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B (fast)" },
    ],
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    keyEnv: "GEMINI_API_KEY",
    models: [{ id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" }],
  },
  {
    id: "openrouter",
    label: "OpenRouter (free)",
    baseUrl: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    models: [
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (free)" },
      { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (free)" },
    ],
  },
];

export function availableProviders() {
  return PROVIDERS.filter((p) => !!process.env[p.keyEnv]);
}

export function resolve(selection: string) {
  const [pid, ...rest] = selection.split(":");
  const model = rest.join(":");
  const p = PROVIDERS.find((x) => x.id === pid);
  if (!p || !model || !p.models.some((m) => m.id === model)) return null;
  const key = process.env[p.keyEnv];
  if (!key) return null;
  return { provider: p, model, key };
}

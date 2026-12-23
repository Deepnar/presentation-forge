// The AI services a person can pick by name. Any other one that speaks the
// OpenAI format is connected by its address, so this list is a convenience
// and never a limit. `keys` are beginnings only that service uses. `first`
// chooses the model to start with, the newest that matches.
export const PROVIDERS = [
  { id: "openai", label: "OpenAI", baseURL: "https://api.openai.com/v1", keyPage: "https://platform.openai.com/api-keys", keys: ["sk-proj-", "sk-svcacct-"], first: /^gpt-[\d.]+(-mini)?$/ },
  { id: "anthropic", label: "Anthropic (Claude)", baseURL: "https://api.anthropic.com/v1", keyPage: "https://platform.claude.com/settings/keys", keys: ["sk-ant-"], first: /sonnet/, listHeaders: (key) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }) },
  { id: "gemini", label: "Google Gemini", baseURL: "https://generativelanguage.googleapis.com/v1beta/openai", keyPage: "https://aistudio.google.com/apikey", keys: ["AIza"], first: /gemini-[\d.]+-flash$/ },
  { id: "openrouter", label: "OpenRouter", baseURL: "https://openrouter.ai/api/v1", keyPage: "https://openrouter.ai/settings/keys", keys: ["sk-or-"], thinkingParam: "reasoning", first: /^nvidia\/nemotron.*lightning/ },
  { id: "groq", label: "Groq", baseURL: "https://api.groq.com/openai/v1", keyPage: "https://console.groq.com/keys", keys: ["gsk_"], first: /gpt-oss-120b|llama.*70b/ },
  { id: "mistral", label: "Mistral", baseURL: "https://api.mistral.ai/v1", keyPage: "https://console.mistral.ai/api-keys", keys: [], first: /^mistral-(medium|large)-latest$/ },
  { id: "deepseek", label: "DeepSeek", baseURL: "https://api.deepseek.com", keyPage: "https://platform.deepseek.com/api_keys", keys: [], first: /chat|flash/ },
  { id: "xai", label: "xAI (Grok)", baseURL: "https://api.x.ai/v1", keyPage: "https://console.x.ai", keys: ["xai-"], first: /^grok-[\d.]+/ },
  { id: "together", label: "Together AI", baseURL: "https://api.together.xyz/v1", keyPage: "https://api.together.ai/settings/api-keys", keys: ["tgp_"], first: /gpt-oss-120b|instruct/i },
  { id: "cerebras", label: "Cerebras", baseURL: "https://api.cerebras.ai/v1", keyPage: "https://cloud.cerebras.ai", keys: ["csk-"], first: /gpt-oss-120b/ },
  { id: "fireworks", label: "Fireworks AI", baseURL: "https://api.fireworks.ai/inference/v1", keyPage: "https://app.fireworks.ai/settings/users/api-keys", keys: ["fw_"], first: /gpt-oss-120b|instruct/ },
  { id: "moonshot", label: "Moonshot (Kimi)", baseURL: "https://api.moonshot.ai/v1", keyPage: "https://platform.moonshot.ai/console/api-keys", keys: [], first: /^kimi-k/ },
  { id: "opencode-go", label: "OpenCode Go", baseURL: "https://opencode.ai/zen/go/v1", keyPage: "https://opencode.ai/auth", keys: [], sessionHeader: true, first: /flash/ },
];

export const CUSTOM = "custom";

export const providerById = (id) => PROVIDERS.find((p) => p.id === id) ?? null;

/** Whose key this is, when its first letters say so. */
export const providerOfKey = (key) => PROVIDERS.find((p) => p.keys.some((k) => String(key ?? "").trim().startsWith(k)))?.id ?? null;

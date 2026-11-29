// Where the agent's two outside services live.
//
// On a Sprite, both go through Fly's Sprites API gateway (connectors), so no
// secret is ever stored on the Sprite:
//   - Anthropic connector  → Claude (the Messages API)
//   - Custom API connector → the Levflex agent API, with a token for one gym
// The gateway recognises the calling Sprite from Fly's request signature and
// attaches the stored credential. We discover each connector's base URL from
// GET https://api.sprites.dev/v1/gateway/list, or take it from the env.
//
// Off a Sprite (local development) set ANTHROPIC_API_KEY, LEVFLEX_API_URL and
// LEVFLEX_TOKEN instead and the same code talks to the services directly.

const GATEWAY_LIST = "https://api.sprites.dev/v1/gateway/list";

let discovered = null;

/** The gateway's list of connectors this Sprite may use. Cached; null off a Sprite. */
export async function gatewayList() {
  if (discovered !== null) return discovered;
  try {
    const r = await fetch(GATEWAY_LIST, { signal: AbortSignal.timeout(5000) });
    discovered = r.ok ? await r.json() : [];
    if (!r.ok) console.warn(`[gateway] list returned ${r.status}; set ANTHROPIC_BASE_URL / LEVFLEX_API_URL by hand`);
  } catch {
    discovered = [];
  }
  return discovered;
}

function entries(list) {
  // The list is an array of connections, or { connections: [...] }; tolerate both.
  const arr = Array.isArray(list) ? list : Array.isArray(list?.connections) ? list.connections : Array.isArray(list?.data) ? list.data : [];
  return arr.filter((c) => c && typeof c === "object");
}

function pick(list, test) {
  const hit = entries(list).find(test);
  if (!hit) return null;
  // Gateway URLs are /v1/gateway/<provider>/<connection id>.
  return hit.gateway_base_url ?? (hit.provider && hit.id ? `https://api.sprites.dev/v1/gateway/${hit.provider}/${hit.id}` : null);
}

const nameOf = (c) => String(c.name ?? c.provider_account_name ?? c.connection_name ?? "").toLowerCase();

/** Base URL for Claude: the Anthropic connector on a Sprite, else api.anthropic.com. */
export async function anthropicConfig() {
  if (process.env.ANTHROPIC_BASE_URL) return { baseURL: process.env.ANTHROPIC_BASE_URL, apiKey: process.env.ANTHROPIC_API_KEY || "sprites-gateway", via: "env" };
  const list = await gatewayList();
  const url = pick(list, (c) => String(c.provider ?? "").toLowerCase() === "anthropic");
  if (url) return { baseURL: url, apiKey: "sprites-gateway", via: "Sprites Anthropic connector" };
  if (process.env.ANTHROPIC_API_KEY) return { baseURL: undefined, apiKey: process.env.ANTHROPIC_API_KEY, via: "ANTHROPIC_API_KEY (local)" };
  throw new Error("No Claude access: add the Anthropic connector for this Sprite, or set ANTHROPIC_API_KEY locally.");
}

/** Base URL (and headers) for the Levflex agent API. */
export async function levflexConfig() {
  const name = (process.env.LEVFLEX_CONNECTOR || "levflex").toLowerCase();
  if (process.env.LEVFLEX_API_URL) {
    const headers = process.env.LEVFLEX_TOKEN ? { authorization: `Bearer ${process.env.LEVFLEX_TOKEN}` } : {};
    return { baseURL: process.env.LEVFLEX_API_URL.replace(/\/+$/, ""), headers, via: process.env.LEVFLEX_TOKEN ? "LEVFLEX_TOKEN (local)" : "env" };
  }
  const list = await gatewayList();
  const url = pick(list, (c) => String(c.provider ?? "") === "custom_api" && nameOf(c) === name);
  if (url) return { baseURL: url.replace(/\/+$/, ""), headers: {}, via: `Sprites Custom API connector "${name}"` };
  throw new Error(`No Levflex access: add a Custom API connector named "${name}" for this Sprite, or set LEVFLEX_API_URL and LEVFLEX_TOKEN locally.`);
}

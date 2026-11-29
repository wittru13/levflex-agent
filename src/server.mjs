// The agent's web app, served from the Sprite's URL (https://<sprite>.sprites.app).
// One page (public/index.html) and a small JSON API. The Sprite's URL is
// public so the owner can open it on their phone; a passcode (AGENT_PASSCODE)
// keeps everyone else out. Run as a Sprite service so it restarts on wake:
//   sprite-env services create agent --cmd node --args src/server.mjs --http-port 8080
import { createServer } from "node:http";
import { createHmac, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { cardAction, chat, connectionStatus, memories } from "./agent.mjs";

const PORT = Number(process.env.PORT || 8080);
const PASSCODE = process.env.AGENT_PASSCODE || "";
const OPEN = process.env.AGENT_OPEN === "1"; // local development only
const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const COOKIE = "lfa_session";
const session = PASSCODE ? createHmac("sha256", PASSCODE).update("levflex-agent-session-v1").digest("hex") : "";

if (!PASSCODE && !OPEN) console.warn("[server] AGENT_PASSCODE is not set: the chat is locked until it is (or AGENT_OPEN=1 locally).");

const attempts = new Map();
function tooManyAttempts(ip) {
  const now = Date.now();
  const a = (attempts.get(ip) ?? []).filter((t) => now - t < 15 * 60_000);
  attempts.set(ip, a);
  return a.length >= 8;
}

function signedIn(req) {
  if (OPEN) return true;
  if (!session) return false;
  const m = (req.headers.cookie ?? "").match(new RegExp(`${COOKIE}=([a-f0-9]{64})`));
  return !!m && timingSafeEqual(Buffer.from(m[1]), Buffer.from(session));
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req) {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error("too large");
  }
  return raw ? JSON.parse(raw) : {};
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://local");
  if (url.pathname.startsWith("/api/")) {
    const t0 = Date.now();
    res.on("finish", () => console.info(`[http] ${req.method} ${url.pathname} ${res.statusCode} ${Date.now() - t0}ms`));
  }
  try {
    if (req.method === "GET" && (url.pathname === "/" || url.pathname === "/index.html")) {
      const html = await readFile(join(ROOT, "public", "index.html"));
      res.writeHead(200, {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-frame-options": "DENY",
        "referrer-policy": "no-referrer",
        "permissions-policy": "camera=(), microphone=(self), geolocation=()",
      });
      return res.end(html);
    }
    if (req.method === "GET" && url.pathname === "/healthz") return send(res, 200, { ok: true });

    if (req.method === "POST" && url.pathname === "/api/login") {
      const ip = String(req.headers["fly-client-ip"] ?? req.socket.remoteAddress ?? "");
      if (tooManyAttempts(ip)) return send(res, 429, { error: "Too many tries. Wait 15 minutes." });
      const { passcode } = await readJson(req);
      const ok = !!PASSCODE && typeof passcode === "string" && passcode.length === PASSCODE.length && timingSafeEqual(Buffer.from(passcode), Buffer.from(PASSCODE));
      if (!ok) {
        attempts.get(ip)?.push(Date.now());
        return send(res, 401, { error: "That passcode isn't right." });
      }
      return send(res, 200, { ok: true }, { "set-cookie": `${COOKIE}=${session}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${60 * 60 * 24 * 30}` });
    }

    if (url.pathname.startsWith("/api/")) {
      if (!signedIn(req)) return send(res, 401, { error: "Sign in with your passcode." });
      if (req.method === "GET" && url.pathname === "/api/status") return send(res, 200, await connectionStatus());
      if (req.method === "GET" && url.pathname === "/api/memory") return send(res, 200, { memories: await memories() });
      if (req.method === "POST" && url.pathname === "/api/chat") {
        const b = await readJson(req);
        if (!String(b.message ?? "").trim()) return send(res, 400, { error: "Type a message first." });
        return send(res, 200, await chat({ conversationId: b.conversationId, message: b.message }));
      }
      if (req.method === "POST" && url.pathname === "/api/card") {
        const b = await readJson(req);
        if (!/^[a-f0-9]{32}$/.test(String(b.token)) || !["confirm", "cancel", "undo"].includes(b.action)) return send(res, 400, { error: "Bad request" });
        return send(res, 200, await cardAction({ conversationId: b.conversationId, token: b.token, action: b.action }));
      }
    }
    send(res, 404, { error: "Not found" });
  } catch (err) {
    console.error("[server]", req.method, url.pathname, err);
    send(res, 500, { error: err instanceof Error ? err.message : "Something went wrong." });
  }
});

server.listen(PORT, () => console.info(`[server] Levflex agent on :${PORT}`));

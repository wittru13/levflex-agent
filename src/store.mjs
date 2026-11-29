// The agent's own memory of each chat, on the Sprite's persistent disk.
// (Facts about the gym — "drop-ins are $20 cash" — live in Levflex, where the
// owner can see and delete them in the dashboard too.)
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { join } from "node:path";

const DIR = process.env.DATA_DIR || join(process.cwd(), "data");
const FILE = join(DIR, "conversations.json");
const KEEP_MESSAGES = 120;
const KEEP_CONVERSATIONS = 50;

let cache = null;
let writing = Promise.resolve();

async function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(await readFile(FILE, "utf8"));
  } catch {
    cache = {};
  }
  return cache;
}

async function persist() {
  const data = cache;
  writing = writing.then(async () => {
    await mkdir(DIR, { recursive: true });
    const tmp = `${FILE}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(data));
    await rename(tmp, FILE);
  });
  return writing;
}

/** A conversation: { id, levflexConversationId, messages: [{ role, text, at, ... }], updatedAt }. */
export async function getConversation(id) {
  const all = await load();
  if (id && all[id]) return all[id];
  const c = { id: randomBytes(12).toString("hex"), levflexConversationId: null, messages: [], updatedAt: new Date().toISOString() };
  all[c.id] = c;
  return c;
}

export async function saveConversation(c) {
  const all = await load();
  c.messages = c.messages.slice(-KEEP_MESSAGES);
  c.updatedAt = new Date().toISOString();
  all[c.id] = c;
  const ids = Object.keys(all).sort((a, b) => all[b].updatedAt.localeCompare(all[a].updatedAt));
  for (const old of ids.slice(KEEP_CONVERSATIONS)) delete all[old];
  await persist();
}

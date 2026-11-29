# Levflex Agent

**A personal agent for gym owners that lives on a Fly.io Sprite.** It runs the owner's [Levflex](https://levflex.com) dashboard from a chat on their phone: they type or say what happened ("Jordan paid $60 cash", "mark Sam as a no-show", "who hasn't been in for three weeks?") and the agent looks it up or sets it up. Nothing changes until the owner presses **Confirm**.

Built for [Fly.io Hacksgiving](https://fly.io/hacksgiving/) (Nov 23–29, 2026).

## The problem

Most private gyms and personal trainers aren't software people. Gym software, ours included, is a maze of screens: payments in one place, attendance in another, reports somewhere else. Owners end up keeping notes on paper or texting themselves, then entering everything later, or never. Phil, the owner of the first gym on Levflex, was dictating his daily takings to ChatGPT so he'd have something for his taxes.

The agent makes the software do the clicking. The owner talks to it like they'd talk to a front-desk assistant.

## What it can do

- **Answer from live data:** today's (or any day's) schedule and who's booked, attendance, no-shows, income by payment method (the same numbers as the income report), a client's credits, visits and payments, clients who've stopped coming.
- **Make changes, with confirmation:** record a payment taken outside Levflex (cash, check, Zelle, Venmo) and mark attendance. Each change appears as a card with **Confirm** and **Cancel**, runs once, is written to the gym's audit log as "via Levflex Assistant", and can be undone for 10 minutes.
- **Show the way:** "How do I set up a 10-pack?" gets the steps from the help center and a button to the right page.
- **Remember the gym:** "Remember that the 6am crew means the 6am bootcamp." Facts are kept in Levflex, so the owner can see and delete them in their dashboard too.
- **Listen:** a mic button for speech typing. The words land in the box to check before sending.

## How it works

```mermaid
flowchart LR
  phone["Owner's phone<br/>(chat page, mic)"] -->|passcode| sprite
  subgraph sprite["Fly.io Sprite · levflex-agent"]
    server["server.mjs<br/>web app + API"] --> agent["agent.mjs<br/>Claude tool loop"]
    agent --> disk[("conversations<br/>on the Sprite's disk")]
  end
  agent -->|"Anthropic connector"| claude["Claude<br/>(Messages API)"]
  agent -->|"Custom API connector<br/>(token for one gym)"| levflex["Levflex agent API<br/>/api/agent/v1"]
  levflex --> db[("the gym's data")]
```

- **It runs on a Sprite.** The agent is a small Node service (`sprite-env services create … --http-port 8080`) on the owner's own Sprite. Each gym gets its own isolated VM. It sleeps when idle and wakes in under a second when the owner opens the page. Its chat history lives on the Sprite's persistent disk.
- **It uses two Sprites connectors, so no secret is ever on the Sprite.**
  - **Anthropic connector:** the agent calls Claude through `https://api.sprites.dev/v1/gateway/…`. Fly's gateway attaches the Anthropic API key.
  - **Custom API connector ("levflex"):** the agent calls the Levflex agent API through the gateway. The gateway attaches a Levflex token that only works for that one gym.

  The agent finds both connectors itself from `GET https://api.sprites.dev/v1/gateway/list` (`src/gateway.mjs`).
- **Levflex enforces the rules, not the agent.** The token acts as the gym owner who created it. Reads are scoped to that gym. Every write is a proposal that only runs when the owner confirms it. Refunds and deletions aren't exposed at all. Even if the model were tricked by text inside the gym's data, it couldn't change anything without the owner pressing Confirm.
- **The model:** Claude Sonnet 5.5 at low effort, with prompt caching. In our tests a typical request cost about 1¢ and took 3–5 seconds.

## Files

| File | What it does |
|---|---|
| `src/server.mjs` | The web app and JSON API on the Sprite's URL, behind a passcode |
| `src/agent.mjs` | The agent: system prompt, Claude tool loop, proposal cards, confirm/cancel/undo |
| `src/gateway.mjs` | Finds the Anthropic and Custom API connectors through the Sprites gateway (or uses env vars locally) |
| `src/store.mjs` | Conversations on the Sprite's disk |
| `public/index.html` | The phone-first chat page: cards, links, mic, memory |
| `scripts/setup-sprite.sh` | Creates the Sprite, installs the agent, runs it as a service |

The tools (schedule, clients, income, no-shows, lapsed clients, help search, page links, memory, and the two proposal tools) are defined and run by Levflex. The agent fetches their definitions from `GET /api/agent/v1/tools`, so the two can't drift apart.

## Run it on a Sprite

1. **Get a Levflex agent token** for your gym. Levflex staff create these while it's in pilot.
2. **Install the Sprites CLI and sign in:**
   ```bash
   curl -fsSL https://sprites.dev/install.sh | sh
   sprite login
   ```
3. **Add two connectors** in the Fly.io dashboard → **Sprites → Connectors**:
   - **Anthropic:** paste your Anthropic API key.
   - **Custom API**, named `levflex`: base URL `https://levflex.com`, token `lfa_…`, auth method *header*, prefix `Bearer`.

   For each one, turn on access for Sprites with the label `levflex-agent`.
4. **Create the Sprite and start the agent:**
   ```bash
   AGENT_PASSCODE='choose-one' LEVFLEX_DASHBOARD_URL='https://yourgym.levflex.com' ./scripts/setup-sprite.sh
   ```
5. Open the Sprite's URL on your phone, enter the passcode, and ask "Who's on today?"

## Run it locally

```bash
npm install
ANTHROPIC_API_KEY=sk-ant-… LEVFLEX_API_URL=https://levflex.com LEVFLEX_TOKEN=lfa_… AGENT_OPEN=1 npm start
# → http://localhost:8080
```

Off a Sprite there's no gateway, so the keys come from the environment instead. Only do this on your own machine.

## What's next

- A morning briefing each day (schedule, money owed, who's slipping), sent by email and later by text.
- Importing a client list from another system's export, or from a photo of a paper sign-in sheet, using the Sprite as a workbench.
- Text and voice notes over SMS.
- The same tools in ChatGPT and Claude via MCP.

## License

MIT. Levflex itself is proprietary; this repo contains only the agent.

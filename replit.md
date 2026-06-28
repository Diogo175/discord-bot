# AI Discord Server Bot

A Discord bot that uses GPT-4o to generate and create complete Discord server structures — categories, channels, roles, and permissions — from a simple text description.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server + Discord bot (port 5000)
- `pnpm run typecheck` — full typecheck across all packages

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5
- Discord: discord.js v14
- AI: OpenAI GPT-4o (for server generation)
- Build: esbuild (CJS bundle)

## Where things live

- `artifacts/api-server/src/bot/` — all Discord bot code
  - `index.ts` — bot entry point, event handling
  - `commands.ts` — slash command registration
  - `handlers.ts` — per-command logic
  - `ai.ts` — OpenAI prompt + `ServerTemplate` type
  - `setup.ts` — applies AI-generated template to a Discord guild

## Bot Commands

| Command | Permission | Description |
|---|---|---|
| `/setup-server <theme>` | Admin | AI-generates and creates full server structure |
| `/preview-server <theme>` | Anyone | Preview what AI would generate (no changes) |
| `/add-role <description>` | Admin | Generate and add a single role |
| `/add-channel <description> [category]` | Admin | Generate and add a single channel |
| `/bot-help` | Anyone | Show all commands |

## Required Secrets

- `DISCORD_TOKEN` — Bot token from discord.com/developers
- `DISCORD_APPLICATION_ID` — Application ID from discord.com/developers
- `OPENAI_API_KEY` — OpenAI API key for GPT-4o

## How to invite the bot

Generate an invite URL:
`https://discord.com/api/oauth2/authorize?client_id=YOUR_APP_ID&permissions=8&scope=bot%20applications.commands`

Replace `YOUR_APP_ID` with your Discord Application ID. Permission `8` = Administrator (required to create roles/channels).

## Architecture decisions

- Bot runs in the same process as the Express API server (started in `src/index.ts`)
- Slash commands are registered globally on startup (may take up to 1 hour to propagate to all servers, instant in test server via guild commands)
- AI generates the full `ServerTemplate` as a JSON object via GPT-4o with `response_format: json_object`
- Roles are created in reverse order so higher-tier roles appear at the top of the list
- Colors are passed as hex numbers (e.g. `0xFF5733`) directly to Discord.js as `ColorResolvable`

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Gotchas

- Discord slash command propagation: global commands can take up to 1 hour to appear. For instant testing, register guild-scoped commands.
- The bot needs Administrator permission (permission bit `8`) in the server to create roles and channels.
- `GuildChannelTypes` must be used (not `ChannelType`) when typing the `type` field for `guild.channels.create()`.

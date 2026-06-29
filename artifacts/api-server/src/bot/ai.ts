import Groq from "groq-sdk";

const groq = new Groq({ apiKey: process.env["GROQ_API_KEY"] });
const MODEL = "llama-3.3-70b-versatile";

async function ask(prompt: string): Promise<string> {
  const res = await groq.chat.completions.create({
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    max_tokens: 4000,
  });
  return res.choices[0]?.message?.content ?? "{}";
}

async function askText(messages: { role: "user" | "assistant" | "system"; content: string }[]): Promise<string> {
  const res = await groq.chat.completions.create({
    model: MODEL,
    messages,
    max_tokens: 1024,
  });
  return res.choices[0]?.message?.content ?? "";
}

export interface ServerTemplate {
  serverName: string;
  description: string;
  roles: Role[];
  categories: Category[];
}

export interface Role {
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: string[];
  description: string;
}

export interface Category {
  name: string;
  channels: Channel[];
}

export interface Channel {
  name: string;
  type: "text" | "voice" | "announcement" | "forum";
  topic?: string;
  nsfw?: boolean;
  allowedRoles?: string[];
  description: string;
}

export async function generateServerTemplate(theme: string): Promise<ServerTemplate> {
  const prompt = `You are a Discord server architect. Generate a complete, well-structured Discord server template for the following theme/purpose: "${theme}"

Return a JSON object with this exact structure:
{
  "serverName": "Creative server name based on theme",
  "description": "Brief server description",
  "roles": [
    {
      "name": "Role Name",
      "color": 16734003,
      "hoist": true,
      "mentionable": true,
      "permissions": ["SendMessages", "ReadMessageHistory", "ViewChannel"],
      "description": "What this role is for"
    }
  ],
  "categories": [
    {
      "name": "CATEGORY NAME",
      "channels": [
        {
          "name": "channel-name",
          "type": "text",
          "topic": "Channel topic/description",
          "description": "What this channel is for"
        }
      ]
    }
  ]
}

Rules:
- Create 5-8 roles (always include Admin, Moderator, and Member as base roles)
- Create 4-8 categories with 2-5 channels each
- Channel types: "text", "voice", "announcement", "forum"
- Colors must be decimal integers (e.g. 16734003 for red, 3447003 for blue, 5763719 for green)
- Channel names must be lowercase with hyphens, no spaces
- Category names should be UPPERCASE
- Make it specific and useful for the theme
- Include both text and voice channels
- Permissions array should use Discord.js PermissionFlagsBits key names like "SendMessages", "ReadMessageHistory", "ViewChannel", "ManageMessages", "Administrator", "BanMembers", "KickMembers", "ManageChannels", "ManageGuild"
- Return ONLY valid JSON`;

  return JSON.parse(await ask(prompt)) as ServerTemplate;
}

export async function generateSingleRole(description: string): Promise<{
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: string[];
  description: string;
}> {
  const prompt = `Generate a Discord role for: "${description}". Return JSON only:
{
  "name": "Role Name",
  "color": 16734003,
  "hoist": true,
  "mentionable": false,
  "permissions": ["SendMessages", "ReadMessageHistory", "ViewChannel"],
  "description": "What this role is for"
}
Color must be a decimal integer (e.g. 16734003 for red, 3447003 for blue, 5763719 for green).`;

  return JSON.parse(await ask(prompt));
}

export async function generateSingleChannel(description: string): Promise<{
  name: string;
  type: string;
  topic: string;
  description: string;
}> {
  const prompt = `Generate a Discord channel for: "${description}". Return JSON only:
{
  "name": "channel-name",
  "type": "text",
  "topic": "Channel topic",
  "description": "What this channel is for"
}
Types: text, voice, forum, announcement. Name must be lowercase with hyphens only.`;

  return JSON.parse(await ask(prompt));
}

export async function generateRules(theme: string): Promise<{ title: string; rules: { number: number; title: string; body: string }[] }> {
  const prompt = `Generate a set of Discord server rules for a server about: "${theme}".
Return JSON only:
{
  "title": "Server Rules Title",
  "rules": [
    { "number": 1, "title": "Rule Title", "body": "Detailed rule description" }
  ]
}
Create exactly 8-10 rules. Make them specific, clear, and appropriate for the theme. No markdown in the JSON strings.`;

  return JSON.parse(await ask(prompt));
}

export async function generateAnnouncement(topic: string, serverName: string): Promise<{ title: string; body: string; footer: string }> {
  const prompt = `Write a professional Discord server announcement for the server "${serverName}" about: "${topic}".
Return JSON only:
{
  "title": "Announcement title (short, catchy)",
  "body": "Full announcement text (2-4 paragraphs, engaging and clear)",
  "footer": "Short closing note or call to action"
}
Write in a friendly, community-oriented tone. No markdown formatting in the JSON strings.`;

  return JSON.parse(await ask(prompt));
}

export interface AuditResult {
  score: number;
  summary: string;
  strengths: string[];
  suggestions: { priority: "high" | "medium" | "low"; suggestion: string }[];
}

export async function auditServer(
  serverName: string,
  roles: string[],
  channels: { name: string; type: string; category: string }[]
): Promise<AuditResult> {
  const prompt = `You are a Discord server expert. Audit this Discord server and give actionable feedback.

Server name: ${serverName}
Roles: ${roles.join(", ")}
Channels:
${channels.map((c) => `  [${c.category}] #${c.name} (${c.type})`).join("\n")}

Return JSON only:
{
  "score": 75,
  "summary": "Overall summary of the server structure in 1-2 sentences",
  "strengths": ["Strength 1", "Strength 2", "Strength 3"],
  "suggestions": [
    { "priority": "high", "suggestion": "Specific actionable improvement" },
    { "priority": "medium", "suggestion": "Another improvement" },
    { "priority": "low", "suggestion": "Nice-to-have improvement" }
  ]
}
Score is out of 100. Give 3-5 suggestions total across all priority levels.`;

  return JSON.parse(await ask(prompt)) as AuditResult;
}

export interface PollData {
  question: string;
  options: { emoji: string; text: string }[];
}

export async function generatePoll(topic: string): Promise<PollData> {
  const prompt = `Create a Discord poll about: "${topic}".
Return JSON only:
{
  "question": "The poll question?",
  "options": [
    { "emoji": "1️⃣", "text": "First option" },
    { "emoji": "2️⃣", "text": "Second option" },
    { "emoji": "3️⃣", "text": "Third option" },
    { "emoji": "4️⃣", "text": "Fourth option" }
  ]
}
Use exactly 4 options. Use number emojis 1️⃣ 2️⃣ 3️⃣ 4️⃣ for the emoji field. Make it fun and engaging.`;

  return JSON.parse(await ask(prompt)) as PollData;
}

export interface ServerContext {
  roles: { id: string; name: string }[];
  channels: { id: string; name: string; type: string }[];
}

export interface ManagePlan {
  understood: string;
  actions: Record<string, unknown>[];
  summary: string;
}

export async function generateManagePlan(request: string, context: ServerContext): Promise<ManagePlan> {
  const rolesStr = context.roles.map((r) => `  - name: "${r.name}", id: "${r.id}"`).join("\n");
  const channelsStr = context.channels.map((c) => `  - name: "#${c.name}" (${c.type}), id: "${c.id}"`).join("\n");

  const prompt = `You are a Discord server management AI. The user wants to change something on their server.

SERVER ROLES:
${rolesStr}

SERVER CHANNELS:
${channelsStr}

USER REQUEST: "${request}"

Respond with a JSON object describing what actions to take. Use EXACT IDs from the lists above.

Available action types:
- allow_role_to_send: { type, roleId, channelId } — let role send messages in channel
- deny_role_to_send: { type, roleId, channelId } — stop role from sending in channel
- allow_role_to_view: { type, roleId, channelId } — let role see channel
- deny_role_to_view: { type, roleId, channelId } — hide channel from role
- restrict_channel_to_role: { type, channelId, roleIds: [string] } — only these roles can see/use channel
- make_channel_public: { type, channelId } — everyone can see & chat
- make_channel_read_only: { type, channelId } — everyone can see, nobody can send
- lock_channel: { type, channelId } — nobody can send messages
- unlock_channel: { type, channelId } — re-enable chatting
- set_slowmode: { type, channelId, seconds: number } — 0 to disable
- grant_role_permission: { type, roleId, permission: string } — add a Discord permission to a role
- revoke_role_permission: { type, roleId, permission: string } — remove a Discord permission from a role
- make_role_admin: { type, roleId } — give role Administrator
- set_channel_topic: { type, channelId, topic: string } — update channel topic/description

Permission names for grant/revoke: SendMessages, ReadMessageHistory, ViewChannel, ManageMessages, ManageChannels, KickMembers, BanMembers, Administrator, MuteMembers, MoveMembers, AddReactions, AttachFiles, EmbedLinks, UseApplicationCommands

Return JSON:
{
  "understood": "What you understood from the request in plain English",
  "actions": [ ...list of action objects... ],
  "summary": "Brief description of what will be done"
}

Important rules:
- Only use IDs from the lists above. Never invent IDs.
- If the user mentions a role or channel by name, match it to the closest one in the list.
- If something is unclear or not possible, return an empty actions array and explain in "understood".
- You may return multiple actions for one request (e.g. restrict a channel = deny everyone + allow specific role).`;

  return JSON.parse(await ask(prompt)) as ManagePlan;
}

export type ChatMessage = { role: "user" | "assistant" | "system"; content: string };

export async function chatWithAI(history: ChatMessage[], newMessage: string): Promise<string> {
  const messages: ChatMessage[] = [
    {
      role: "system",
      content:
        "You are a helpful and friendly Discord bot assistant. You help server owners manage and improve their Discord servers. Keep responses concise (2-4 sentences max) and conversational. You can help with server ideas, moderation tips, community building advice, channel structure, and general Discord questions.",
    },
    ...history,
    { role: "user", content: newMessage },
  ];
  return askText(messages);
}

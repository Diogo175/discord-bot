import { GoogleGenerativeAI } from "@google/generative-ai";

const genAI = new GoogleGenerativeAI(process.env["GEMINI_API_KEY"] ?? "");
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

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
- Colors must be valid decimal integers for RGB hex colors (e.g. 16734003 for #FF5733, 3447003 for #3498DB)
- Channel names must be lowercase with hyphens, no spaces
- Category names should be UPPERCASE
- Make it specific and useful for the theme
- Include both text and voice channels
- Permissions array should use Discord.js PermissionFlagsBits key names like "SendMessages", "ReadMessageHistory", "ViewChannel", "ManageMessages", "Administrator", "BanMembers", "KickMembers", "ManageChannels", "ManageGuild", "MentionEveryone"
- Return ONLY valid JSON, no markdown, no code fences, no explanation`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();

  // Strip markdown code fences if model adds them anyway
  const json = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");

  return JSON.parse(json) as ServerTemplate;
}

export async function generateSingleRole(description: string): Promise<{
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: string[];
  description: string;
}> {
  const prompt = `Generate a Discord role for: "${description}". Return JSON only (no markdown, no code fences):
{
  "name": "Role Name",
  "color": 16734003,
  "hoist": true,
  "mentionable": false,
  "permissions": ["SendMessages", "ReadMessageHistory", "ViewChannel"],
  "description": "What this role is for"
}
Color must be a decimal integer (e.g. 16734003 for red, 3447003 for blue, 5763719 for green).`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();
  const json = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(json);
}

export async function generateSingleChannel(description: string): Promise<{
  name: string;
  type: string;
  topic: string;
  description: string;
}> {
  const prompt = `Generate a Discord channel for: "${description}". Return JSON only (no markdown, no code fences):
{
  "name": "channel-name",
  "type": "text",
  "topic": "Channel topic",
  "description": "What this channel is for"
}
Types: text, voice, forum, announcement. Name must be lowercase with hyphens only.`;

  const result = await model.generateContent(prompt);
  const text = result.response.text().trim();
  const json = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(json);
}

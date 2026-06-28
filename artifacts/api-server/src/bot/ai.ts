import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env["OPENAI_API_KEY"],
});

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
      "color": 0xFF5733,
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
- Colors must be valid hex numbers (e.g., 0xFF5733, 0x3498DB)
- Channel names must be lowercase with hyphens, no spaces
- Category names should be UPPERCASE
- Make it specific and useful for the theme
- Include both text and voice channels
- Permissions array should use Discord.js PermissionFlagsBits key names like "SendMessages", "ReadMessageHistory", "ViewChannel", "ManageMessages", "Administrator", "BanMembers", "KickMembers", "ManageChannels", "ManageGuild", "MentionEveryone"
- Return ONLY valid JSON, no markdown or explanation`;

  const response = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
    max_tokens: 4000,
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error("No response from AI");

  return JSON.parse(content) as ServerTemplate;
}

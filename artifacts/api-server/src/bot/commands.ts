import { REST, Routes, SlashCommandBuilder } from "discord.js";
import { logger } from "../lib/logger.js";

const commands = [
  new SlashCommandBuilder()
    .setName("setup-server")
    .setDescription("Generate and build a complete Discord server structure using AI")
    .addStringOption((opt) =>
      opt
        .setName("theme")
        .setDescription("Describe your server (e.g. 'gaming community', 'study group', 'anime fans')")
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(200)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("preview-server")
    .setDescription("Preview the AI-generated server structure without creating anything")
    .addStringOption((opt) =>
      opt
        .setName("theme")
        .setDescription("Describe your server theme")
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(200)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("add-role")
    .setDescription("Use AI to generate and add a new role to this server")
    .addStringOption((opt) =>
      opt
        .setName("description")
        .setDescription("Describe the role (e.g. 'VIP member with special access')")
        .setRequired(true)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("add-channel")
    .setDescription("Use AI to generate and add a new channel")
    .addStringOption((opt) =>
      opt
        .setName("description")
        .setDescription("Describe the channel (e.g. 'a place to share music recommendations')")
        .setRequired(true)
    )
    .addStringOption((opt) =>
      opt
        .setName("category")
        .setDescription("Category name to place it in (optional)")
        .setRequired(false)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("ai-chat")
    .setDescription("Chat with the AI assistant — ask for server advice, ideas, and more")
    .addStringOption((opt) =>
      opt
        .setName("message")
        .setDescription("What do you want to ask the AI?")
        .setRequired(true)
        .setMaxLength(500)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("generate-rules")
    .setDescription("AI generates a full set of server rules and posts them here")
    .addStringOption((opt) =>
      opt
        .setName("theme")
        .setDescription("What is your server about? (e.g. 'gaming', 'art community', 'study group')")
        .setRequired(true)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("announce")
    .setDescription("AI writes and posts a professional announcement")
    .addStringOption((opt) =>
      opt
        .setName("topic")
        .setDescription("What is the announcement about? (e.g. 'new event this Friday', 'rule update')")
        .setRequired(true)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("audit-server")
    .setDescription("AI audits your server structure and gives improvement suggestions")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("create-poll")
    .setDescription("AI creates a poll with emoji options")
    .addStringOption((opt) =>
      opt
        .setName("topic")
        .setDescription("What should the poll be about? (e.g. 'favorite game genre')")
        .setRequired(true)
    )
    .toJSON(),

  new SlashCommandBuilder()
    .setName("setup-verification")
    .setDescription("Set up a verification system so new members must verify before accessing the server")
    .addStringOption((opt) =>
      opt
        .setName("type")
        .setDescription("Verification type (default: button)")
        .setRequired(false)
        .addChoices(
          { name: "Button — one click to verify", value: "button" },
          { name: "Captcha — solve a math question", value: "captcha" }
        )
    )
    .addRoleOption((opt) =>
      opt
        .setName("member_role")
        .setDescription("Role to give verified members (default: creates a 'Member' role)")
        .setRequired(false)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("ai-manage")
    .setDescription("Tell the AI what to change on your server in plain English")
    .addStringOption((opt) =>
      opt
        .setName("request")
        .setDescription("What do you want to do? e.g. 'make VIP able to write in #announcements'")
        .setRequired(true)
        .setMaxLength(500)
    )
    .setDefaultMemberPermissions("0")
    .toJSON(),

  new SlashCommandBuilder()
    .setName("bot-help")
    .setDescription("Show all available commands and how to use this bot")
    .toJSON(),
];

export async function registerCommands(): Promise<void> {
  const token = process.env["DISCORD_TOKEN"];
  const clientId = process.env["DISCORD_APPLICATION_ID"];

  if (!token || !clientId) {
    throw new Error("DISCORD_TOKEN and DISCORD_APPLICATION_ID are required");
  }

  const rest = new REST({ version: "10" }).setToken(token);

  logger.info("Registering slash commands...");
  await rest.put(Routes.applicationCommands(clientId), { body: commands });
  logger.info({ count: commands.length }, "Slash commands registered");
}

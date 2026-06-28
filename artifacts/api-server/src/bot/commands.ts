import { REST, Routes, SlashCommandBuilder } from "discord.js";
import { logger } from "../lib/logger.js";

const commands = [
  new SlashCommandBuilder()
    .setName("setup-server")
    .setDescription("Generate and build a complete Discord server structure using AI")
    .addStringOption((opt) =>
      opt
        .setName("theme")
        .setDescription(
          "Describe your server (e.g. 'gaming community', 'study group', 'crypto trading', 'anime fans')"
        )
        .setRequired(true)
        .setMinLength(3)
        .setMaxLength(200)
    )
    .setDefaultMemberPermissions("0") // Administrator only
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

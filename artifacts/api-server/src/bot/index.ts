import { Client, GatewayIntentBits, Events } from "discord.js";
import { registerCommands } from "./commands.js";
import {
  handleSetupServer,
  handlePreviewServer,
  handleAddRole,
  handleAddChannel,
  handleHelp,
} from "./handlers.js";
import { logger } from "../lib/logger.js";

export async function startBot(): Promise<void> {
  const token = process.env["DISCORD_TOKEN"];
  if (!token) {
    throw new Error("DISCORD_TOKEN environment variable is required");
  }

  // Register slash commands first
  await registerCommands();

  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
    ],
  });

  client.once(Events.ClientReady, (c) => {
    logger.info({ tag: c.user.tag, guilds: c.guilds.cache.size }, "Discord bot ready");
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    if (!interaction.isChatInputCommand()) return;

    const { commandName } = interaction;
    logger.info({ commandName, user: interaction.user.tag }, "Command received");

    try {
      switch (commandName) {
        case "setup-server":
          await handleSetupServer(interaction);
          break;
        case "preview-server":
          await handlePreviewServer(interaction);
          break;
        case "add-role":
          await handleAddRole(interaction);
          break;
        case "add-channel":
          await handleAddChannel(interaction);
          break;
        case "bot-help":
          await handleHelp(interaction);
          break;
        default:
          await interaction.reply({ content: "Unknown command.", ephemeral: true });
      }
    } catch (err) {
      logger.error({ err, commandName }, "Unhandled error in command handler");
      const msg = "❌ An unexpected error occurred. Please try again.";
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply(msg).catch(() => {});
      } else {
        await interaction.reply({ content: msg, ephemeral: true }).catch(() => {});
      }
    }
  });

  client.on(Events.Error, (err) => {
    logger.error({ err }, "Discord client error");
  });

  await client.login(token);
}

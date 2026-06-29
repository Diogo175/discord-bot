import { Client, GatewayIntentBits, Events } from "discord.js";
import { registerCommands } from "./commands.js";
import {
  handleSetupServer,
  handlePreviewServer,
  handleAddRole,
  handleAddChannel,
  handleAiChat,
  handleChatButton,
  handleChatModal,
  handleGenerateRules,
  handleAnnounce,
  handleAuditServer,
  handleCreatePoll,
  handleHelp,
} from "./handlers.js";
import { logger } from "../lib/logger.js";

export async function startBot(): Promise<void> {
  const token = process.env["DISCORD_TOKEN"];
  if (!token) throw new Error("DISCORD_TOKEN environment variable is required");

  await registerCommands();

  const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages],
  });

  client.once(Events.ClientReady, (c) => {
    logger.info({ tag: c.user.tag, guilds: c.guilds.cache.size }, "Discord bot ready");
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      // Slash commands
      if (interaction.isChatInputCommand()) {
        const { commandName } = interaction;
        logger.info({ commandName, user: interaction.user.tag }, "Command received");

        switch (commandName) {
          case "setup-server":   await handleSetupServer(interaction); break;
          case "preview-server": await handlePreviewServer(interaction); break;
          case "add-role":       await handleAddRole(interaction); break;
          case "add-channel":    await handleAddChannel(interaction); break;
          case "ai-chat":        await handleAiChat(interaction); break;
          case "generate-rules": await handleGenerateRules(interaction); break;
          case "announce":       await handleAnnounce(interaction); break;
          case "audit-server":   await handleAuditServer(interaction); break;
          case "create-poll":    await handleCreatePoll(interaction); break;
          case "bot-help":       await handleHelp(interaction); break;
          default: await interaction.reply({ content: "Unknown command.", ephemeral: true });
        }
        return;
      }

      // Button clicks (chat continue)
      if (interaction.isButton() && interaction.customId.startsWith("chat:")) {
        await handleChatButton(interaction);
        return;
      }

      // Modal submissions (chat continue)
      if (interaction.isModalSubmit() && interaction.customId.startsWith("chat_modal:")) {
        await handleChatModal(interaction);
        return;
      }
    } catch (err) {
      logger.error({ err }, "Unhandled error in interaction handler");
      const msg = "❌ An unexpected error occurred. Please try again.";
      try {
        if ("deferred" in interaction && "replied" in interaction) {
          if (interaction.deferred || interaction.replied) {
            await (interaction as any).editReply(msg);
          } else {
            await (interaction as any).reply({ content: msg, ephemeral: true });
          }
        }
      } catch (_) {}
    }
  });

  client.on(Events.Error, (err) => {
    logger.error({ err }, "Discord client error");
  });

  await client.login(token);
}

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
  handleAiManage,
  handleSetupVerification,
  handleVerifyButton,
  handleCaptchaAnswer,
  handleHelp,
} from "./handlers.js";
import { logger } from "../lib/logger.js";

export async function startBot(): Promise<void> {
  const token = process.env["DISCORD_TOKEN"];
  if (!token) throw new Error("DISCORD_TOKEN environment variable is required");

  await registerCommands();

  // GuildMembers is a privileged intent — only add it if the user has enabled it
  // in the Discord Developer Portal (Bot → Privileged Gateway Intents → Server Members Intent)
  const intents = [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages];
  if (process.env["ENABLE_MEMBERS_INTENT"] === "true") {
    intents.push(GatewayIntentBits.GuildMembers);
  }

  const client = new Client({ intents });

  client.once(Events.ClientReady, (c) => {
    logger.info({ tag: c.user.tag, guilds: c.guilds.cache.size }, "Discord bot ready");
  });

  // Auto-assign Unverified role when a new member joins
  client.on(Events.GuildMemberAdd, async (member) => {
    try {
      const unverifiedRole = member.guild.roles.cache.find(
        (r) => r.name.toLowerCase() === "unverified"
      );
      if (unverifiedRole) {
        await member.roles.add(unverifiedRole);
        logger.info({ user: member.user.tag, guild: member.guild.name }, "Assigned Unverified role to new member");
      }
    } catch (err) {
      logger.error({ err, user: member.user.tag }, "Failed to assign Unverified role on join");
    }
  });

  client.on(Events.InteractionCreate, async (interaction) => {
    try {
      // ── Slash commands ──────────────────────────────────────────────────────
      if (interaction.isChatInputCommand()) {
        const { commandName } = interaction;
        logger.info({ commandName, user: interaction.user.tag }, "Command received");

        switch (commandName) {
          case "setup-server":       await handleSetupServer(interaction); break;
          case "preview-server":     await handlePreviewServer(interaction); break;
          case "add-role":           await handleAddRole(interaction); break;
          case "add-channel":        await handleAddChannel(interaction); break;
          case "ai-chat":            await handleAiChat(interaction); break;
          case "generate-rules":     await handleGenerateRules(interaction); break;
          case "announce":           await handleAnnounce(interaction); break;
          case "audit-server":       await handleAuditServer(interaction); break;
          case "create-poll":        await handleCreatePoll(interaction); break;
          case "ai-manage":           await handleAiManage(interaction); break;
          case "setup-verification": await handleSetupVerification(interaction); break;
          case "bot-help":           await handleHelp(interaction); break;
          default: await interaction.reply({ content: "Unknown command.", ephemeral: true });
        }
        return;
      }

      // ── Buttons ─────────────────────────────────────────────────────────────
      if (interaction.isButton()) {
        if (interaction.customId.startsWith("chat:"))           { await handleChatButton(interaction); return; }
        if (interaction.customId.startsWith("verify_start:"))   { await handleVerifyButton(interaction); return; }
        if (interaction.customId.startsWith("captcha_answer:")) { await handleCaptchaAnswer(interaction); return; }
        return;
      }

      // ── Modals ──────────────────────────────────────────────────────────────
      if (interaction.isModalSubmit()) {
        if (interaction.customId.startsWith("chat_modal:")) { await handleChatModal(interaction); return; }
        return;
      }
    } catch (err) {
      logger.error({ err }, "Unhandled error in interaction handler");
      const msg = "❌ An unexpected error occurred. Please try again.";
      try {
        if ("deferred" in interaction && "replied" in interaction) {
          if ((interaction as any).deferred || (interaction as any).replied) {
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

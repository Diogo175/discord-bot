import {
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  ColorResolvable,
  GuildChannelTypes,
} from "discord.js";
import { generateServerTemplate } from "./ai.js";
import { applyServerTemplate } from "./setup.js";
import { logger } from "../lib/logger.js";
import OpenAI from "openai";

const openai = new OpenAI({ apiKey: process.env["OPENAI_API_KEY"] });

export async function handleSetupServer(interaction: ChatInputCommandInteraction): Promise<void> {
  const theme = interaction.options.getString("theme", true);
  const guild = interaction.guild;

  if (!guild) {
    await interaction.reply({ content: "This command must be used in a server.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: false });

  try {
    await interaction.editReply("🤖 **Generating your server structure with AI...** This may take 15–30 seconds.");

    const template = await generateServerTemplate(theme);

    await interaction.editReply(`✅ **Structure generated!** Now building **${template.serverName}**...\n\n_Creating roles and channels — please wait..._`);

    let progressMsg = "";
    await applyServerTemplate(guild, template, async (msg) => {
      progressMsg = msg;
      try {
        await interaction.editReply(msg);
      } catch (_) {}
    });

    await interaction.editReply(
      `🎉 **Server setup complete!**\n\n` +
      `Your server **${template.serverName}** has been fully set up with:\n` +
      `• **${template.roles.length}** roles\n` +
      `• **${template.categories.length}** categories\n` +
      `• **${template.categories.reduce((sum, c) => sum + c.channels.length, 0)}** channels\n\n` +
      `Check the channels list and a summary has been posted in the first text channel!`
    );
  } catch (err) {
    logger.error({ err }, "setup-server failed");
    await interaction.editReply("❌ Something went wrong generating the server. Please try again.").catch(() => {});
  }
}

export async function handlePreviewServer(interaction: ChatInputCommandInteraction): Promise<void> {
  const theme = interaction.options.getString("theme", true);

  await interaction.deferReply({ ephemeral: true });

  try {
    await interaction.editReply("🤖 Generating preview...");

    const template = await generateServerTemplate(theme);

    const rolesText = template.roles.map((r) => `• **${r.name}** — ${r.description}`).join("\n");
    const categoriesText = template.categories
      .map((c) => {
        const channels = c.channels.map((ch) => `  ↳ ${ch.type === "voice" ? "🔊" : ch.type === "forum" ? "💬" : "#"} ${ch.name}`).join("\n");
        return `**${c.name}**\n${channels}`;
      })
      .join("\n\n");

    const embed = new EmbedBuilder()
      .setTitle(`🔍 Preview: ${template.serverName}`)
      .setDescription(template.description)
      .setColor(0x5865f2)
      .addFields(
        { name: "🎭 Roles", value: rolesText.slice(0, 1024), inline: false },
        { name: "📁 Structure", value: categoriesText.slice(0, 1024), inline: false }
      )
      .setFooter({ text: "Use /setup-server to actually create this structure" })
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (err) {
    logger.error({ err }, "preview-server failed");
    await interaction.editReply("❌ Failed to generate preview. Please try again.");
  }
}

export async function handleAddRole(interaction: ChatInputCommandInteraction): Promise<void> {
  const description = interaction.options.getString("description", true);
  const guild = interaction.guild;

  if (!guild) {
    await interaction.reply({ content: "Must be used in a server.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: false });

  try {
    await interaction.editReply("🤖 Generating role...");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{
        role: "user",
        content: `Generate a Discord role for: "${description}". Return JSON only:
{
  "name": "Role Name",
  "color": 0xFF5733,
  "hoist": true,
  "mentionable": false,
  "permissions": ["SendMessages", "ReadMessageHistory", "ViewChannel"],
  "description": "What this role is for"
}`
      }],
      response_format: { type: "json_object" },
    });

    const roleData = JSON.parse(response.choices[0]?.message?.content ?? "{}");

    let bits = BigInt(0);
    for (const perm of (roleData.permissions ?? []) as string[]) {
      const flag = PermissionFlagsBits[perm as keyof typeof PermissionFlagsBits];
      if (flag !== undefined) bits |= flag;
    }

    const role = await guild.roles.create({
      name: roleData.name,
      color: roleData.color as ColorResolvable,
      hoist: roleData.hoist ?? false,
      mentionable: roleData.mentionable ?? false,
      permissions: bits,
      reason: `Created by AI bot: ${description}`,
    });

    const embed = new EmbedBuilder()
      .setTitle("✅ Role Created")
      .setColor(roleData.color as ColorResolvable)
      .addFields(
        { name: "Name", value: role.name, inline: true },
        { name: "Mentionable", value: role.mentionable ? "Yes" : "No", inline: true },
        { name: "Hoisted", value: role.hoist ? "Yes" : "No", inline: true },
        { name: "Description", value: roleData.description ?? "N/A", inline: false },
      )
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (err) {
    logger.error({ err }, "add-role failed");
    await interaction.editReply("❌ Failed to create role. Please try again.");
  }
}

export async function handleAddChannel(interaction: ChatInputCommandInteraction): Promise<void> {
  const description = interaction.options.getString("description", true);
  const categoryName = interaction.options.getString("category") ?? null;
  const guild = interaction.guild;

  if (!guild) {
    await interaction.reply({ content: "Must be used in a server.", ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: false });

  try {
    await interaction.editReply("🤖 Generating channel...");

    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [{
        role: "user",
        content: `Generate a Discord channel for: "${description}". Return JSON only:
{
  "name": "channel-name",
  "type": "text",
  "topic": "Channel topic",
  "description": "What this channel is for"
}
Types: text, voice, forum, announcement. Name must be lowercase with hyphens.`
      }],
      response_format: { type: "json_object" },
    });

    const channelData = JSON.parse(response.choices[0]?.message?.content ?? "{}");

    let parentId: string | undefined;
    if (categoryName) {
      const found = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory &&
               c.name.toLowerCase() === categoryName.toLowerCase()
      );
      if (found) parentId = found.id;
    }

    const typeMap: Record<string, GuildChannelTypes> = {
      text: ChannelType.GuildText,
      voice: ChannelType.GuildVoice,
      forum: ChannelType.GuildForum,
      announcement: ChannelType.GuildAnnouncement,
    };

    const channelType: GuildChannelTypes = typeMap[channelData.type] ?? ChannelType.GuildText;

    const created = await guild.channels.create({
      name: channelData.name,
      type: channelType,
      parent: parentId,
      topic: channelData.type !== "voice" ? channelData.topic : undefined,
      reason: `Created by AI bot: ${description}`,
    });

    const typeLabel = { text: "# Text", voice: "🔊 Voice", forum: "💬 Forum", announcement: "📢 Announcement" }[channelData.type as string] ?? "# Text";

    const embed = new EmbedBuilder()
      .setTitle("✅ Channel Created")
      .setColor(0x57f287)
      .addFields(
        { name: "Channel", value: `${typeLabel} ${created.name}`, inline: true },
        { name: "Category", value: parentId ? (categoryName ?? "Found") : "None", inline: true },
        { name: "Topic", value: channelData.topic ?? "N/A", inline: false },
      )
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (err) {
    logger.error({ err }, "add-channel failed");
    await interaction.editReply("❌ Failed to create channel. Please try again.");
  }
}

export async function handleHelp(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle("🤖 AI Server Bot — Commands")
    .setDescription("I use AI to generate complete Discord server structures, roles, and channels.")
    .setColor(0x5865f2)
    .addFields(
      {
        name: "⚙️ `/setup-server <theme>`",
        value: "**Admin only.** Generates and creates a full server structure — roles, categories, and channels — based on your theme.\n_Example: `/setup-server gaming community for FPS players`_",
        inline: false,
      },
      {
        name: "🔍 `/preview-server <theme>`",
        value: "Preview what the AI would generate for a theme, without creating anything. Great for planning!\n_Example: `/preview-server anime fan club`_",
        inline: false,
      },
      {
        name: "🎭 `/add-role <description>`",
        value: "**Admin only.** Generate and add a single new role using AI.\n_Example: `/add-role VIP supporter with special perks`_",
        inline: false,
      },
      {
        name: "📝 `/add-channel <description> [category]`",
        value: "**Admin only.** Generate and add a single channel using AI, optionally into an existing category.\n_Example: `/add-channel place to share memes Entertainment`_",
        inline: false,
      },
    )
    .setFooter({ text: "Powered by OpenAI GPT-4o" })
    .setTimestamp();

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

import {
  ChatInputCommandInteraction,
  ButtonInteraction,
  ModalSubmitInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  ChannelType,
  ColorResolvable,
  GuildChannelTypes,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextChannel,
  OverwriteType,
  Guild,
  Role,
} from "discord.js";
import {
  generateServerTemplate,
  generateSingleRole,
  generateSingleChannel,
  generateRules,
  generateAnnouncement,
  auditServer,
  generatePoll,
  chatWithAI,
  generateManagePlan,
  type ServerContext,
} from "./ai.js";
import { applyServerTemplate } from "./setup.js";
import { getHistory, pushMessages, newSessionId } from "./chat-sessions.js";
import { generateCaptcha, setCaptcha, checkCaptcha } from "./verification.js";
import { executeManagePlan, type ManageAction } from "./manage.js";
import { logger } from "../lib/logger.js";

// ─── Existing commands ────────────────────────────────────────────────────────

export async function handleSetupServer(interaction: ChatInputCommandInteraction): Promise<void> {
  const theme = interaction.options.getString("theme", true);
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "This command must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 **Generating your server structure with AI...** This may take 15–30 seconds.");
    const template = await generateServerTemplate(theme);
    await interaction.editReply(`✅ **Structure generated!** Now building **${template.serverName}**...\n\n_Creating roles and channels — please wait..._`);
    await applyServerTemplate(guild, template, async (msg) => { try { await interaction.editReply(msg); } catch (_) {} });
    await interaction.editReply(
      `🎉 **Server setup complete!**\n\n` +
      `Your server **${template.serverName}** has been fully set up with:\n` +
      `• **${template.roles.length}** roles\n` +
      `• **${template.categories.length}** categories\n` +
      `• **${template.categories.reduce((s, c) => s + c.channels.length, 0)}** channels\n\n` +
      `A summary has been posted in the first text channel!`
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
      }).join("\n\n");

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
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 Generating role...");
    const roleData = await generateSingleRole(description);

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
      ).setTimestamp();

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
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 Generating channel...");
    const channelData = await generateSingleChannel(description);

    let parentId: string | undefined;
    if (categoryName) {
      const found = guild.channels.cache.find(
        (c) => c.type === ChannelType.GuildCategory && c.name.toLowerCase() === categoryName.toLowerCase()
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

    const typeLabel = { text: "# Text", voice: "🔊 Voice", forum: "💬 Forum", announcement: "📢 Announcement" }[channelData.type] ?? "# Text";
    const embed = new EmbedBuilder()
      .setTitle("✅ Channel Created")
      .setColor(0x57f287)
      .addFields(
        { name: "Channel", value: `${typeLabel} ${created.name}`, inline: true },
        { name: "Category", value: parentId ? (categoryName ?? "Found") : "None", inline: true },
        { name: "Topic", value: channelData.topic ?? "N/A", inline: false },
      ).setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (err) {
    logger.error({ err }, "add-channel failed");
    await interaction.editReply("❌ Failed to create channel. Please try again.");
  }
}

// ─── New commands ─────────────────────────────────────────────────────────────

export async function handleAiChat(interaction: ChatInputCommandInteraction): Promise<void> {
  const userMessage = interaction.options.getString("message", true);
  const sessionId = newSessionId();

  await interaction.deferReply();
  try {
    const history = getHistory(sessionId);
    const reply = await chatWithAI(history, userMessage);
    pushMessages(sessionId, userMessage, reply);

    const continueButton = new ButtonBuilder()
      .setCustomId(`chat:${sessionId}`)
      .setLabel("💬 Continue chatting")
      .setStyle(ButtonStyle.Primary);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(continueButton);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setDescription(reply)
      .setFooter({ text: `You: ${userMessage.slice(0, 80)}${userMessage.length > 80 ? "…" : ""}` });

    await interaction.editReply({ embeds: [embed], components: [row] });
  } catch (err) {
    logger.error({ err }, "ai-chat failed");
    await interaction.editReply("❌ Failed to get AI response. Please try again.");
  }
}

export async function handleChatButton(interaction: ButtonInteraction): Promise<void> {
  const sessionId = interaction.customId.replace("chat:", "");

  const modal = new ModalBuilder()
    .setCustomId(`chat_modal:${sessionId}`)
    .setTitle("Continue chatting with AI");

  const input = new TextInputBuilder()
    .setCustomId("chat_input")
    .setLabel("Your message")
    .setStyle(TextInputStyle.Paragraph)
    .setMaxLength(500)
    .setRequired(true);

  modal.addComponents(new ActionRowBuilder<TextInputBuilder>().addComponents(input));
  await interaction.showModal(modal);
}

export async function handleChatModal(interaction: ModalSubmitInteraction): Promise<void> {
  const sessionId = interaction.customId.replace("chat_modal:", "");
  const userMessage = interaction.fields.getTextInputValue("chat_input");

  await interaction.deferReply();
  try {
    const history = getHistory(sessionId);
    const reply = await chatWithAI(history, userMessage);
    pushMessages(sessionId, userMessage, reply);

    const continueButton = new ButtonBuilder()
      .setCustomId(`chat:${sessionId}`)
      .setLabel("💬 Continue chatting")
      .setStyle(ButtonStyle.Primary);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(continueButton);

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setDescription(reply)
      .setFooter({ text: `You: ${userMessage.slice(0, 80)}${userMessage.length > 80 ? "…" : ""}` });

    await interaction.editReply({ embeds: [embed], components: [row] });
  } catch (err) {
    logger.error({ err }, "chat-modal failed");
    await interaction.editReply("❌ Failed to get AI response. Please try again.");
  }
}

export async function handleGenerateRules(interaction: ChatInputCommandInteraction): Promise<void> {
  const theme = interaction.options.getString("theme", true);
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 Generating server rules...");
    const { title, rules } = await generateRules(theme);

    const rulesText = rules
      .map((r) => `**${r.number}. ${r.title}**\n${r.body}`)
      .join("\n\n");

    const embed = new EmbedBuilder()
      .setTitle(`📜 ${title}`)
      .setDescription(rulesText.slice(0, 4000))
      .setColor(0xfee75c)
      .setFooter({ text: "Breaking rules may result in a warning, mute, or ban." })
      .setTimestamp();

    // Try to post in a #rules channel, otherwise reply here
    const rulesChannel = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildText && c.name.toLowerCase().includes("rule")
    ) as TextChannel | undefined;

    if (rulesChannel) {
      await rulesChannel.send({ embeds: [embed] });
      await interaction.editReply(`✅ Rules posted in ${rulesChannel}!`);
    } else {
      await interaction.editReply({ content: "✅ Here are your generated server rules:", embeds: [embed] });
    }
  } catch (err) {
    logger.error({ err }, "generate-rules failed");
    await interaction.editReply("❌ Failed to generate rules. Please try again.");
  }
}

export async function handleAnnounce(interaction: ChatInputCommandInteraction): Promise<void> {
  const topic = interaction.options.getString("topic", true);
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply({ ephemeral: true });
  try {
    await interaction.editReply("🤖 Writing your announcement...");
    const { title, body, footer } = await generateAnnouncement(topic, guild.name);

    const embed = new EmbedBuilder()
      .setTitle(`📢 ${title}`)
      .setDescription(body)
      .setColor(0xeb459e)
      .setFooter({ text: footer })
      .setTimestamp();

    // Try announcement channel, then any text channel
    const announcementChannel = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildAnnouncement || (c.type === ChannelType.GuildText && c.name.toLowerCase().includes("announce"))
    ) as TextChannel | undefined;

    const target = announcementChannel ?? (guild.channels.cache.find((c) => c.type === ChannelType.GuildText) as TextChannel | undefined);

    if (target) {
      await target.send({ embeds: [embed] });
      await interaction.editReply(`✅ Announcement posted in ${target}!`);
    } else {
      await interaction.editReply({ content: "✅ Here is your announcement:", embeds: [embed] });
    }
  } catch (err) {
    logger.error({ err }, "announce failed");
    await interaction.editReply("❌ Failed to write announcement. Please try again.");
  }
}

export async function handleAuditServer(interaction: ChatInputCommandInteraction): Promise<void> {
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🔍 Analysing your server structure...");

    await guild.channels.fetch();
    await guild.roles.fetch();

    const roles = guild.roles.cache
      .filter((r) => r.name !== "@everyone")
      .map((r) => r.name);

    const channels = guild.channels.cache
      .filter((c) => c.type !== ChannelType.GuildCategory)
      .map((c) => {
        const parent = "parent" in c && c.parent ? c.parent.name : "No category";
        const typeLabel =
          c.type === ChannelType.GuildVoice ? "voice"
          : c.type === ChannelType.GuildAnnouncement ? "announcement"
          : c.type === ChannelType.GuildForum ? "forum"
          : "text";
        return { name: c.name, type: typeLabel, category: parent };
      });

    const result = await auditServer(guild.name, roles, channels);

    const scoreColor = result.score >= 75 ? 0x57f287 : result.score >= 50 ? 0xfee75c : 0xed4245;
    const scoreBar = "█".repeat(Math.round(result.score / 10)) + "░".repeat(10 - Math.round(result.score / 10));

    const priorityEmoji = { high: "🔴", medium: "🟡", low: "🟢" };
    const suggestions = result.suggestions
      .map((s) => `${priorityEmoji[s.priority]} ${s.suggestion}`)
      .join("\n");

    const embed = new EmbedBuilder()
      .setTitle(`🔎 Server Audit: ${guild.name}`)
      .setColor(scoreColor)
      .addFields(
        { name: "Score", value: `\`${scoreBar}\` **${result.score}/100**`, inline: false },
        { name: "Summary", value: result.summary, inline: false },
        { name: "✅ Strengths", value: result.strengths.map((s) => `• ${s}`).join("\n"), inline: false },
        { name: "💡 Suggestions", value: suggestions || "No suggestions!", inline: false },
      )
      .setFooter({ text: `${roles.length} roles · ${channels.length} channels analysed` })
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
  } catch (err) {
    logger.error({ err }, "audit-server failed");
    await interaction.editReply("❌ Failed to audit server. Please try again.");
  }
}

export async function handleCreatePoll(interaction: ChatInputCommandInteraction): Promise<void> {
  const topic = interaction.options.getString("topic", true);
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 Creating your poll...");
    const poll = await generatePoll(topic);

    const optionsText = poll.options.map((o) => `${o.emoji} ${o.text}`).join("\n");

    const embed = new EmbedBuilder()
      .setTitle(`📊 ${poll.question}`)
      .setDescription(optionsText)
      .setColor(0x57f287)
      .setFooter({ text: "React below to vote!" })
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });

    // Fetch the reply message and add reactions
    const sent = await interaction.fetchReply();
    for (const option of poll.options) {
      await sent.react(option.emoji).catch(() => {});
    }
  } catch (err) {
    logger.error({ err }, "create-poll failed");
    await interaction.editReply("❌ Failed to create poll. Please try again.");
  }
}

export async function handleAiManage(interaction: ChatInputCommandInteraction): Promise<void> {
  const request = interaction.options.getString("request", true);
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  await interaction.deferReply();
  try {
    await interaction.editReply("🤖 Analysing your request and reading server structure...");

    // Build server context from live guild data
    await guild.channels.fetch();
    await guild.roles.fetch();

    const context: ServerContext = {
      roles: guild.roles.cache
        .filter((r) => r.name !== "@everyone")
        .map((r) => ({ id: r.id, name: r.name })),
      channels: guild.channels.cache
        .filter((c) => c.type !== ChannelType.GuildCategory)
        .map((c) => {
          const typeLabel =
            c.type === ChannelType.GuildVoice ? "voice"
            : c.type === ChannelType.GuildAnnouncement ? "announcement"
            : c.type === ChannelType.GuildForum ? "forum"
            : "text";
          return { id: c.id, name: c.name, type: typeLabel };
        }),
    };

    await interaction.editReply(`🤖 Planning changes for: _"${request}"_...`);

    const plan = await generateManagePlan(request, context);

    if (!plan.actions || plan.actions.length === 0) {
      const embed = new EmbedBuilder()
        .setTitle("🤔 Couldn't figure out what to do")
        .setDescription(plan.understood)
        .setColor(0xfee75c)
        .setFooter({ text: "Try rephrasing your request. Example: 'make the VIP role able to write in #general'" });
      await interaction.editReply({ content: "", embeds: [embed] });
      return;
    }

    await interaction.editReply(`⚙️ Applying **${plan.actions.length}** change${plan.actions.length > 1 ? "s" : ""}...`);

    const results = await executeManagePlan(guild, { ...plan, actions: plan.actions as ManageAction[] });

    const embed = new EmbedBuilder()
      .setTitle("✅ Server Updated")
      .setColor(0x57f287)
      .addFields(
        { name: "📋 Request understood as", value: plan.understood, inline: false },
        { name: "🔧 Changes made", value: results.join("\n") || "No changes", inline: false },
      )
      .setFooter({ text: "Powered by Groq AI · Llama 3.3 70B" })
      .setTimestamp();

    await interaction.editReply({ content: "", embeds: [embed] });
    logger.info({ guild: guild.name, request, actions: plan.actions.length }, "ai-manage executed");
  } catch (err) {
    logger.error({ err }, "ai-manage failed");
    await interaction.editReply("❌ Failed to apply changes. Make sure the bot has Administrator permission and try again.");
  }
}

export async function handleSetupVerification(interaction: ChatInputCommandInteraction): Promise<void> {
  const guild = interaction.guild;
  if (!guild) { await interaction.reply({ content: "Must be used in a server.", ephemeral: true }); return; }

  const verificationType = (interaction.options.getString("type") ?? "button") as "button" | "captcha";
  const existingMemberRole = interaction.options.getRole("member_role");

  await interaction.deferReply({ ephemeral: true });

  try {
    await interaction.editReply("⚙️ Setting up verification system...");

    // 1. Get or create the Member role
    let memberRole: Role;
    if (existingMemberRole) {
      memberRole = await guild.roles.fetch(existingMemberRole.id) as Role;
    } else {
      const existing = guild.roles.cache.find((r) => r.name.toLowerCase() === "member");
      memberRole = existing ?? await guild.roles.create({
        name: "Member",
        color: 0x57f287,
        hoist: false,
        mentionable: false,
        permissions: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
          PermissionFlagsBits.AddReactions,
          PermissionFlagsBits.UseApplicationCommands,
        ],
        reason: "Verification system setup",
      });
    }

    // 2. Create the Unverified role (no permissions at all)
    const existingUnverified = guild.roles.cache.find((r) => r.name.toLowerCase() === "unverified");
    const unverifiedRole = existingUnverified ?? await guild.roles.create({
      name: "Unverified",
      color: 0x99aab5,
      hoist: false,
      mentionable: false,
      permissions: [],
      reason: "Verification system setup",
    });

    // 3. Lock all existing channels from Unverified role (skip threads — they inherit from parent)
    await interaction.editReply("🔒 Locking channels for unverified members...");
    for (const channel of guild.channels.cache.values()) {
      if (channel.name === "verify" || channel.name === "verification") continue;
      if (!("permissionOverwrites" in channel)) continue;
      try {
        await channel.permissionOverwrites.edit(unverifiedRole, { ViewChannel: false });
      } catch (_) {}
    }

    // 4. Create or reuse the #verify channel
    const existingVerify = guild.channels.cache.find(
      (c) => c.type === ChannelType.GuildText && (c.name === "verify" || c.name === "verification")
    ) as TextChannel | undefined;

    const verifyChannel = existingVerify ?? await guild.channels.create({
      name: "verify",
      type: ChannelType.GuildText,
      topic: "Click the button below to verify and gain access to the server.",
      permissionOverwrites: [
        { id: guild.roles.everyone, type: OverwriteType.Role, deny: [PermissionFlagsBits.ViewChannel] },
        { id: unverifiedRole.id, type: OverwriteType.Role, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory], deny: [PermissionFlagsBits.SendMessages] },
        { id: guild.members.me!.id, type: OverwriteType.Member, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages] },
      ],
      reason: "Verification system setup",
    }) as TextChannel;

    // 5. Post the verification embed + button
    const typeLabel = verificationType === "captcha" ? "🧩 Complete Captcha" : "✅ Click to Verify";
    const typeDesc = verificationType === "captcha"
      ? "Click the button below and solve a quick math question to prove you're human."
      : "Click the button below to instantly verify yourself and gain access to the server.";

    const embed = new EmbedBuilder()
      .setTitle("🔐 Server Verification")
      .setDescription(`Welcome! This server requires verification before you can access channels.\n\n${typeDesc}`)
      .setColor(0x5865f2)
      .addFields(
        { name: "Why verify?", value: "Verification keeps the server safe from bots and spam.", inline: false }
      )
      .setFooter({ text: `Verification type: ${verificationType}` });

    const verifyButton = new ButtonBuilder()
      .setCustomId(`verify_start:${verificationType}:${memberRole.id}:${unverifiedRole.id}`)
      .setLabel(typeLabel)
      .setStyle(ButtonStyle.Success);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(verifyButton);

    // Clear old messages in the channel and post fresh
    try {
      const messages = await verifyChannel.messages.fetch({ limit: 10 });
      await verifyChannel.bulkDelete(messages);
    } catch (_) {}

    await verifyChannel.send({ embeds: [embed], components: [row] });

    await interaction.editReply(
      `✅ **Verification system is live!**\n\n` +
      `• **Type:** ${verificationType}\n` +
      `• **Verify channel:** ${verifyChannel}\n` +
      `• **Unverified role:** ${unverifiedRole}\n` +
      `• **Member role:** ${memberRole}\n\n` +
      `**⚠️ Important:** Make sure the bot's role is above **${unverifiedRole.name}** and **${memberRole.name}** in your role list (Server Settings → Roles).\n\n` +
      `**⚠️ For auto-role on join:** Enable **Server Members Intent** in the [Discord Developer Portal](https://discord.com/developers/applications) → Your App → Bot → Privileged Gateway Intents.`
    );

    logger.info({ guild: guild.name, type: verificationType }, "Verification system set up");
  } catch (err) {
    logger.error({ err }, "setup-verification failed");
    await interaction.editReply("❌ Failed to set up verification. Make sure the bot has Administrator permission.");
  }
}

export async function handleVerifyButton(interaction: ButtonInteraction): Promise<void> {
  // customId: verify_start:TYPE:MEMBER_ROLE_ID:UNVERIFIED_ROLE_ID
  const [, verificationType, memberRoleId, unverifiedRoleId] = interaction.customId.split(":");
  const guild = interaction.guild;
  const member = interaction.member;

  if (!guild || !member || typeof member.user === "string") {
    await interaction.reply({ content: "Could not find your membership. Please contact an admin.", ephemeral: true });
    return;
  }

  if (verificationType === "button") {
    // Instant verify
    try {
      await (interaction.member as any).roles.add(memberRoleId);
      await (interaction.member as any).roles.remove(unverifiedRoleId).catch(() => {});
      await interaction.reply({ content: "✅ You've been verified! Welcome to the server!", ephemeral: true });
      logger.info({ user: interaction.user.tag }, "User verified (button)");
    } catch (err) {
      logger.error({ err }, "Button verify failed");
      await interaction.reply({ content: "❌ Verification failed. Please contact an admin.", ephemeral: true });
    }
    return;
  }

  // Captcha verify — show math question
  const { question, correct, options } = generateCaptcha();
  setCaptcha(interaction.user.id, correct);

  const buttons = options.map((opt) =>
    new ButtonBuilder()
      .setCustomId(`captcha_answer:${opt}:${memberRoleId}:${unverifiedRoleId}`)
      .setLabel(String(opt))
      .setStyle(ButtonStyle.Primary)
  );

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

  await interaction.reply({
    content: `🧩 **Solve this to verify:**\n\n**What is ${question}?**\n\nPick the correct answer below. You have 5 minutes.`,
    components: [row],
    ephemeral: true,
  });
}

export async function handleCaptchaAnswer(interaction: ButtonInteraction): Promise<void> {
  // customId: captcha_answer:CHOSEN:MEMBER_ROLE_ID:UNVERIFIED_ROLE_ID
  const [, chosenStr, memberRoleId, unverifiedRoleId] = interaction.customId.split(":");
  const chosen = parseInt(chosenStr, 10);

  const result = checkCaptcha(interaction.user.id, chosen);

  if (result === "correct") {
    try {
      await (interaction.member as any).roles.add(memberRoleId);
      await (interaction.member as any).roles.remove(unverifiedRoleId).catch(() => {});
      await interaction.update({ content: "✅ Correct! You've been verified — welcome to the server! 🎉", components: [] });
      logger.info({ user: interaction.user.tag }, "User verified (captcha)");
    } catch (err) {
      logger.error({ err }, "Captcha verify role assign failed");
      await interaction.update({ content: "❌ Verified but failed to assign role. Contact an admin.", components: [] });
    }
  } else if (result === "expired") {
    await interaction.update({ content: "⏰ Your captcha expired. Click the verify button again to get a new one.", components: [] });
  } else {
    // Wrong — show new captcha immediately
    const { question, correct, options } = generateCaptcha();
    setCaptcha(interaction.user.id, correct);

    const buttons = options.map((opt) =>
      new ButtonBuilder()
        .setCustomId(`captcha_answer:${opt}:${memberRoleId}:${unverifiedRoleId}`)
        .setLabel(String(opt))
        .setStyle(ButtonStyle.Primary)
    );
    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(buttons);

    await interaction.update({
      content: `❌ Wrong answer! Try again:\n\n**What is ${question}?**`,
      components: [row],
    });
  }
}

export async function handleHelp(interaction: ChatInputCommandInteraction): Promise<void> {
  const embed = new EmbedBuilder()
    .setTitle("🤖 AI Server Bot — Commands")
    .setDescription("I use AI to generate, manage, and improve your Discord server.")
    .setColor(0x5865f2)
    .addFields(
      { name: "🏗️ Server Setup", value: "`/setup-server <theme>` — AI builds a full server (Admin)\n`/preview-server <theme>` — Preview without creating anything", inline: false },
      { name: "🧩 Add Stuff", value: "`/add-role <description>` — AI creates a role (Admin)\n`/add-channel <description>` — AI creates a channel (Admin)", inline: false },
      { name: "🤖 AI Tools", value: "`/ai-chat <message>` — Chat with the AI assistant\n`/audit-server` — AI reviews your server and gives tips\n`/generate-rules <theme>` — AI writes your server rules (Admin)\n`/announce <topic>` — AI writes an announcement (Admin)\n`/create-poll <topic>` — AI creates a poll with emoji votes", inline: false },
      { name: "🔐 Verification", value: "`/setup-verification [type] [member_role]` — Set up button or captcha verification (Admin)\nNew members get **Unverified** role → can only see #verify → click to get **Member** role", inline: false },
      { name: "🛠️ AI Server Manager", value: "`/ai-manage <request>` — Control your server with plain English (Admin)\nExamples:\n• _make VIP able to write in #announcements_\n• _restrict #staff to Moderator role only_\n• _lock #general for everyone_\n• _set 10s slowmode in #chat_", inline: false },
    )
    .setFooter({ text: "Powered by Groq · Llama 3.3 70B" })
    .setTimestamp();

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

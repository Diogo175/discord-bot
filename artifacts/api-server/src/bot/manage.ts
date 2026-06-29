import {
  Guild,
  ChannelType,
  PermissionFlagsBits,
  TextChannel,
  VoiceChannel,
  NewsChannel,
  ForumChannel,
  OverwriteType,
} from "discord.js";
import { logger } from "../lib/logger.js";

export type ManageAction =
  | { type: "allow_role_to_send"; roleId: string; channelId: string }
  | { type: "deny_role_to_send"; roleId: string; channelId: string }
  | { type: "allow_role_to_view"; roleId: string; channelId: string }
  | { type: "deny_role_to_view"; roleId: string; channelId: string }
  | { type: "restrict_channel_to_role"; channelId: string; roleIds: string[] }
  | { type: "make_channel_public"; channelId: string }
  | { type: "make_channel_read_only"; channelId: string }
  | { type: "lock_channel"; channelId: string }
  | { type: "unlock_channel"; channelId: string }
  | { type: "set_slowmode"; channelId: string; seconds: number }
  | { type: "grant_role_permission"; roleId: string; permission: string }
  | { type: "revoke_role_permission"; roleId: string; permission: string }
  | { type: "make_role_admin"; roleId: string }
  | { type: "set_channel_topic"; channelId: string; topic: string };

export interface ManagePlan {
  understood: string;
  actions: ManageAction[];
  summary: string;
}

type WritableChannel = TextChannel | VoiceChannel | NewsChannel | ForumChannel;

function isWritableChannel(ch: unknown): ch is WritableChannel {
  return (
    ch instanceof Object &&
    "permissionOverwrites" in (ch as object) &&
    "type" in (ch as object) &&
    [
      ChannelType.GuildText,
      ChannelType.GuildVoice,
      ChannelType.GuildAnnouncement,
      ChannelType.GuildForum,
      ChannelType.GuildStageVoice,
    ].includes((ch as any).type)
  );
}

function resolvePermFlag(name: string): bigint | null {
  const key = name as keyof typeof PermissionFlagsBits;
  return PermissionFlagsBits[key] ?? null;
}

export async function executeManagePlan(guild: Guild, plan: ManagePlan): Promise<string[]> {
  const results: string[] = [];

  for (const action of plan.actions) {
    try {
      switch (action.type) {
        case "allow_role_to_send": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for allow_role_to_send`); break; }
          await ch.permissionOverwrites.edit(action.roleId, { SendMessages: true }, { type: OverwriteType.Role });
          const role = guild.roles.cache.get(action.roleId);
          results.push(`✅ **${role?.name ?? action.roleId}** can now send messages in **#${ch.name}**`);
          break;
        }
        case "deny_role_to_send": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for deny_role_to_send`); break; }
          await ch.permissionOverwrites.edit(action.roleId, { SendMessages: false }, { type: OverwriteType.Role });
          const role = guild.roles.cache.get(action.roleId);
          results.push(`✅ **${role?.name ?? action.roleId}** can no longer send messages in **#${ch.name}**`);
          break;
        }
        case "allow_role_to_view": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for allow_role_to_view`); break; }
          await ch.permissionOverwrites.edit(action.roleId, { ViewChannel: true }, { type: OverwriteType.Role });
          const role = guild.roles.cache.get(action.roleId);
          results.push(`✅ **${role?.name ?? action.roleId}** can now see **#${ch.name}**`);
          break;
        }
        case "deny_role_to_view": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for deny_role_to_view`); break; }
          await ch.permissionOverwrites.edit(action.roleId, { ViewChannel: false }, { type: OverwriteType.Role });
          const role = guild.roles.cache.get(action.roleId);
          results.push(`✅ **${role?.name ?? action.roleId}** can no longer see **#${ch.name}**`);
          break;
        }
        case "restrict_channel_to_role": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for restrict_channel_to_role`); break; }
          // Deny @everyone
          await ch.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false }, { type: OverwriteType.Role });
          // Allow each specified role
          const roleNames: string[] = [];
          for (const roleId of action.roleIds) {
            await ch.permissionOverwrites.edit(roleId, { ViewChannel: true, SendMessages: true }, { type: OverwriteType.Role });
            roleNames.push(guild.roles.cache.get(roleId)?.name ?? roleId);
          }
          results.push(`✅ **#${ch.name}** is now restricted to: **${roleNames.join(", ")}**`);
          break;
        }
        case "make_channel_public": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for make_channel_public`); break; }
          await ch.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: true, SendMessages: true }, { type: OverwriteType.Role });
          results.push(`✅ **#${ch.name}** is now public — everyone can see and chat`);
          break;
        }
        case "make_channel_read_only": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for make_channel_read_only`); break; }
          await ch.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: true, SendMessages: false }, { type: OverwriteType.Role });
          results.push(`✅ **#${ch.name}** is now read-only for everyone`);
          break;
        }
        case "lock_channel": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for lock_channel`); break; }
          await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: false }, { type: OverwriteType.Role });
          results.push(`✅ **#${ch.name}** is now locked — nobody can send messages`);
          break;
        }
        case "unlock_channel": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!isWritableChannel(ch)) { results.push(`⚠️ Channel not found for unlock_channel`); break; }
          await ch.permissionOverwrites.edit(guild.roles.everyone, { SendMessages: true }, { type: OverwriteType.Role });
          results.push(`✅ **#${ch.name}** is now unlocked — everyone can chat again`);
          break;
        }
        case "set_slowmode": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!ch || !(ch instanceof TextChannel)) { results.push(`⚠️ Text channel not found for set_slowmode`); break; }
          await ch.setRateLimitPerUser(action.seconds);
          const label = action.seconds === 0 ? "disabled" : `${action.seconds}s`;
          results.push(`✅ Slowmode in **#${ch.name}** set to **${label}**`);
          break;
        }
        case "grant_role_permission": {
          const role = guild.roles.cache.get(action.roleId);
          if (!role) { results.push(`⚠️ Role not found for grant_role_permission`); break; }
          const flag = resolvePermFlag(action.permission);
          if (!flag) { results.push(`⚠️ Unknown permission: ${action.permission}`); break; }
          await role.setPermissions(role.permissions.add(flag));
          results.push(`✅ **${role.name}** now has the **${action.permission}** permission`);
          break;
        }
        case "revoke_role_permission": {
          const role = guild.roles.cache.get(action.roleId);
          if (!role) { results.push(`⚠️ Role not found for revoke_role_permission`); break; }
          const flag = resolvePermFlag(action.permission);
          if (!flag) { results.push(`⚠️ Unknown permission: ${action.permission}`); break; }
          await role.setPermissions(role.permissions.remove(flag));
          results.push(`✅ **${role.name}** no longer has the **${action.permission}** permission`);
          break;
        }
        case "make_role_admin": {
          const role = guild.roles.cache.get(action.roleId);
          if (!role) { results.push(`⚠️ Role not found for make_role_admin`); break; }
          await role.setPermissions(role.permissions.add(PermissionFlagsBits.Administrator));
          results.push(`✅ **${role.name}** now has **Administrator** permissions`);
          break;
        }
        case "set_channel_topic": {
          const ch = guild.channels.cache.get(action.channelId);
          if (!(ch instanceof TextChannel) && !(ch instanceof NewsChannel)) { results.push(`⚠️ Channel not found for set_channel_topic`); break; }
          await ch.setTopic(action.topic);
          results.push(`✅ **#${ch.name}** topic set to: _${action.topic}_`);
          break;
        }
        default:
          results.push(`⚠️ Unknown action type`);
      }
    } catch (err) {
      logger.error({ err, action }, "Failed to execute manage action");
      results.push(`❌ Failed to execute action: ${(err as Error).message}`);
    }
  }

  return results;
}

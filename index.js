require("dotenv").config();
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  EmbedBuilder,
  Events,
  GatewayIntentBits,
  MessageFlags,
  PermissionFlagsBits,
  StringSelectMenuBuilder,
} = require("discord.js");
const fs = require("node:fs/promises");
const path = require("node:path");

const {
  DISCORD_TOKEN,
  TICKET_CATEGORY_ID,
  STAFF_ROLE_ID,
  CLOSED_TICKET_CATEGORY_ID,
  WELCOME_CHANNEL_ID,
  RULES_CHANNEL_ID,
  PINGS_CHANNEL_ID,
  GROUP_CHANNEL_ID,
  START_CHATTING_URL,
  ENABLE_MEMBER_WELCOME,
  PREFIX,
} = process.env;
const PANEL_SELECT_ID = "ticket_type_select";
const CLOSE_BUTTON_ID = "ticket_close";
const COMMAND_PREFIX = (PREFIX?.trim() || "0").toLowerCase();
const TRANSCRIPTS_DIR = path.join(__dirname, "transcripts");
const PANEL_IMAGE_PATH = path.join(
  __dirname,
  "assets",
  "panel-banner.png"
);
const BOT_LOCK_PATH = path.join(__dirname, ".bot.lock");

if (!DISCORD_TOKEN) {
  console.error("Missing DISCORD_TOKEN in .env");
  process.exit(1);
}

async function acquireBotLock() {
  try {
    await fs.writeFile(BOT_LOCK_PATH, String(process.pid), { flag: "wx" });
  } catch (error) {
    console.error("Another bot instance appears to be running. Stop old process and try again.");
    process.exit(1);
  }
}

async function releaseBotLock() {
  try {
    await fs.unlink(BOT_LOCK_PATH);
  } catch {}
}

const TICKET_OPTIONS = {
  purchase: {
    key: "purchase",
    label: "Purchase",
    description: "For purchasing inquiries",
    emoji: "💳",
  },
  support: {
    key: "support",
    label: "Support",
    description: "For technical support",
    emoji: "🛠️",
  },
  information: {
    key: "information",
    label: "Information",
    description: "For general questions",
    emoji: "ℹ️",
  },
};

const CLEAN_TICKET_CATEGORY_ID = TICKET_CATEGORY_ID?.trim() || null;
const CLEAN_STAFF_ROLE_ID = STAFF_ROLE_ID?.trim() || null;
const CLEAN_CLOSED_TICKET_CATEGORY_ID = CLOSED_TICKET_CATEGORY_ID?.trim() || null;
const CLEAN_WELCOME_CHANNEL_ID = WELCOME_CHANNEL_ID?.trim() || null;
const CLEAN_RULES_CHANNEL_ID = RULES_CHANNEL_ID?.trim() || null;
const CLEAN_PINGS_CHANNEL_ID = PINGS_CHANNEL_ID?.trim() || null;
const CLEAN_GROUP_CHANNEL_ID = GROUP_CHANNEL_ID?.trim() || null;
const CLEAN_START_CHATTING_URL = START_CHATTING_URL?.trim() || null;
const MEMBER_WELCOME_ENABLED = String(ENABLE_MEMBER_WELCOME ?? "true").toLowerCase() !== "false";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    ...(MEMBER_WELCOME_ENABLED ? [GatewayIntentBits.GuildMembers] : []),
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
  ],
});

function extractSnowflake(value) {
  if (!value) return null;
  const match = String(value).match(/\d{17,20}/);
  return match ? match[0] : null;
}

function isSnowflake(value) {
  return /^\d{17,20}$/.test(String(value ?? ""));
}

async function resolveGuildFromInteraction(interaction) {
  if (interaction.guild) return { guild: interaction.guild };
  if (!interaction.guildId) {
    return { error: "This action can only be used inside a server." };
  }

  const cachedGuild = interaction.client.guilds.cache.get(interaction.guildId);
  if (cachedGuild) return { guild: cachedGuild };

  try {
    const fetchedGuild = await interaction.client.guilds.fetch(interaction.guildId);
    return { guild: fetchedGuild };
  } catch (error) {
    if (error && error.code === 10004) {
      return {
        error:
          "I am not a member of this server. Re-invite me using bot + applications.commands scopes, then try again.",
      };
    }
    throw error;
  }
}

async function respondEphemeral(interaction, content) {
  if (interaction.deferred) {
    await interaction.editReply(content);
    return;
  }

  if (interaction.replied) {
    await interaction.followUp({ content, flags: MessageFlags.Ephemeral });
    return;
  }

  await interaction.reply({ content, flags: MessageFlags.Ephemeral });
}

async function resolveConfiguredCategory(guild) {
  if (!CLEAN_TICKET_CATEGORY_ID) return null;
  const categoryId = extractSnowflake(CLEAN_TICKET_CATEGORY_ID);
  if (!categoryId || !isSnowflake(categoryId)) {
    throw new Error("TICKET_CATEGORY_ID is invalid. It must be a Discord ID.");
  }

  const cached = guild.channels.cache.get(categoryId);
  if (cached) {
    if (cached.type !== ChannelType.GuildCategory) {
      throw new Error("TICKET_CATEGORY_ID is not a category channel.");
    }
    return cached;
  }

  const fetched = await guild.channels.fetch(categoryId);
  if (!fetched || fetched.type !== ChannelType.GuildCategory) {
    throw new Error("TICKET_CATEGORY_ID is not a category channel.");
  }
  return fetched;
}

async function resolveConfiguredClosedCategory(guild) {
  if (!CLEAN_CLOSED_TICKET_CATEGORY_ID) return null;
  const categoryId = extractSnowflake(CLEAN_CLOSED_TICKET_CATEGORY_ID);
  if (!categoryId || !isSnowflake(categoryId)) {
    throw new Error("CLOSED_TICKET_CATEGORY_ID is invalid. It must be a Discord ID.");
  }

  const cached = guild.channels.cache.get(categoryId);
  if (cached) {
    if (cached.type !== ChannelType.GuildCategory) {
      throw new Error("CLOSED_TICKET_CATEGORY_ID is not a category channel.");
    }
    return cached;
  }

  const fetched = await guild.channels.fetch(categoryId);
  if (!fetched || fetched.type !== ChannelType.GuildCategory) {
    throw new Error("CLOSED_TICKET_CATEGORY_ID is not a category channel.");
  }
  return fetched;
}

async function resolveConfiguredStaffRole(guild) {
  if (!CLEAN_STAFF_ROLE_ID) return null;
  const roleId = extractSnowflake(CLEAN_STAFF_ROLE_ID);
  if (!roleId || !isSnowflake(roleId)) {
    throw new Error("STAFF_ROLE_ID is invalid. It must be a Discord ID.");
  }

  const cached = guild.roles.cache.get(roleId);
  if (cached) return cached;

  const fetched = await guild.roles.fetch(roleId);
  if (!fetched) {
    throw new Error("STAFF_ROLE_ID was not found in this server.");
  }
  return fetched;
}

function normalizeChannelSlug(input) {
  return input.toLowerCase().replace(/[^a-z0-9-]/g, "-");
}

function buildTicketTopic(userId, typeKey) {
  return `ticket-owner:${userId};ticket-type:${typeKey}`;
}

function getTicketOwnerIdFromTopic(topic) {
  if (!topic) return null;
  const match = topic.match(/ticket-owner:(\d{17,20})/);
  return match ? match[1] : null;
}

function getTicketTypeFromTopic(topic) {
  if (!topic) return null;
  const match = topic.match(/ticket-type:([a-z0-9-]+)/);
  return match ? match[1] : null;
}

function getTicketStatusFromTopic(topic) {
  if (!topic) return "open";
  const match = topic.match(/ticket-status:([a-z0-9-]+)/);
  return match ? match[1] : "open";
}

function createFancyEmbed({ color, title, description }) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp();
}

function channelMentionFromEnvId(rawId, fallback) {
  const id = extractSnowflake(rawId);
  return id ? `<#${id}>` : fallback;
}

function resolveStartChattingUrl(guildId) {
  if (!CLEAN_START_CHATTING_URL) return null;
  const maybeChannelId = extractSnowflake(CLEAN_START_CHATTING_URL);
  if (maybeChannelId) {
    return `https://discord.com/channels/${guildId}/${maybeChannelId}`;
  }

  try {
    const parsed = new URL(CLEAN_START_CHATTING_URL);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return CLEAN_START_CHATTING_URL;
    }
  } catch {}
  return null;
}

function createWelcomeEmbed(member) {
  const rulesMention = channelMentionFromEnvId(CLEAN_RULES_CHANNEL_ID, "`#rules`");
  const pingsMention = channelMentionFromEnvId(CLEAN_PINGS_CHANNEL_ID, "`#pings`");

  return new EmbedBuilder()
    .setColor(0x57f287)
    .setDescription(
      [
        `👑 **welcome, ${member.user.username}!**`,
        "",
        `**1.** Read Our ${rulesMention}`,
        `**2.** Check Out ${pingsMention}`,
      ].join("\n")
    )
    .setThumbnail(member.user.displayAvatarURL({ extension: "png", size: 256 }))
    .setTimestamp();
}

function createWelcomeButtons(guildId) {
  const row = new ActionRowBuilder();
  const startChattingUrl = resolveStartChattingUrl(guildId);

  if (startChattingUrl) {
    row.addComponents(
      new ButtonBuilder()
        .setLabel("start chatting")
        .setStyle(ButtonStyle.Link)
        .setURL(startChattingUrl)
    );
  }

  return row.components.length ? [row] : [];
}

function starsFromRating(rating) {
  return "⭐".repeat(rating);
}

function generateVouchId() {
  return Math.floor(10000 + Math.random() * 90000).toString();
}

async function archiveTicketChannel(channel, ownerId, closedByTag, closedCategory) {
  const ticketType = getTicketTypeFromTopic(channel.topic) ?? "ticket";

  if (ownerId) {
    try {
      const ownerUser = await client.users.fetch(ownerId);
      const closedEmbed = createFancyEmbed({
        color: 0xed4245,
        title: "Ticket Closed",
        description: `Your **${ticketType}** ticket in **${channel.guild.name}** was closed by **${closedByTag}**.`,
      });
      await ownerUser.send({ embeds: [closedEmbed] });
    } catch (dmError) {
      console.warn("Could not DM ticket owner on close:", dmError?.message ?? dmError);
    }
  }

  const archivedName = channel.name.startsWith("closed-")
    ? channel.name
    : `closed-${channel.name}`.slice(0, 100);
  const newTopic = `${channel.topic ?? ""};ticket-status:closed;closed-by:${closedByTag}`.slice(0, 1024);

  const overwrites = [
    {
      id: channel.guild.roles.everyone.id,
      deny: [PermissionFlagsBits.ViewChannel],
    },
  ];

  if (ownerId) {
    overwrites.push({
      id: ownerId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
      deny: [PermissionFlagsBits.SendMessages],
    });
  }

  const staffRoleId = extractSnowflake(CLEAN_STAFF_ROLE_ID);
  if (staffRoleId) {
    overwrites.push({
      id: staffRoleId,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.SendMessages,
      ],
    });
  }

  const botMember = channel.guild.members.me ?? (await channel.guild.members.fetchMe());
  overwrites.push({
    id: botMember.id,
    allow: [
      PermissionFlagsBits.ViewChannel,
      PermissionFlagsBits.ReadMessageHistory,
      PermissionFlagsBits.SendMessages,
      PermissionFlagsBits.ManageChannels,
    ],
  });

  await channel.edit({
    name: archivedName,
    parent: closedCategory?.id ?? channel.parentId ?? undefined,
    topic: newTopic,
    permissionOverwrites: overwrites,
    reason: `Ticket closed by ${closedByTag}`,
  });

  const closedNotice = createFancyEmbed({
    color: 0xed4245,
    title: "Ticket Archived",
    description:
      `Closed by **${closedByTag}**.\n` +
      "This ticket is now read-only for the ticket owner.",
  });
  await channel.send({ embeds: [closedNotice], components: [] });
}

async function ensureTranscriptsDir() {
  await fs.mkdir(TRANSCRIPTS_DIR, { recursive: true });
}

function sanitizeForFileName(input) {
  return String(input).replace(/[^a-z0-9-_]/gi, "_");
}

async function createTicketTranscriptFile(channel) {
  const fetched = await channel.messages.fetch({ limit: 100 });
  const chronological = [...fetched.values()].reverse();

  const lines = chronological.map((message) => {
    const time = message.createdAt.toISOString();
    const author = `${message.author.tag} (${message.author.id})`;
    const content = message.content?.trim() || "<no text>";
    const attachments = [...message.attachments.values()]
      .map((attachment) => attachment.url)
      .join(", ");
    const attachmentPart = attachments ? ` | attachments: ${attachments}` : "";
    return `[${time}] ${author}: ${content}${attachmentPart}`;
  });

  const fileName = `${sanitizeForFileName(channel.name)}-${Date.now()}.txt`;
  const fullPath = path.join(TRANSCRIPTS_DIR, fileName);
  await fs.writeFile(fullPath, lines.join("\n"), "utf8");
  return fullPath;
}

async function sendTranscriptToOwner(ownerId, guildName, transcriptPath) {
  if (!ownerId) return;
  try {
    const owner = await client.users.fetch(ownerId);
    await owner.send({
      content: `Transcript from your closed ticket in **${guildName}**:`,
      files: [transcriptPath],
    });
  } catch (error) {
    console.warn("Could not send transcript DM:", error?.message ?? error);
  }
}

function isSupportedImageContentType(contentType) {
  if (!contentType) return false;
  return (
    contentType === "image/png" ||
    contentType === "image/jpeg" ||
    contentType === "image/webp" ||
    contentType === "image/gif"
  );
}

function isSupportedImageAttachment(attachment) {
  if (!attachment) return false;
  if (isSupportedImageContentType(attachment.contentType)) return true;

  const name = attachment.name?.toLowerCase() ?? "";
  return (
    name.endsWith(".png") ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".webp") ||
    name.endsWith(".gif")
  );
}

async function requireGuildTextChannel(interaction, userFacingAction) {
  const channel = interaction.channel;
  if (!channel || channel.type !== ChannelType.GuildText) {
    await respondEphemeral(interaction, `Use ${userFacingAction} in a server text channel.`);
    return null;
  }
  return channel;
}

async function handleTicketClose(interaction) {
  const channel = interaction.channel;
  if (!channel || channel.type !== ChannelType.GuildText) {
    await respondEphemeral(interaction, "This command can only be used in a text channel.");
    return;
  }

  if (!channel.name.startsWith("ticket-")) {
    await respondEphemeral(interaction, "This is not a ticket channel.");
    return;
  }

  const ownerId = getTicketOwnerIdFromTopic(channel.topic);
  if (!ownerId) {
    await respondEphemeral(
      interaction,
      "This ticket is missing owner metadata. Ask an admin to recreate the panel."
    );
    return;
  }

  if (ownerId !== interaction.user.id) {
    await respondEphemeral(interaction, "Only the ticket owner can close this ticket.");
    return;
  }

  const guildResolution = await resolveGuildFromInteraction(interaction);
  if (guildResolution.error) {
    await respondEphemeral(interaction, guildResolution.error);
    return;
  }
  const closedCategory = await resolveConfiguredClosedCategory(guildResolution.guild);

  await interaction.reply({
    content: "Closing this ticket in 3 seconds...",
    flags: MessageFlags.Ephemeral,
  });

  setTimeout(async () => {
    try {
      await ensureTranscriptsDir();
      const transcriptPath = await createTicketTranscriptFile(channel);
      await sendTranscriptToOwner(ownerId, channel.guild.name, transcriptPath);
      await archiveTicketChannel(channel, ownerId, interaction.user.tag, closedCategory);
      await channel.send({
        content: `Transcript saved for <@${ownerId}>`,
        files: [transcriptPath],
      });
    } catch (closeError) {
      console.error("Failed to close ticket cleanly:", closeError);
      await channel.send("Failed to archive ticket transcript. Please contact staff.");
    }
  }, 3000);
}

function createPanelEmbed() {
  const optionLines = Object.values(TICKET_OPTIONS).map(
    (option) => `• ${option.label} - ${option.description}`
  );

  return new EmbedBuilder()
    .setColor(0x57f287)
    .setTitle("Ticket System")
    .setDescription(
      ["Click the dropdown below to create a ticket.", "", "**Options:**", ...optionLines].join(
        "\n"
      )
    )
    .setImage("attachment://panel-banner.png")
    .setFooter({ text: "Support team will respond as soon as possible." });
}

function createPanelMenu() {
  return new StringSelectMenuBuilder()
    .setCustomId(PANEL_SELECT_ID)
    .setPlaceholder("Select a ticket type...")
    .addOptions(
      Object.entries(TICKET_OPTIONS).map(([value, option]) => ({
        label: option.label,
        value,
        description: option.description,
        emoji: option.emoji,
      }))
    );
}

function createCloseButtonRow() {
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(CLOSE_BUTTON_ID)
      .setLabel("Close Ticket")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("🔒")
  );
}

async function sendPanelMessage(channel) {
  const embed = createPanelEmbed();
  const row = new ActionRowBuilder().addComponents(createPanelMenu());
  const hasPanelImage = await fs
    .access(PANEL_IMAGE_PATH)
    .then(() => true)
    .catch(() => false);

  await channel.send({
    embeds: [
      hasPanelImage
        ? embed
        : EmbedBuilder.from(embed).setImage(null),
    ],
    components: [row],
    files: hasPanelImage ? [{ attachment: PANEL_IMAGE_PATH, name: "panel-banner.png" }] : [],
  });
}

async function sendWelcomeForMember(member) {
  const welcomeChannelId = extractSnowflake(CLEAN_WELCOME_CHANNEL_ID);
  if (!welcomeChannelId) {
    throw new Error("WELCOME_CHANNEL_ID is not configured.");
  }
  const channel = await member.guild.channels.fetch(welcomeChannelId);
  if (!channel || channel.type !== ChannelType.GuildText) {
    throw new Error("WELCOME_CHANNEL_ID must point to a text channel.");
  }

  const mentionId = member.user?.id ?? member.id;
  const payload = {
    embeds: [createWelcomeEmbed(member)],
    components: createWelcomeButtons(member.guild.id),
  };
  if (mentionId) {
    payload.content = `<@${mentionId}>`;
  }

  await channel.send(payload);
}

client.once(Events.ClientReady, (readyClient) => {
  console.log(`Logged in as ${readyClient.user.tag}`);
});

client.on(Events.GuildMemberAdd, async (member) => {
  if (!MEMBER_WELCOME_ENABLED) return;
  try {
    await sendWelcomeForMember(member);
  } catch (error) {
    console.error("Welcome message failed:", error);
  }
});

client.on(Events.InteractionCreate, async (interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "testwelcome") {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
          await respondEphemeral(interaction, "You need Manage Server permission to use /testwelcome.");
          return;
        }

        const guild = interaction.guild;
        if (!guild) {
          await respondEphemeral(interaction, "Use /testwelcome inside a server.");
          return;
        }

        const targetUser = interaction.options.getUser("user") ?? interaction.user;
        await sendWelcomeForMember({ user: targetUser, guild });
        await interaction.reply({
          content: `Welcome message sent in configured welcome channel for ${targetUser}.`,
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      if (interaction.commandName === "panel") {
        const guildResolution = await resolveGuildFromInteraction(interaction);
        if (guildResolution.error) {
          await respondEphemeral(interaction, guildResolution.error);
          return;
        }

        if (!interaction.memberPermissions.has(PermissionFlagsBits.ManageChannels)) {
          await respondEphemeral(
            interaction,
            "You need Manage Channels permission to use this command."
          );
          return;
        }

        const embed = createPanelEmbed();
        const row = new ActionRowBuilder().addComponents(createPanelMenu());
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        await sendPanelMessage(interaction.channel);
        await interaction.editReply("Ticket panel sent.");
      }

      if (interaction.commandName === "close") {
        await handleTicketClose(interaction);
      }

      if (interaction.commandName === "purge") {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
          await respondEphemeral(interaction, "You need Manage Messages permission to use /purge.");
          return;
        }

        const channel = interaction.channel;
        if (!channel || channel.type !== ChannelType.GuildText) {
          await respondEphemeral(interaction, "Use /purge in a server text channel.");
          return;
        }

        const amount = interaction.options.getInteger("amount", true);
        const deleted = await channel.bulkDelete(amount, true);
        await interaction.reply({
          embeds: [
            createFancyEmbed({
              color: 0xfee75c,
              title: "Purge Complete",
              description: `Deleted **${deleted.size}** recent message(s).`,
            }),
          ],
          flags: MessageFlags.Ephemeral,
        });
      }

      if (interaction.commandName === "ban") {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
          await respondEphemeral(interaction, "You need Ban Members permission to use /ban.");
          return;
        }

        const targetUser = interaction.options.getUser("user", true);
        const reason = interaction.options.getString("reason") || "No reason provided";
        const guild = interaction.guild;
        if (!guild) {
          await respondEphemeral(interaction, "Use /ban in a server.");
          return;
        }

        const member = await guild.members.fetch(targetUser.id).catch(() => null);
        if (!member) {
          await respondEphemeral(interaction, "That user is not currently in this server.");
          return;
        }

        if (!member.bannable) {
          await respondEphemeral(
            interaction,
            "I cannot ban that user. Check my role position and permissions."
          );
          return;
        }

        await member.ban({ reason: `${reason} | By: ${interaction.user.tag}` });
        await interaction.reply({
          embeds: [
            createFancyEmbed({
              color: 0xed4245,
              title: "Member Banned",
              description: `**${targetUser.tag}** was banned.\n**Reason:** ${reason}`,
            }),
          ],
        });
      }

      if (interaction.commandName === "unban") {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.BanMembers)) {
          await respondEphemeral(interaction, "You need Ban Members permission to use /unban.");
          return;
        }

        const userIdRaw = interaction.options.getString("user_id", true);
        const userId = extractSnowflake(userIdRaw);
        const reason = interaction.options.getString("reason") || "No reason provided";
        const guild = interaction.guild;
        if (!guild) {
          await respondEphemeral(interaction, "Use /unban in a server.");
          return;
        }
        if (!userId) {
          await respondEphemeral(interaction, "Provide a valid user ID.");
          return;
        }

        const bans = await guild.bans.fetch();
        const entry = bans.get(userId);
        if (!entry) {
          await respondEphemeral(interaction, "That user is not currently banned.");
          return;
        }

        await guild.members.unban(userId, `${reason} | By: ${interaction.user.tag}`);
        await interaction.reply({
          embeds: [
            createFancyEmbed({
              color: 0x57f287,
              title: "Member Unbanned",
              description: `**${entry.user.tag}** was unbanned.\n**Reason:** ${reason}`,
            }),
          ],
        });
      }

      if (interaction.commandName === "vouch") {
        const seller = interaction.options.getUser("seller", true);
        const product = interaction.options.getString("product", true);
        const price = interaction.options.getString("price", true);
        const review = interaction.options.getString("review", true);
        const rating = interaction.options.getInteger("rating") ?? 5;
        const proof = interaction.options.getAttachment("proof");

        if (proof && !isSupportedImageAttachment(proof)) {
          await respondEphemeral(
            interaction,
            "Proof must be an image (png, jpg, webp, or gif)."
          );
          return;
        }

        const vouchId = generateVouchId();
        const nowUnix = Math.floor(Date.now() / 1000);

        const vouchEmbed = new EmbedBuilder()
          .setColor(0x57f287)
          .setTitle("💟 • New Vouch Recorded!")
          .addFields(
            {
              name: "🛒 Product",
              value: product,
              inline: true,
            },
            {
              name: "💲 Price",
              value: price,
              inline: true,
            },
            {
              name: "🧷 Seller",
              value: `${seller}`,
              inline: false,
            },
            {
              name: "🧍 Rating",
              value: `${starsFromRating(rating)} (${rating}/5)`,
              inline: false,
            },
            {
              name: "💬 Review",
              value: review,
              inline: false,
            },
            {
              name: "🔍 Vouched By",
              value: `${interaction.user}`,
              inline: true,
            },
            {
              name: "🧷 Vouch ID",
              value: vouchId,
              inline: true,
            },
            {
              name: "🕒 Timestamp",
              value: `<t:${nowUnix}:R>`,
              inline: true,
            }
          )
          .setFooter({ text: `${interaction.guild?.name ?? "Vouch System"} • Vouches` })
          .setTimestamp();
        if (proof) {
          vouchEmbed.setImage("attachment://proof-image.png");
        }

        await interaction.reply({
          embeds: [vouchEmbed],
          files: proof ? [{ attachment: proof.url, name: "proof-image.png" }] : [],
        });
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId === "welcome_group_info") {
        const groupMention = channelMentionFromEnvId(CLEAN_GROUP_CHANNEL_ID, "`#group`");
        await respondEphemeral(interaction, `Join the group here: ${groupMention}`);
        return;
      }
    }

    if (interaction.isButton()) {
      if (interaction.customId !== CLOSE_BUTTON_ID) return;

      const channel = interaction.channel;
      if (!channel || channel.type !== ChannelType.GuildText || !channel.name.startsWith("ticket-")) {
        await respondEphemeral(interaction, "This button can only be used inside a ticket channel.");
        return;
      }

      const ownerId = getTicketOwnerIdFromTopic(channel.topic);
      const isOwner = ownerId === interaction.user.id;
      if (!ownerId) {
        await respondEphemeral(
          interaction,
          "This ticket is missing owner metadata. Ask an admin to recreate the panel."
        );
        return;
      }

      if (!isOwner) {
        await respondEphemeral(interaction, "Only the ticket owner can close this ticket.");
        return;
      }

      await interaction.reply({
        content: "Ticket will be closed in 2 seconds...",
        flags: MessageFlags.Ephemeral,
      });

      const guildResolution = await resolveGuildFromInteraction(interaction);
      if (guildResolution.error) {
        await respondEphemeral(interaction, guildResolution.error);
        return;
      }
      const closedCategory = await resolveConfiguredClosedCategory(guildResolution.guild);

      setTimeout(async () => {
        try {
          await ensureTranscriptsDir();
          const transcriptPath = await createTicketTranscriptFile(channel);
          await sendTranscriptToOwner(ownerId, channel.guild.name, transcriptPath);
          await archiveTicketChannel(channel, ownerId, interaction.user.tag, closedCategory);
          await channel.send({
            content: `Transcript saved for <@${ownerId}>`,
            files: [transcriptPath],
          });
        } catch (closeError) {
          console.error("Failed to close ticket cleanly:", closeError);
          await channel.send("Failed to archive ticket transcript. Please contact staff.");
        }
      }, 2000);
      return;
    }

    if (interaction.isStringSelectMenu()) {
      if (interaction.customId !== PANEL_SELECT_ID) {
        return;
      }

      const selectedType = interaction.values[0];
      const selectedOption = TICKET_OPTIONS[selectedType];
      if (!selectedOption) {
        await respondEphemeral(interaction, "Invalid ticket type selected.");
        return;
      }

      // Acknowledge immediately so Discord does not time out the interaction.
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });

      const guildResolution = await resolveGuildFromInteraction(interaction);
      if (guildResolution.error) {
        await interaction.editReply(guildResolution.error);
        return;
      }
      const guild = guildResolution.guild;
      const category = await resolveConfiguredCategory(guild);
      const staffRole = await resolveConfiguredStaffRole(guild);

      const usernameSafe = normalizeChannelSlug(interaction.user.username).slice(0, 18);
      const channelName = `ticket-${selectedType}-${usernameSafe || "user"}`;

      const existing = guild.channels.cache.find(
        (channel) =>
          channel.type === ChannelType.GuildText &&
          channel.topic?.includes(`ticket-owner:${interaction.user.id}`) &&
          channel.topic?.includes(`ticket-type:${selectedType}`) &&
          getTicketStatusFromTopic(channel.topic) !== "closed" &&
          !channel.name.startsWith("closed-")
      );

      if (existing) {
        await interaction.editReply(`You already have an open ticket: ${existing}`);
        return;
      }

      const botMember = guild.members.me ?? (await guild.members.fetchMe());
      if (!botMember) {
        await interaction.editReply(
          "I could not verify bot permissions. Please try again in a few seconds."
        );
        return;
      }

      const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category?.id ?? undefined,
        topic: buildTicketTopic(interaction.user.id, selectedType),
        permissionOverwrites: [
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel],
          },
          {
            id: interaction.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
            ],
          },
          ...(staffRole
            ? [
                {
                  id: staffRole.id,
                  allow: [
                    PermissionFlagsBits.ViewChannel,
                    PermissionFlagsBits.SendMessages,
                    PermissionFlagsBits.ReadMessageHistory,
                  ],
                },
              ]
            : []),
          {
            id: botMember.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ManageChannels,
            ],
          },
        ],
      });

      const ticketEmbed = new EmbedBuilder()
        .setColor(0x57f287)
        .setTitle(`${selectedOption.label} Ticket`)
        .setDescription(
          `Welcome ${interaction.user}.\nPlease describe your issue and include any useful details.\n\nUse the **Close Ticket** button (or \`/close\`) when this is resolved.`
        )
        .addFields(
          { name: "Type", value: selectedOption.label, inline: true },
          { name: "Owner", value: `${interaction.user}`, inline: true }
        )
        .setTimestamp();

      const staffMention = staffRole ? `<@&${staffRole.id}>` : "Support team";
      await channel.send({
        content: `${interaction.user} ${staffMention}`,
        embeds: [ticketEmbed],
        components: [createCloseButtonRow()],
      });

      await interaction.editReply(
        `Your ${selectedOption.label} ticket has been created: ${channel}`
      );
    }
  } catch (error) {
    if (error?.code === 10062 || error?.code === 40060) {
      console.warn("Ignored stale/acknowledged interaction:", error.code);
      return;
    }
    console.error("Interaction handler error:", error);
    if (!interaction.isRepliable()) return;
    const errorMessage =
      error instanceof Error &&
      (error.message.includes("TICKET_CATEGORY_ID") ||
        error.message.includes("STAFF_ROLE_ID") ||
        error.message.includes("CLOSED_TICKET_CATEGORY_ID"))
        ? error.message
        : "Something went wrong while creating the ticket. Check bot channel permissions and try again.";

    try {
      await respondEphemeral(interaction, errorMessage);
    } catch (replyError) {
      console.error("Failed to send error response:", replyError);
    }
  }
});

client.on(Events.MessageCreate, async (message) => {
  try {
    if (message.author.bot || !message.guild) return;
    const contentLower = message.content.toLowerCase();
    if (!contentLower.startsWith(COMMAND_PREFIX)) return;

    const withoutPrefix = message.content.slice(COMMAND_PREFIX.length).trim();
    if (!withoutPrefix) return;
    const parts = withoutPrefix.split(/\s+/);
    const command = parts.shift()?.toLowerCase();
    const args = parts;

    if (command === "close") {
      if (!message.channel.name?.startsWith("ticket-")) {
        await message.reply("This is not a ticket channel.");
        return;
      }

      const ownerId = getTicketOwnerIdFromTopic(message.channel.topic);
      if (!ownerId || ownerId !== message.author.id) {
        await message.reply("Only the ticket owner can close this ticket.");
        return;
      }

      const closedCategory = await resolveConfiguredClosedCategory(message.guild);
      await message.reply("Closing and archiving this ticket in 3 seconds...");
      setTimeout(async () => {
        try {
          await ensureTranscriptsDir();
          const transcriptPath = await createTicketTranscriptFile(message.channel);
          await sendTranscriptToOwner(ownerId, message.guild.name, transcriptPath);
          await archiveTicketChannel(message.channel, ownerId, message.author.tag, closedCategory);
          await message.channel.send({
            content: `Transcript saved for <@${ownerId}>`,
            files: [transcriptPath],
          });
        } catch (closeError) {
          console.error("Failed to close ticket from prefix command:", closeError);
          await message.channel.send("Failed to archive ticket transcript. Please contact staff.");
        }
      }, 3000);
      return;
    }

    if (command === "panel") {
      if (!message.member.permissions.has(PermissionFlagsBits.ManageChannels)) {
        await message.reply("You need Manage Channels permission.");
        return;
      }
      await sendPanelMessage(message.channel);
      await message.reply("Ticket panel sent.");
      return;
    }

    if (command === "purge") {
      if (!message.member.permissions.has(PermissionFlagsBits.ManageMessages)) {
        await message.reply("You need Manage Messages permission.");
        return;
      }
      const amount = Number.parseInt(args[0] ?? "", 10);
      if (!Number.isInteger(amount) || amount < 1 || amount > 100) {
        await message.reply(`Usage: ${COMMAND_PREFIX}purge <1-100>`);
        return;
      }
      const deleted = await message.channel.bulkDelete(amount, true);
      await message.reply(`Purged ${deleted.size} message(s).`);
      return;
    }

    if (command === "ban") {
      if (!message.member.permissions.has(PermissionFlagsBits.BanMembers)) {
        await message.reply("You need Ban Members permission.");
        return;
      }
      const mention = args[0];
      const userId = extractSnowflake(mention);
      if (!userId) {
        await message.reply(`Usage: ${COMMAND_PREFIX}ban <@user|userId> [reason]`);
        return;
      }
      const reason = args.slice(1).join(" ").trim() || "No reason provided";
      const member = await message.guild.members.fetch(userId).catch(() => null);
      if (!member) {
        await message.reply("User is not in this server.");
        return;
      }
      if (!member.bannable) {
        await message.reply("I cannot ban that user. Check role position/permissions.");
        return;
      }
      await member.ban({ reason: `${reason} | By: ${message.author.tag}` });
      await message.reply(`Banned ${member.user.tag}. Reason: ${reason}`);
      return;
    }

    if (command === "unban") {
      if (!message.member.permissions.has(PermissionFlagsBits.BanMembers)) {
        await message.reply("You need Ban Members permission.");
        return;
      }
      const userId = extractSnowflake(args[0]);
      if (!userId) {
        await message.reply(`Usage: ${COMMAND_PREFIX}unban <userId> [reason]`);
        return;
      }
      const reason = args.slice(1).join(" ").trim() || "No reason provided";
      await message.guild.members.unban(userId, `${reason} | By: ${message.author.tag}`);
      await message.reply(`Unbanned user ID ${userId}. Reason: ${reason}`);
      return;
    }
  } catch (error) {
    console.error("Prefix command error:", error);
  }
});

process.on("SIGINT", async () => {
  await releaseBotLock();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await releaseBotLock();
  process.exit(0);
});

process.on("exit", () => {
  releaseBotLock();
});

async function startBot() {
  await acquireBotLock();
  await client.login(DISCORD_TOKEN);
}

startBot().catch(async (error) => {
  console.error("Bot startup failed:", error);
  await releaseBotLock();
  process.exit(1);
});

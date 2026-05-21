require("dotenv").config();
const { REST, Routes, SlashCommandBuilder } = require("discord.js");

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !CLIENT_ID || !GUILD_ID) {
  console.error("Missing DISCORD_TOKEN, CLIENT_ID, or GUILD_ID in .env");
  process.exit(1);
}

const commands = [
  new SlashCommandBuilder()
    .setName("panel")
    .setDescription("Send the ticket system panel"),
  new SlashCommandBuilder()
    .setName("testwelcome")
    .setDescription("Send the welcome message in the configured welcome channel")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("User to preview welcome message for")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("close")
    .setDescription("Close and archive the current ticket channel"),
  new SlashCommandBuilder()
    .setName("reopen")
    .setDescription("Reopen an archived ticket channel"),
  new SlashCommandBuilder()
    .setName("claim")
    .setDescription("Claim the current ticket as staff"),
  new SlashCommandBuilder()
    .setName("purge")
    .setDescription("Delete a number of recent messages")
    .addIntegerOption((option) =>
      option
        .setName("amount")
        .setDescription("How many recent messages to delete (1-100)")
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)
    ),
  new SlashCommandBuilder()
    .setName("ban")
    .setDescription("Ban a member from the server")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Member to ban")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Reason for the ban")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("unban")
    .setDescription("Unban a user by their ID")
    .addStringOption((option) =>
      option
        .setName("user_id")
        .setDescription("User ID to unban")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Reason for unban")
        .setRequired(false)
    ),
  new SlashCommandBuilder()
    .setName("warn")
    .setDescription("Warn a member")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Member to warn")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("reason")
        .setDescription("Reason for warning")
        .setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("warnings")
    .setDescription("View warnings for a member")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Member to check")
        .setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("clearwarnings")
    .setDescription("Clear all warnings for a member")
    .addUserOption((option) =>
      option
        .setName("user")
        .setDescription("Member to clear warnings for")
        .setRequired(true)
    ),
  new SlashCommandBuilder()
    .setName("vouch")
    .setDescription("Create a detailed vouch card")
    .addUserOption((option) =>
      option
        .setName("seller")
        .setDescription("Seller or provider")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("product")
        .setDescription("Product or service name")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("price")
        .setDescription("Price (example: 15, $20, 100 robux)")
        .setRequired(true)
    )
    .addStringOption((option) =>
      option
        .setName("review")
        .setDescription("Short review/comment about the deal")
        .setRequired(true)
    )
    .addIntegerOption((option) =>
      option
        .setName("rating")
        .setDescription("Rating from 1 to 5 stars")
        .setRequired(false)
        .setMinValue(1)
        .setMaxValue(5)
    )
    .addAttachmentOption((option) =>
      option
        .setName("proof")
        .setDescription("Proof image/screenshot")
        .setRequired(false)
    ),
].map((command) => command.toJSON());

const rest = new REST({ version: "10" }).setToken(DISCORD_TOKEN);

async function deployCommands() {
  try {
    console.log("Deploying slash commands...");
    await rest.put(
      Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID),
      { body: commands }
    );
    console.log("Slash commands deployed successfully.");
  } catch (error) {
    console.error("Failed to deploy commands:", error);
    process.exit(1);
  }
}

deployCommands();

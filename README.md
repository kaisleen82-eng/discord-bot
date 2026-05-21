# Discord Ticket Bot (JavaScript)

A polished Discord ticket bot using `discord.js` with a professional ticket panel flow.

## Features

- `/panel` command sends a clean ticket embed + dropdown
- Ticket types: Purchase, Support, Information
- Creates private ticket channels with owner/type metadata
- Close tickets with `/close` or **Close Ticket** button
- Optional staff role ping and ticket category routing

## 1) Create your Discord bot

1. Open [Discord Developer Portal](https://discord.com/developers/applications)
2. Create a **New Application**
3. Go to **Bot** tab and create/add a bot
4. Copy the bot token
5. In **OAuth2 -> URL Generator**:
   - Scopes: `bot`, `applications.commands`
   - Bot permissions: `Manage Channels`, `View Channels`, `Send Messages`, `Read Message History`
6. Open generated URL and invite bot to your server

## 2) Environment setup

1. Copy `.env.example` to `.env`
2. Fill values:
   - `DISCORD_TOKEN`: bot token
   - `CLIENT_ID`: Application ID (General Information page)
   - `GUILD_ID`: Your Discord server ID
   - `TICKET_CATEGORY_ID` (optional): category where ticket channels should be created
   - `STAFF_ROLE_ID` (optional): role ID to grant access + ping on ticket creation
   - `WELCOME_CHANNEL_ID` (optional): channel for join welcome message
   - `RULES_CHANNEL_ID` (optional): used in welcome embed step 1
   - `PINGS_CHANNEL_ID` (optional): used in welcome embed step 2
   - `GROUP_CHANNEL_ID` (optional): used in welcome embed step 3
   - `START_CHATTING_URL` (optional): URL button in welcome embed

To get `GUILD_ID`, enable Developer Mode in Discord, right-click server, then **Copy Server ID**.

## 3) Install and run

```bash
npm install
npm run deploy:commands
npm start
```

When started, use `/panel` in your server.

## Notes

- Commands are deployed to one guild for fast testing.
- If you rename commands later, rerun `npm run deploy:commands`.
- If `TICKET_CATEGORY_ID` is empty, tickets are created in the server root channel list.
- If `STAFF_ROLE_ID` is empty, no staff role mention is sent.

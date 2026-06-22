// Disable strict SSL — required on networks with certificate inspection (VPN/corporate proxy)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const qrcode = require('qrcode-terminal');
const { handleCommand } = require('./commands');
const { startScheduler } = require('./scheduler');
const config = require('./config');

const logger = {
  level: 'silent',
  trace: () => {}, debug: () => {}, info: () => {}, warn: () => {}, error: () => {}, fatal: () => {},
  child() { return this; },
};

let sock = null;
let groupJid = null;
let reconnectTimer = null;

async function findGroupJid() {
  if (groupJid) return groupJid;
  if (!config.groupName || !sock) return null;
  try {
    const groups = await sock.groupFetchAllParticipating();
    const entry = Object.entries(groups).find(([, meta]) => meta.subject === config.groupName);
    if (entry) {
      groupJid = entry[0];
      console.log(`✅ Found group: "${config.groupName}"`);
    } else {
      console.warn(`⚠️  Group "${config.groupName}" not found — check GROUP_NAME in .env`);
    }
    return groupJid;
  } catch (err) {
    console.error('findGroupJid error:', err.message);
    return null;
  }
}

function scheduleReconnect(connectFn, delayMs = 5000) {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  console.log(`🔄 Reconnecting in ${delayMs / 1000}s…`);
  reconnectTimer = setTimeout(connectFn, delayMs);
}

async function connect() {
  const {
    default: makeWASocket,
    useMultiFileAuthState,
    DisconnectReason,
    isJidGroup,
    fetchLatestBaileysVersion,
  } = await import('@whiskeysockets/baileys');

  let version;
  try {
    ({ version } = await fetchLatestBaileysVersion());
    console.log(`📡 WhatsApp Web v${version.join('.')}`);
  } catch {
    version = [2, 3000, 1015901307];
    console.log('📡 Using fallback WA version');
  }

  const { state, saveCreds } = await useMultiFileAuthState('.wwebjs_auth');

  sock = makeWASocket({
    version,
    auth: state,
    logger,
    browser: ['Personal Tracker', 'Chrome', '1.0.0'],
    connectTimeoutMs: 30000,
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (qr) {
      console.log('\n📱 Scan with WhatsApp → Settings → Linked Devices → Link a Device:\n');
      qrcode.generate(qr, { small: true });
    }

    if (connection === 'close') {
      const code = lastDisconnect?.error?.output?.statusCode;
      const reason = lastDisconnect?.error?.message || 'unknown';
      console.log(`⚠️  Connection closed — code: ${code}, reason: ${reason}`);

      if (code === DisconnectReason.loggedOut) {
        console.log('❌ Logged out. Delete .wwebjs_auth and restart.');
        process.exit(1);
      }
      scheduleReconnect(connect);
    }

    if (connection === 'open') {
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
      console.log('🤖 Bot is connected!');
      console.log(`💍 Wedding date: ${config.weddingDate}`);
      console.log(`👥 Group: ${config.groupName || '(all chats)'}`);
      groupJid = null;
      await findGroupJid();
      startScheduler(findGroupJid, () => sock);
    }
  });

  sock.ev.on('messages.upsert', async ({ messages, type }) => {
    console.log(`📨 messages.upsert — type: ${type}, count: ${messages.length}`);
    if (type !== 'notify') return;
    for (const msg of messages) {
      const body = msg.message?.conversation
        || msg.message?.extendedTextMessage?.text
        || '';
      console.log(`💬 from: ${msg.key.remoteJid}, body: "${body}"`);
      if (!body.trim().toLowerCase().startsWith('steve')) continue;
      // require "steve" to be a full word (not "steven", "stevedore", etc.)
      const afterSteve = body.trim().slice(5);
      if (afterSteve.length > 0 && !/^[\s,!?]/.test(afterSteve)) continue;

      const jid = msg.key.remoteJid;
      if (config.groupName) {
        const target = await findGroupJid();
        if (jid !== target) continue; // only respond in the configured group, nothing else
      }

      const userId = msg.key.participant || jid;
      const userName = msg.pushName || 'Someone';

      try {
        const reply = await handleCommand(body, userId, userName);
        if (reply) await sock.sendMessage(jid, { text: reply }, { quoted: msg });
      } catch (err) {
        console.error('Command error:', err.message);
      }
    }
  });
}

process.on('unhandledRejection', err => console.error('❌', err.message));

console.log('🚀 Starting personal tracker bot…');
connect().catch(err => {
  console.error('❌ Fatal:', err.message);
  process.exit(1);
});

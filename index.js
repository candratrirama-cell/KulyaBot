const { 
    default: makeWASocket, 
    useMultiFileAuthState, 
    DisconnectReason,
    fetchLatestBaileysVersion
} = require('@whiskeysockets/baileys');
const { Sticker, StickerTypes } = require('wa-sticker-formatter');
const { Boom } = require('@hapi/boom');
const qrcode = require('qrcode-terminal');
const axios = require('axios');

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session_wa');
    const { version } = await fetchLatestBaileysVersion();

    const sock = makeWASocket({
        version,
        printQRInTerminal: true,
        auth: state,
        browser: ['Brat Bot', 'Safari', '3.0']
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect.error instanceof Boom)?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) startBot();
        } else if (connection === 'open') {
            console.log('✅ Bot Terhubung! Silakan scan jika belum.');
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const m = messages[0];
        if (!m.message || m.key.fromMe) return;

        const remoteJid = m.key.remoteJid;
        const messageText = m.message.conversation || 
                            m.message.extendedTextMessage?.text || 
                            '';

        if (messageText.startsWith('.brat')) {
            const textToProcess = messageText.replace('.brat', '').trim();

            if (!textToProcess) {
                return await sock.sendMessage(remoteJid, { text: 'Format salah! Contoh: .brat teks lu' });
            }

            try {
                // Efek mengetik agar bot terlihat aktif
                await sock.sendPresenceUpdate('composing', remoteJid);
                
                const apiUrl = `https://api.danzy.web.id/api/maker/brat?text=${encodeURIComponent(textToProcess)}`;
                const response = await axios.get(apiUrl, { responseType: 'arraybuffer' });

                const sticker = new Sticker(response.data, {
                    pack: 'Brat Stiker',
                    author: '@maramadhona',
                    type: StickerTypes.FULL,
                    quality: 100
                });

                const buffer = await sticker.toBuffer();
                await sock.sendMessage(remoteJid, { sticker: buffer });
                
                await sock.sendPresenceUpdate('paused', remoteJid);

            } catch (err) {
                console.error(err);
                await sock.sendMessage(remoteJid, { text: 'Waduh, API-nya lagi error nih.' });
            }
        }
    });
}

startBot();

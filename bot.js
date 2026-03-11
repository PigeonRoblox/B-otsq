const { Client, GatewayIntentBits, REST, Routes, SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { initializeApp } = require('firebase/app');
const { getFirestore, doc, getDoc } = require('firebase/firestore');
const http = require('http');

// Serveur HTTP pour garder Replit éveillé
http.createServer((req, res) => {
  res.writeHead(200);
  res.end('Bot is alive!');
}).listen(3000, () => console.log('✅ Keep-alive server on port 3000'));

// ══════════════════════════════════
// CONFIG — variables d'environnement Railway
// ══════════════════════════════════
const DISCORD_TOKEN = process.env.DISCORD_TOKEN;
const CLIENT_ID     = process.env.CLIENT_ID;

const firebaseConfig = {
  apiKey:            "AIzaSyAIJO9lD7lL-tgFgO3bxnz0guoREVa1lQg",
  authDomain:        "db-d5a6b.firebaseapp.com",
  projectId:         "db-d5a6b",
  storageBucket:     "db-d5a6b.firebasestorage.app",
  messagingSenderId: "848019546663",
  appId:             "1:848019546663:web:a69fe9bd1ce9731a962402"
};
// ══════════════════════════════════

const firebaseApp = initializeApp(firebaseConfig);
const db = getFirestore(firebaseApp);

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

async function registerCommands() {
  const commands = [
    new SlashCommandBuilder()
      .setName('lookup')
      .setDescription('Recherche un profil dans la base de données')
      .addStringOption(opt =>
        opt.setName('nom')
          .setDescription('Nom, pseudo ou mot-clé à rechercher')
          .setRequired(true)
      )
  ].map(cmd => cmd.toJSON());

  const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);
  await rest.put(Routes.applicationCommands(CLIENT_ID), { body: commands });
  console.log('✅ Commande /lookup enregistrée');
}

async function fetchProfiles() {
  const snap = await getDoc(doc(db, 'securedb', 'profiles'));
  return snap.exists() ? snap.data().list : [];
}

function searchInProfile(profile, query) {
  const q = query.toLowerCase().trim();
  const fields = [
    profile.name      || '',
    profile.title     || '',
    profile.bio       || '',
    profile.city      || '',
    profile.country   || '',
    profile.game      || '',
    profile.music     || '',
    profile.languages || '',
    profile.gender    || '',
    profile.fileName  || '',
    (profile.fileContent || '').slice(0, 2000),
    ...(profile.hobbies || [])
  ];
  return fields.join(' ').toLowerCase().includes(q);
}

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== 'lookup') return;

  const query = interaction.options.getString('nom');
  await interaction.deferReply();

  try {
    const profiles = await fetchProfiles();
    const found = profiles.filter(p => searchInProfile(p, query));

    if (!found.length) {
      return interaction.editReply({
        embeds: [
          new EmbedBuilder()
            .setColor(0x2b2b2b)
            .setTitle('❌ Not Found')
            .setDescription(`We didn't find you searching for **${query}**.\n\nIf you think you should be listed, post your profile on the website.`)
            .setFooter({ text: 'SecureDB' })
        ]
      });
    }

    const postList = found.slice(0, 10).map(p => {
      const postName = p.name || p.title || 'Untitled';
      const date = new Date(p.createdAt).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
      const type = p.type === 'file' ? '📄' : '👤';
      return `${type} **${postName}** — *${date}*`;
    }).join('\n');

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('✅ We found you!')
      .setDescription(`Found **${found.length}** result(s) for **${query}** :\n\n${postList}`)
      .setFooter({ text: `SecureDB — ${profiles.length} total posts` })
      .setTimestamp();

    if (found.length > 10) {
      embed.addFields({ name: '…', value: `And ${found.length - 10} more result(s).` });
    }

    await interaction.editReply({ embeds: [embed] });

  } catch (err) {
    console.error('Erreur lookup:', err);
    await interaction.editReply('❌ Erreur lors de la recherche. Réessaie dans un moment.');
  }
});

client.once('ready', async () => {
  console.log(`🤖 Bot connecté : ${client.user.tag}`);
  await registerCommands();
});

client.login(DISCORD_TOKEN);

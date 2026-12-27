const {
  Client,
  GatewayIntentBits,
  ActivityType,
  ChannelType,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder
} = require('discord.js');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

const MAIN_GUILD_ID = process.env.MAIN_GUILD_ID || '1556031497495122050';
const STAFF_ALERT_USER_ID = process.env.STAFF_ALERT_USER_ID || '1326657614464946280';

const requiredEnv = ['TOKEN', 'GUILD_ID', 'OWNER_ID'];
const missingEnv = requiredEnv.filter(name => !process.env[name]?.trim());
if (missingEnv.length) {
  console.error(`❌ Faltan variables requeridas en el entorno: ${missingEnv.join(', ')}`);
  process.exit(1);
}

const snowflakeEnv = ['GUILD_ID', 'OWNER_ID', 'MAIN_GUILD_ID', 'STAFF_ALERT_USER_ID'];
const invalidSnowflakes = snowflakeEnv.filter(name => !/^\d{17,20}$/.test(String(process.env[name] || (name === 'MAIN_GUILD_ID' ? MAIN_GUILD_ID : name === 'STAFF_ALERT_USER_ID' ? STAFF_ALERT_USER_ID : ''))));
if (invalidSnowflakes.length) {
  console.error(`❌ IDs de Discord no válidos: ${invalidSnowflakes.join(', ')}`);
  process.exit(1);
}

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMembers]
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function esOwnerAutorizado(userId) {
  return Boolean(process.env.OWNER_ID && userId === process.env.OWNER_ID.trim());
}

const DATA_FILE = path.join(__dirname, 'data.json');
const TEMP_FILE = path.join(__dirname, 'data.tmp.json');
const DEFAULT_DATA = { turnosActivos: {}, minutosTotales: {}, strikes: {}, advertencias: {}, ausenciasStaff: {}, canalesLogStaff: {}, entradasTotales: 0, salidasTotales: 0 };

function cargarDatos() {
  if (!fs.existsSync(DATA_FILE)) {
    guardarDatos(DEFAULT_DATA);
    return structuredClone(DEFAULT_DATA);
  }
  try {
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    return {
      turnosActivos: raw.turnosActivos || {},
      minutosTotales: raw.minutosTotales || {},
      strikes: raw.strikes || {},
      advertencias: raw.advertencias || {},
      ausenciasStaff: raw.ausenciasStaff || {},
      canalesLogStaff: raw.canalesLogStaff || {},
      entradasTotales: Number(raw.entradasTotales) || 0,
      salidasTotales: Number(raw.salidasTotales) || 0
    };
  } catch {
    guardarDatos(DEFAULT_DATA);
    return structuredClone(DEFAULT_DATA);
  }
}

function guardarDatos(data) {
  try {
    fs.writeFileSync(TEMP_FILE, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(TEMP_FILE, DATA_FILE);
  } catch (err) {
    console.error('❌ Error guardando data.json:', err);
  }
}

function formatearMinutos(totalMins) {
  const mins = Math.max(0, Math.floor(Number(totalMins) || 0));
  const horas = Math.floor(mins / 60);
  const resto = mins % 60;
  return horas > 0 ? `${horas}h ${resto}m` : `${resto}m`;
}

const db = cargarDatos();

function actualizarPresenciaTurno() {
  if (!client.user) return;

  const cantidadActivos = Object.keys(db.turnosActivos).length;
  const texto = cantidadActivos > 0 ? `Activos: ${cantidadActivos} staffs` : 'Fuera de turno';

  client.user.setPresence({
    status: 'dnd',
    activities: [{ name: texto, type: ActivityType.Watching }]
  });
}

const ROLES_PLANTILLA = [
  { name: '🎓👑 | Founder', color: '#2ECC71', hoist: true },
  { name: '👑 | Owner', color: '#E74C3C', hoist: true },
  { name: '🎟️ | All Perms', color: '#992D22', hoist: true },
  { name: '💂‍♂️ | Maxima Seguridad', color: '#1F8B4C', hoist: true },
  { name: '👾 | Bot Oficial', color: '#9B59B6', hoist: true },
  { name: '🤖 | Bot', color: '#2C2F33', hoist: false },
  { name: '🌌 | Head Manager', color: '#1ABC9C', hoist: true },
  { name: '👣 | Manager', color: '#A84300', hoist: true },
  { name: '🧑‍💻 | Developer', color: '#3498DB', hoist: true },
  { name: '| Dev Perms', color: '#95A5A6', hoist: false },
  { name: '👷‍♂️ | Sr Admin', color: '#E91E63', hoist: true },
  { name: '👨‍🏫 | Admin', color: '#E67E22', hoist: true },
  { name: '🕵️‍♂️ | Sr. Mod', color: '#71368A', hoist: true },
  { name: '🙄 | High Staff', color: '#7F8C8D', hoist: true },
  { name: '⭐ | Staff de la semana', color: '#F1C40F', hoist: true },
  { name: '✨ | Soporte de la semana', color: '#2ECC71', hoist: true },
  { name: '👮‍♂️ | Moderador', color: '#2980B9', hoist: true },
  { name: '💂 | Trial Mod', color: '#F39C12', hoist: true },
  { name: '🥷 | Helper', color: '#D35400', hoist: true },
  { name: '⚒️ | Soporte', color: '#27AE60', hoist: true },
  { name: 'Entrevistador', color: '#ECF0F1', hoist: true },
  { name: 'Equipo de Tickets', color: '#BDC3C7', hoist: false },
  { name: 'Equipo de Staff', color: '#95A5A6', hoist: false }
];

const TODOS_LOS_ROLES_STAFF = ROLES_PLANTILLA.map(r => r.name);
const ROLES_QUE_CUENTAN_COMO_STAFF = new Set([
  '🎓👑 | Founder', '👑 | Owner', '🎟️ | All Perms', '💂‍♂️ | Maxima Seguridad',
  '🌌 | Head Manager', '👣 | Manager', '🧑‍💻 | Developer', '| Dev Perms',
  '👷‍♂️ | Sr Admin', '👨‍🏫 | Admin', '🕵️‍♂️ | Sr. Mod', '🙄 | High Staff',
  '⭐ | Staff de la semana', '✨ | Soporte de la semana', '👮‍♂️ | Moderador',
  '💂 | Trial Mod', '🥷 | Helper', '⚒️ | Soporte'
]);


const ROLES_EQUIPO_INTERNO = new Set([...ROLES_QUE_CUENTAN_COMO_STAFF, 'Equipo de Staff', 'Equipo de Tickets', 'Entrevistador']);
async function esStaffDeServidor(guild, userId) {
  if (!guild || !userId) return false;
  if (userId === process.env.OWNER_ID) return true;
  const member = await guild.members.fetch(userId).catch(() => null);
  if (!member) return false;
  return member.permissions.has(PermissionFlagsBits.Administrator) || member.roles.cache.some(role => ROLES_EQUIPO_INTERNO.has(role.name));
}
async function registrarLogStaff(guild, title, description, color = '#30265A') {
  const channelId = db.canalesLogStaff?.[guild.id];
  if (!channelId) return;
  const channel = guild.channels.cache.get(channelId) || await guild.channels.fetch(channelId).catch(() => null);
  if (!channel?.isTextBased() || !channel.send) return;
  await channel.send({ embeds: [new EmbedBuilder().setTitle(title).setDescription(description.slice(0, 3500)).setColor(color).setTimestamp()], allowedMentions: { parse: [] } }).catch(err => console.error('❌ No se pudo escribir en el canal de logs:', err));
}

const ESTRUCTURA_CANALES = [
  {
    categoria: '🛡️ LATAM NET | STAFFS',
    canales: [
      { nombre: 'anuncios-staff', tipo: ChannelType.GuildText },
      { nombre: 'chat-staff', tipo: ChannelType.GuildText },
      { nombre: 'turnos-y-strikes', tipo: ChannelType.GuildText },
      { nombre: 'ausencias', tipo: ChannelType.GuildText },
      { nombre: 'Voz Staff 1', tipo: ChannelType.GuildVoice },
      { nombre: 'Voz Staff 2', tipo: ChannelType.GuildVoice },
      { nombre: 'Escenario Staff', tipo: ChannelType.GuildStageVoice }
    ]
  },
  {
    categoria: '🎫 TICKETS Y ENTREVISTAS',
    canales: [
      { nombre: 'tickets-staff', tipo: ChannelType.GuildText },
      { nombre: 'entrevistas-chat', tipo: ChannelType.GuildText },
      { nombre: 'Sala de Entrevistas', tipo: ChannelType.GuildVoice },
      { nombre: 'Escenario Reuniones', tipo: ChannelType.GuildStageVoice }
    ]
  }
];

function construirPermisosPrivados(guild) {
  const overwrites = [
    {
      id: guild.roles.everyone.id,
      deny: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.Connect
      ]
    }
  ];

  for (const nombreRol of TODOS_LOS_ROLES_STAFF) {
    const rol = guild.roles.cache.find(r => r.name === nombreRol);
    if (!rol) continue;

    overwrites.push({
      id: rol.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak
      ]
    });
  }

  if (guild.members.me) {
    overwrites.push({
      id: guild.members.me.id,
      allow: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.Connect,
        PermissionFlagsBits.Speak
      ]
    });
  }

  return overwrites;
}

const commands = [
  new SlashCommandBuilder().setName('crear-plantilla').setDescription('Crea roles y canales privados de Latam Net | Staffs').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('turno').setDescription('Abre el panel de control de turnos para el Staff de Latam Net'),
  new SlashCommandBuilder().setName('stats-staff').setDescription('Consulta tiempo acumulado y strikes de un staff').addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(false)),
  new SlashCommandBuilder().setName('top-staff').setDescription('Muestra el ranking de tiempo acumulado del equipo'),
  new SlashCommandBuilder().setName('ausencias-staff').setDescription('Consulta ausencias registradas del equipo'),
  new SlashCommandBuilder().setName('terminar-ausencia').setDescription('Marca como terminada tu ausencia activa'),
  new SlashCommandBuilder().setName('strike').setDescription('Registra un strike interno').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('quitar-strike').setDescription('Elimina strikes de un staff').setDefaultMemberPermissions(PermissionFlagsBits.Administrator).addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)).addBooleanOption(o => o.setName('todos').setDescription('Borrar todos').setRequired(false)),
  new SlashCommandBuilder().setName('ausencia').setDescription('Registra una ausencia temporal del staff'),
  new SlashCommandBuilder().setName('reunion').setDescription('Convoca a reunión de Staff').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(o => o.setName('tema').setDescription('Tema').setRequired(true)).addStringOption(o => o.setName('horario').setDescription('Horario').setRequired(true)),
  new SlashCommandBuilder().setName('dar-rol').setDescription('Asigna un rol de la plantilla').setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles).addUserOption(o => o.setName('usuario').setDescription('Usuario').setRequired(true)).addRoleOption(o => o.setName('rol').setDescription('Rol').setRequired(true)),
  new SlashCommandBuilder().setName('borrar-todo').setDescription('⚠️ Borra canales y roles editables (solo OWNER_ID)').setDefaultMemberPermissions(PermissionFlagsBits.Administrator),
  new SlashCommandBuilder().setName('ayuda-staff').setDescription('Muestra los comandos y herramientas del bot de staff'),
  new SlashCommandBuilder().setName('warn').setDescription('Registra una advertencia para un miembro').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro a advertir').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Motivo de la advertencia').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('advertencias').setDescription('Consulta las advertencias registradas de un miembro').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)),
  new SlashCommandBuilder().setName('quitar-advertencia').setDescription('Quita la advertencia más reciente de un miembro').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)),
  new SlashCommandBuilder().setName('timeout').setDescription('Aplica un timeout a un miembro').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)).addIntegerOption(o => o.setName('minutos').setDescription('Duración de 1 a 40320 minutos').setRequired(true).setMinValue(1).setMaxValue(40320)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('quitar-timeout').setDescription('Quita el timeout de un miembro').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(false).setMaxLength(500)),
  new SlashCommandBuilder().setName('expulsar').setDescription('Expulsa a un miembro del servidor staff').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(true).setMaxLength(500)),
  new SlashCommandBuilder().setName('banear').setDescription('Banea a un miembro del servidor staff').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(o => o.setName('usuario').setDescription('Miembro').setRequired(true)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(true).setMaxLength(500)).addIntegerOption(o => o.setName('borrar_horas').setDescription('Borrar mensajes de las últimas 0 a 168 horas').setRequired(false).setMinValue(0).setMaxValue(168)),
  new SlashCommandBuilder().setName('limpiar').setDescription('Elimina entre 1 y 100 mensajes recientes del canal').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(o => o.setName('cantidad').setDescription('Cantidad de mensajes').setRequired(true).setMinValue(1).setMaxValue(100)),
  new SlashCommandBuilder().setName('bloquear-canal').setDescription('Impide que @everyone escriba en un canal').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addChannelOption(o => o.setName('canal').setDescription('Canal; por defecto este canal').setRequired(false)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(false).setMaxLength(300)),
  new SlashCommandBuilder().setName('desbloquear-canal').setDescription('Permite que @everyone vuelva a escribir en un canal').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addChannelOption(o => o.setName('canal').setDescription('Canal; por defecto este canal').setRequired(false)),
  new SlashCommandBuilder().setName('slowmode').setDescription('Configura el modo lento de un canal').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addIntegerOption(o => o.setName('segundos').setDescription('0 para quitarlo; máximo 21600').setRequired(true).setMinValue(0).setMaxValue(21600)).addChannelOption(o => o.setName('canal').setDescription('Canal; por defecto este canal').setRequired(false)),
  new SlashCommandBuilder().setName('userinfo').setDescription('Consulta información básica de un miembro').addUserOption(o => o.setName('usuario').setDescription('Miembro; por defecto tú').setRequired(false)),
  new SlashCommandBuilder().setName('anuncio-staff').setDescription('Publica un aviso en un canal seleccionado').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addChannelOption(o => o.setName('canal').setDescription('Canal de destino').setRequired(true)).addStringOption(o => o.setName('texto').setDescription('Texto del aviso').setRequired(true).setMaxLength(1800)),
  new SlashCommandBuilder().setName('configurar-logs-staff').setDescription('Configura el canal para el registro de acciones').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o => o.setName('canal').setDescription('Canal; omítelo para desactivar').setRequired(false)),
  new SlashCommandBuilder().setName('desbanear').setDescription('Desbanea una cuenta por su ID').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addStringOption(o => o.setName('id').setDescription('ID de Discord').setRequired(true).setMinLength(17).setMaxLength(20)).addStringOption(o => o.setName('motivo').setDescription('Motivo').setRequired(false).setMaxLength(500))
].map(c => c.toJSON());
client.once('ready', async () => {
  console.log(`✅ Bot conectado como ${client.user.tag}`);
  actualizarPresenciaTurno();

  const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
  try {
    // Mantiene una sola definición por nombre y elimina duplicados globales antiguos.
    const comandosUnicos = [...new Map(commands.map(command => [command.name, command])).values()];
    await rest.put(Routes.applicationCommands(client.user.id), { body: [] });
    await rest.put(Routes.applicationGuildCommands(client.user.id, process.env.GUILD_ID), { body: comandosUnicos });
    console.log(`✅ ${comandosUnicos.length} comandos únicos registrados en el servidor; comandos globales antiguos eliminados.`);
  } catch (err) {
    console.error('❌ Error registrando comandos:', err);
  }
});

client.on('interactionCreate', async interaction => {
  try {
    if (!interaction.guild) return;

    if (interaction.isChatInputCommand()) {
      const { commandName } = interaction;
      const internalCommands = new Set(['turno', 'stats-staff', 'top-staff', 'ausencias-staff', 'ausencia', 'terminar-ausencia', 'reunion', 'dar-rol']);
      if (internalCommands.has(commandName) && !(await esStaffDeServidor(interaction.guild, interaction.user.id))) return interaction.reply({ content: '❌ Este comando es solo para el equipo de staff.', ephemeral: true });

      if (commandName === 'configurar-logs-staff') {
        const channel = interaction.options.getChannel('canal');
        if (channel && (!channel.isTextBased() || !channel.send)) return interaction.reply({ content: '❌ Elige un canal de texto válido.', ephemeral: true });
        if (channel) db.canalesLogStaff[interaction.guild.id] = channel.id;
        else delete db.canalesLogStaff[interaction.guild.id];
        guardarDatos(db);
        return interaction.reply({ content: channel ? `✅ Logs configurados en ${channel}.` : '✅ Logs desactivados.', ephemeral: true });
      }

      if (commandName === 'desbanear') {
        const id = interaction.options.getString('id', true).trim();
        if (!/^\d{17,20}$/.test(id)) return interaction.reply({ content: '❌ ID no válido.', ephemeral: true });
        const banned = await interaction.guild.bans.fetch(id).catch(() => null);
        if (!banned) return interaction.reply({ content: 'ℹ️ No hay un baneo activo para ese ID.', ephemeral: true });
        const reason = interaction.options.getString('motivo') || `Desbaneo por ${interaction.user.tag}`;
        await interaction.guild.members.unban(id, reason);
        await registrarLogStaff(interaction.guild, '♻️ Desbaneo', `ID: ${id}\nStaff: ${interaction.user.tag}\nMotivo: ${reason}`, '#57F287');
        return interaction.reply({ content: `✅ Se desbaneó a <@${id}>.` });
      }

      if (commandName === 'ayuda-staff') {
        const help = new EmbedBuilder()
          .setTitle('🛡️ Herramientas de Latam Net Staff')
          .setColor('#30265A')
          .setDescription('**Equipo:** `/turno`, `/stats-staff`, `/top-staff`, `/strike`, `/quitar-strike`, `/ausencia`, `/ausencias-staff`, `/terminar-ausencia`, `/reunion`, `/dar-rol`.\n**Moderación:** `/warn`, `/advertencias`, `/quitar-advertencia`, `/timeout`, `/quitar-timeout`, `/expulsar`, `/banear`, `/desbanear`, `/limpiar`.\n**Canales:** `/bloquear-canal`, `/desbloquear-canal`, `/slowmode`, `/anuncio-staff`, `/configurar-logs-staff`.\n**Info/estructura:** `/userinfo`, `/crear-plantilla`. `/borrar-todo` es destructivo y queda reservado al propietario.');
        return interaction.reply({ embeds: [help], ephemeral: true });
      }

      if (commandName === 'top-staff') {
        const ranking = Object.entries(db.minutosTotales).sort((a,b) => b[1] - a[1]).slice(0, 10);
        if (!ranking.length) return interaction.reply({ content: 'Todavía no hay tiempo de turnos acumulado.', ephemeral: true });
        const lines = ranking.map(([id, mins], i) => `**${i + 1}.** <@${id}> — ${formatearMinutos(mins)}${db.turnosActivos[id] ? ' · 🟢 en turno' : ''}`);
        return interaction.reply({ embeds: [new EmbedBuilder().setTitle('🏆 Actividad del equipo').setDescription(lines.join('\n')).setColor('#F1C40F')], ephemeral: true });
      }

      if (commandName === 'ausencias-staff') {
        const entries = Object.entries(db.ausenciasStaff || {}).filter(([, absence]) => absence.active).sort((a,b) => a[1].createdAt - b[1].createdAt);
        if (!entries.length) return interaction.reply({ content: '✅ No hay ausencias activas registradas.', ephemeral: true });
        const lines = entries.slice(0, 20).map(([id,a]) => `• <@${id}> — ${a.duration} · ${a.reason} · desde <t:${Math.floor(a.createdAt / 1000)}:R>`);
        return interaction.reply({ content: `🗓️ **Ausencias activas**\n${lines.join('\n')}`, ephemeral: true });
      }

      if (commandName === 'terminar-ausencia') {
        const absence = db.ausenciasStaff?.[interaction.user.id];
        if (!absence?.active) return interaction.reply({ content: 'ℹ️ No tienes una ausencia activa registrada.', ephemeral: true });
        absence.active = false;
        absence.endedAt = Date.now();
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '✅ Ausencia finalizada', `Staff: ${interaction.user.tag} (${interaction.user.id})\nAusencia: ${absence.duration}\nMotivo: ${absence.reason}`, '#57F287');
        return interaction.reply({ content: '✅ Se marcó tu ausencia como terminada.', ephemeral: true });
      }

      if (commandName === 'warn') {
        const user = interaction.options.getUser('usuario');
        const reason = interaction.options.getString('motivo', true).trim();
        if (user.id === interaction.user.id || user.bot) return interaction.reply({ content: '❌ No puedes advertirte a ti mismo ni advertir bots.', ephemeral: true });
        if (!db.advertencias[user.id]) db.advertencias[user.id] = [];
        db.advertencias[user.id].push({ reason, moderatorId: interaction.user.id, at: Date.now() });
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '⚠️ Advertencia', `${user.tag}: ${reason} — por ${interaction.user.tag}`, '#E67E22');
        const embed = new EmbedBuilder().setTitle('⚠️ Advertencia registrada').setColor('#E67E22')
          .addFields({ name: 'Miembro', value: `<@${user.id}>`, inline: true }, { name: 'Total', value: String(db.advertencias[user.id].length), inline: true }, { name: 'Motivo', value: reason, inline: false }, { name: 'Staff', value: `<@${interaction.user.id}>`, inline: true });
        return interaction.reply({ embeds: [embed] });
      }

      if (commandName === 'advertencias') {
        const user = interaction.options.getUser('usuario', true);
        const list = db.advertencias[user.id] || [];
        if (!list.length) return interaction.reply({ content: `ℹ️ <@${user.id}> no tiene advertencias registradas.`, ephemeral: true });
        const lines = list.slice(-10).reverse().map((w, i) => `**${list.length - i}.** ${w.reason.slice(0, 300)} — <@${w.moderatorId}> · <t:${Math.floor(w.at / 1000)}:R>`);
        return interaction.reply({ content: `⚠️ Advertencias de <@${user.id}> (${list.length} total):\n${lines.join('\n')}`, ephemeral: true });
      }

      if (commandName === 'quitar-advertencia') {
        const user = interaction.options.getUser('usuario', true);
        const list = db.advertencias[user.id] || [];
        if (!list.length) return interaction.reply({ content: 'ℹ️ No hay advertencias registradas para ese usuario.', ephemeral: true });
        const removed = list.pop();
        if (!list.length) delete db.advertencias[user.id];
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '🧾 Advertencia retirada', `Usuario: ${user.tag} (${user.id})\nMotivo retirado: ${removed.reason}\nStaff: ${interaction.user.tag}`, '#57F287');
        return interaction.reply({ content: `✅ Se quitó la advertencia más reciente de <@${user.id}>. Restantes: ${list.length}.`, ephemeral: true });
      }

      if (commandName === 'timeout' || commandName === 'quitar-timeout' || commandName === 'expulsar' || commandName === 'banear') {
        const user = interaction.options.getUser('usuario', true);
        if (user.id === interaction.user.id || user.id === client.user.id) return interaction.reply({ content: '❌ No puedes aplicar esta acción a esa cuenta.', ephemeral: true });
        const target = await interaction.guild.members.fetch(user.id).catch(() => null);
        if (!target) return interaction.reply({ content: '❌ No encontré a ese miembro en este servidor.', ephemeral: true });
        const actor = await interaction.guild.members.fetch(interaction.user.id);
        const botMember = interaction.guild.members.me;
        if (target.id === interaction.guild.ownerId || target.roles.highest.position >= actor.roles.highest.position && interaction.guild.ownerId !== actor.id) {
          return interaction.reply({ content: '❌ No puedes moderar a alguien con un rol igual o superior al tuyo.', ephemeral: true });
        }
        if (target.roles.highest.position >= botMember.roles.highest.position) return interaction.reply({ content: '❌ El rol más alto de esa persona está por encima o al nivel del bot.', ephemeral: true });
        const reasonOption = interaction.options.getString('motivo');
        const reason = (reasonOption || `Acción de staff por ${interaction.user.tag}`).slice(0, 500);
        if (commandName === 'timeout') {
          const minutes = interaction.options.getInteger('minutos', true);
          await target.timeout(minutes * 60_000, reason);
          await registrarLogStaff(interaction.guild, '⏳ Timeout', `${user.tag} (${user.id}) · ${minutes} min · por ${interaction.user.tag} · ${reason}`, '#F1C40F');
          return interaction.reply({ content: `⏳ <@${user.id}> recibió timeout por **${minutes} min**. Motivo: ${reason}` });
        }
        if (commandName === 'quitar-timeout') {
          if (!target.isCommunicationDisabled()) return interaction.reply({ content: 'ℹ️ Ese miembro no tiene timeout activo.', ephemeral: true });
          await target.timeout(null, reason);
          await registrarLogStaff(interaction.guild, '✅ Timeout retirado', `${user.tag} (${user.id}) · por ${interaction.user.tag} · ${reason}`, '#57F287');
          return interaction.reply({ content: `✅ Se quitó el timeout de <@${user.id}>. Motivo: ${reason}` });
        }
        if (commandName === 'expulsar') {
          await target.kick(reason);
          await registrarLogStaff(interaction.guild, '👢 Expulsión', `${user.tag} (${user.id}) · por ${interaction.user.tag} · ${reason}`, '#ED4245');
          return interaction.reply({ content: `👢 Se expulsó a **${user.tag}**. Motivo: ${reason}` });
        }
        const deleteHours = interaction.options.getInteger('borrar_horas') || 0;
        await interaction.guild.members.ban(user.id, { reason, deleteMessageSeconds: deleteHours * 3600 });
        await registrarLogStaff(interaction.guild, '🔨 Baneo', `${user.tag} (${user.id}) · por ${interaction.user.tag} · ${reason}`, '#ED4245');
        return interaction.reply({ content: `🔨 Se baneó a **${user.tag}**. Motivo: ${reason}` });
      }

      if (commandName === 'limpiar') {
        if (!interaction.channel?.isTextBased() || !interaction.channel.bulkDelete) return interaction.reply({ content: '❌ Este canal no admite limpieza de mensajes.', ephemeral: true });
        const amount = interaction.options.getInteger('cantidad', true);
        const deleted = await interaction.channel.bulkDelete(amount, true);
        await registrarLogStaff(interaction.guild, '🧹 Limpieza de mensajes', `${interaction.user.tag} eliminó ${deleted.size} mensajes en #${interaction.channel.name}.`, '#F1C40F');
        return interaction.reply({ content: `🧹 Eliminé **${deleted.size}** mensajes recientes. Los que tenían más de 14 días se omitieron por Discord.`, ephemeral: true });
      }

      if (commandName === 'bloquear-canal' || commandName === 'desbloquear-canal') {
        const channel = interaction.options.getChannel('canal') || interaction.channel;
        if (!channel?.isTextBased() || !channel.permissionOverwrites) return interaction.reply({ content: '❌ Elige un canal de texto válido.', ephemeral: true });
        const locked = commandName === 'bloquear-canal';
        const lockReason = interaction.options.getString('motivo') || `Configuración de canal por ${interaction.user.tag}`;
        await channel.permissionOverwrites.edit(interaction.guild.roles.everyone, { SendMessages: locked ? false : null }, lockReason);
        await registrarLogStaff(interaction.guild, locked ? '🔒 Canal bloqueado' : '🔓 Canal desbloqueado', `${channel.name} · por ${interaction.user.tag} · ${lockReason}`, locked ? '#ED4245' : '#57F287');
        return interaction.reply({ content: locked ? `🔒 Se bloqueó ${channel}.` : `🔓 Se quitó el bloqueo de escritura de ${channel}.`, ephemeral: true });
      }

      if (commandName === 'slowmode') {
        const channel = interaction.options.getChannel('canal') || interaction.channel;
        const seconds = interaction.options.getInteger('segundos', true);
        if (!channel?.setRateLimitPerUser) return interaction.reply({ content: '❌ Elige un canal de texto compatible.', ephemeral: true });
        await channel.setRateLimitPerUser(seconds, `Slowmode configurado por ${interaction.user.tag}`);
        await registrarLogStaff(interaction.guild, '🐢 Slowmode actualizado', `${channel.name}: ${seconds} segundos · por ${interaction.user.tag}`, '#F1C40F');
        return interaction.reply({ content: seconds ? `🐢 Slowmode de **${seconds} s** aplicado en ${channel}.` : `✅ Slowmode quitado de ${channel}.`, ephemeral: true });
      }

      if (commandName === 'userinfo') {
        const user = interaction.options.getUser('usuario') || interaction.user;
        const member = await interaction.guild.members.fetch(user.id).catch(() => null);
        const roles = member?.roles.cache.filter(role => role.id !== interaction.guild.id).sort((a,b) => b.position - a.position).map(role => role.toString()).slice(0, 12) || [];
        const embed = new EmbedBuilder().setTitle(`👤 ${user.tag}`).setThumbnail(user.displayAvatarURL()).setColor('#3498DB')
          .addFields({ name: 'ID', value: user.id, inline: true }, { name: 'Cuenta creada', value: `<t:${Math.floor(user.createdTimestamp / 1000)}:R>`, inline: true }, { name: 'Entró al servidor', value: member?.joinedTimestamp ? `<t:${Math.floor(member.joinedTimestamp / 1000)}:R>` : 'No está en este servidor', inline: true }, { name: 'Roles', value: roles.join(' ') || 'Ninguno', inline: false });
        return interaction.reply({ embeds: [embed], ephemeral: true });
      }

      if (commandName === 'anuncio-staff') {
        const channel = interaction.options.getChannel('canal', true);
        const text = interaction.options.getString('texto', true).trim();
        if (!channel.isTextBased() || !channel.send) return interaction.reply({ content: '❌ Elige un canal de texto.', ephemeral: true });
        await channel.send({ content: `📢 **Aviso de Staff**\n${text}`, allowedMentions: { parse: [] } });
        await registrarLogStaff(interaction.guild, '📢 Aviso publicado', `#${channel.name} · por ${interaction.user.tag}`, '#57F287');
        return interaction.reply({ content: `✅ Aviso publicado en ${channel}.`, ephemeral: true });
      }

      if (commandName === 'crear-plantilla') {
        const botMember = interaction.guild.members.me;
        if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles) || !botMember.permissions.has(PermissionFlagsBits.ManageChannels)) {
          return interaction.reply({ content: '❌ Necesito Gestionar Roles y Gestionar Canales.', ephemeral: true });
        }

        await interaction.reply({ content: '⏳ Creando roles y canales privados para **Latam Net | Staffs**...', ephemeral: true });

        let rolesCreados = 0, rolesOmitidos = 0, canalesCreados = 0, errores = 0;

        for (const rolData of [...ROLES_PLANTILLA].reverse()) {
          if (interaction.guild.roles.cache.find(r => r.name === rolData.name)) {
            rolesOmitidos++;
            continue;
          }
          try {
            await interaction.guild.roles.create({ name: rolData.name, color: rolData.color, hoist: rolData.hoist });
            rolesCreados++;
          } catch (err) {
            errores++;
            console.error(`❌ No se pudo crear el rol ${rolData.name}:`, err);
          }
          await sleep(250);
        }

        for (const bloque of ESTRUCTURA_CANALES) {
          const permisos = construirPermisosPrivados(interaction.guild);
          let categoria = interaction.guild.channels.cache.find(c => c.type === ChannelType.GuildCategory && c.name === bloque.categoria);
          if (!categoria) {
            try {
              categoria = await interaction.guild.channels.create({ name: bloque.categoria, type: ChannelType.GuildCategory, permissionOverwrites: permisos });
              canalesCreados++;
              await sleep(250);
            } catch (err) {
              errores++;
              console.error(`❌ No se pudo crear la categoría ${bloque.categoria}:`, err);
              continue;
            }
          }
          for (const ch of bloque.canales) {
            if (interaction.guild.channels.cache.find(c => c.parentId === categoria.id && c.name === ch.nombre)) continue;
            try {
              await interaction.guild.channels.create({ name: ch.nombre, type: ch.tipo, parent: categoria.id, permissionOverwrites: permisos });
              canalesCreados++;
            } catch (err) {
              errores++;
              console.error(`❌ No se pudo crear el canal ${ch.nombre}:`, err);
            }
            await sleep(250);
          }
        }

        return interaction.followUp({
          content: `✅ Proceso terminado. Roles creados: **${rolesCreados}** (ya existentes: **${rolesOmitidos}**) | Canales/categorías: **${canalesCreados}** | Errores: **${errores}**`,
          ephemeral: true
        });
      }

      if (commandName === 'turno') {
        const embed = new EmbedBuilder().setTitle('🛡️ Control de Turnos — Latam Net | Staffs').setColor('#E74C3C').setTimestamp();
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('entrar_turno').setLabel('Entrar en Turno').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('salir_turno').setLabel('Salir de Turno').setStyle(ButtonStyle.Danger)
        );
        return interaction.reply({ embeds: [embed], components: [row] });
      }

      if (commandName === 'stats-staff') {
        const u = interaction.options.getUser('usuario') || interaction.user;
        const mins = db.minutosTotales[u.id] || 0;
        const st = (db.strikes[u.id] || []).length;
        const activo = Boolean(db.turnosActivos[u.id]);
        const embed = new EmbedBuilder()
          .setTitle(`📊 Expediente — ${u.username}`)
          .setColor('#3498DB')
          .addFields(
            { name: 'Estado', value: activo ? '🟢 En turno' : '⚪ Fuera', inline: true },
            { name: 'Tiempo', value: `**${formatearMinutos(mins)}**`, inline: true },
            { name: 'Strikes', value: `**${st} / 3**`, inline: true }
          );
        return interaction.reply({ embeds: [embed] });
      }

      if (commandName === 'strike') {
        const modal = new ModalBuilder().setCustomId('modal_strike').setTitle('Registrar Strike');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('strike_user_id').setLabel('ID del usuario').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('strike_motivo').setLabel('Motivo').setStyle(TextInputStyle.Paragraph).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('strike_evidencia').setLabel('Evidencia').setStyle(TextInputStyle.Short).setRequired(true))
        );
        return interaction.showModal(modal);
      }

      if (commandName === 'quitar-strike') {
        const u = interaction.options.getUser('usuario');
        const todos = interaction.options.getBoolean('todos') || false;
        const arr = db.strikes[u.id] || [];
        if (!arr.length) return interaction.reply({ content: 'ℹ️ Sin strikes.', ephemeral: true });
        if (todos) delete db.strikes[u.id];
        else { arr.pop(); if (!arr.length) delete db.strikes[u.id]; }
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '🧾 Strike actualizado', `Usuario: ${u.tag} (${u.id})\nAcción: ${todos ? 'se borraron todos' : 'se quitó el último'}\nStaff: ${interaction.user.tag}`, '#57F287');
        return interaction.reply({ content: `✅ Strikes actualizados para <@${u.id}> (${(db.strikes[u.id] || []).length}/3).` });
      }

      if (commandName === 'ausencia') {
        const modal = new ModalBuilder().setCustomId('modal_ausencia').setTitle('Registrar Ausencia');
        modal.addComponents(
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ausencia_duracion').setLabel('Duración').setStyle(TextInputStyle.Short).setRequired(true)),
          new ActionRowBuilder().addComponents(new TextInputBuilder().setCustomId('ausencia_motivo').setLabel('Motivo').setStyle(TextInputStyle.Paragraph).setRequired(true))
        );
        return interaction.showModal(modal);
      }

      if (commandName === 'reunion') {
        const embed = new EmbedBuilder()
          .setTitle('📢 Reunión — Latam Net | Staffs')
          .setColor('#F1C40F')
          .addFields(
            { name: 'Tema', value: interaction.options.getString('tema'), inline: false },
            { name: 'Horario', value: interaction.options.getString('horario'), inline: true },
            { name: 'Convoca', value: `<@${interaction.user.id}>`, inline: true }
          );
        await registrarLogStaff(interaction.guild, '📅 Reunión convocada', `Tema: ${interaction.options.getString('tema')}\nHorario: ${interaction.options.getString('horario')}\nConvoca: ${interaction.user.tag}`, '#F1C40F');
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('reunion_si').setLabel('Asistiré').setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId('reunion_talvez').setLabel('Tal vez').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('reunion_no').setLabel('No podré').setStyle(ButtonStyle.Danger)
        );
        return interaction.reply({ embeds: [embed], components: [row] });
      }

      if (commandName === 'dar-rol') {
        const u = interaction.options.getUser('usuario');
        const rol = interaction.options.getRole('rol');
        const miembro = await interaction.guild.members.fetch(u.id).catch(() => null);
        if (!miembro) return interaction.reply({ content: '❌ Usuario no encontrado.', ephemeral: true });
        if (!TODOS_LOS_ROLES_STAFF.includes(rol.name)) return interaction.reply({ content: '❌ Solo puedo asignar roles de la plantilla del equipo de staff.', ephemeral: true });
        const actor = await interaction.guild.members.fetch(interaction.user.id);
        if (rol.position >= interaction.guild.members.me.roles.highest.position) {
          return interaction.reply({ content: '❌ Rol por encima del bot.', ephemeral: true });
        }
        if (actor.id !== interaction.guild.ownerId && rol.position >= actor.roles.highest.position) {
          return interaction.reply({ content: '❌ No puedes asignar un rol igual o superior al tuyo.', ephemeral: true });
        }
        if (miembro.roles.highest.position >= actor.roles.highest.position && actor.id !== interaction.guild.ownerId) {
          return interaction.reply({ content: '❌ No puedes cambiar roles de alguien con jerarquía igual o superior.', ephemeral: true });
        }
        await miembro.roles.add(rol);
        await registrarLogStaff(interaction.guild, '🎭 Rol asignado', `Miembro: ${u.tag} (${u.id})\nRol: ${rol.name}\nStaff: ${interaction.user.tag}`, '#57F287');
        return interaction.reply({ content: `✅ Rol ${rol} dado a <@${u.id}>.` });
      }

      if (commandName === 'borrar-todo') {
        if (!esOwnerAutorizado(interaction.user.id)) {
          return interaction.reply({ content: '❌ Solo el OWNER_ID puede usar esto.', ephemeral: true });
        }
        const embed = new EmbedBuilder().setTitle('⚠️ BORRADO TOTAL').setDescription('¿Borrar todos los canales, categorías y roles editables?').setColor('#992D22');
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('confirmar_borrar_todo').setLabel('Sí, borrar todo').setStyle(ButtonStyle.Danger),
          new ButtonBuilder().setCustomId('cancelar_borrar_todo').setLabel('Cancelar').setStyle(ButtonStyle.Secondary)
        );
        return interaction.reply({ embeds: [embed], components: [row], ephemeral: true });
      }
    }

    if (interaction.isButton()) {
      const ahora = Math.floor(Date.now() / 1000);
      const uid = interaction.user.id;

      if (interaction.customId === 'cancelar_borrar_todo') {
        if (!esOwnerAutorizado(uid)) return interaction.reply({ content: '❌ No autorizado.', ephemeral: true });
        return interaction.update({ content: '✅ Cancelado.', embeds: [], components: [] });
      }

      if (interaction.customId === 'confirmar_borrar_todo') {
        if (!esOwnerAutorizado(uid)) return interaction.reply({ content: '❌ No autorizado.', ephemeral: true });
        const botMember = interaction.guild.members.me;
        await interaction.update({ content: '⏳ Borrando...', embeds: [], components: [] });

        const canales = await interaction.guild.channels.fetch().catch(() => interaction.guild.channels.cache);
        for (const [, c] of canales) {
          if (c) await c.delete().catch(() => null);
          await sleep(200);
        }

        const roles = await interaction.guild.roles.fetch().catch(() => interaction.guild.roles.cache);
        for (const [, r] of roles) {
          if (!r || r.id === interaction.guild.roles.everyone.id || r.managed || r.position >= botMember.roles.highest.position) continue;
          await r.delete().catch(() => null);
          await sleep(200);
        }

        const base = await interaction.guild.channels.create({ name: 'general-staff', type: ChannelType.GuildText }).catch(() => null);
        if (base) await base.send('🧹 Servidor limpio. Usa `/crear-plantilla` para armar **Latam Net | Staffs**.').catch(() => null);
        return;
      }

      if (interaction.customId === 'entrar_turno') {
        if (!(await esStaffDeServidor(interaction.guild, interaction.user.id))) return interaction.reply({ content: '❌ Solo el equipo de staff puede registrar turnos.', ephemeral: true });
        if (db.turnosActivos[uid]) return interaction.reply({ content: '⚠️ Ya estás en turno.', ephemeral: true });
        db.turnosActivos[uid] = ahora;
        db.entradasTotales = (db.entradasTotales || 0) + 1;
        guardarDatos(db);
        actualizarPresenciaTurno();
        return interaction.reply({ content: `🟢 <@${uid}> entró en turno <t:${ahora}:R>.` });
      }

      if (interaction.customId === 'salir_turno') {
        if (!(await esStaffDeServidor(interaction.guild, interaction.user.id))) return interaction.reply({ content: '❌ Solo el equipo de staff puede registrar turnos.', ephemeral: true });
        const inicio = db.turnosActivos[uid];
        if (!inicio) return interaction.reply({ content: '⚠️ No estás en turno.', ephemeral: true });
        delete db.turnosActivos[uid];
        db.salidasTotales = (db.salidasTotales || 0) + 1;
        const mins = Math.max(1, Math.floor((ahora - inicio) / 60));
        db.minutosTotales[uid] = (db.minutosTotales[uid] || 0) + mins;
        guardarDatos(db);
        actualizarPresenciaTurno();
        return interaction.reply({ content: `🔴 <@${uid}> salió — Sesión: **${formatearMinutos(mins)}** | Total: **${formatearMinutos(db.minutosTotales[uid])}**.` });
      }

      if (interaction.customId.startsWith('reunion_')) {
        const map = { reunion_si: 'Asistiré', reunion_talvez: 'Tal vez', reunion_no: 'No podré' };
        return interaction.reply({ content: `📋 <@${uid}> marcó **${map[interaction.customId]}**.`, ephemeral: true });
      }
    }

    if (interaction.isModalSubmit()) {
      if (interaction.customId === 'modal_strike') {
        if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) return interaction.reply({ content: '❌ Solo un administrador puede registrar strikes.', ephemeral: true });
        const targetId = interaction.fields.getTextInputValue('strike_user_id').trim();
        const motivo = interaction.fields.getTextInputValue('strike_motivo').trim();
        const evidencia = interaction.fields.getTextInputValue('strike_evidencia').trim();
        if (!/^\d{17,20}$/.test(targetId)) return interaction.reply({ content: '❌ El ID del usuario no es válido.', ephemeral: true });
        if (!db.strikes[targetId]) db.strikes[targetId] = [];
        db.strikes[targetId].push({ motivo, evidencia, por: interaction.user.id });
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '⚠️ Strike de staff', `Usuario: ${targetId}\nMotivo: ${motivo}\nEvidencia: ${evidencia}\nPor: ${interaction.user.tag}`, '#E67E22');
        const total = db.strikes[targetId].length;
        const embed = new EmbedBuilder()
          .setTitle('⚠️ Strike Registrado')
          .setColor(total >= 3 ? '#992D22' : '#E67E22')
          .addFields(
            { name: 'Usuario', value: `<@${targetId}>`, inline: true },
            { name: 'Strikes', value: `**${total}/3**`, inline: true },
            { name: 'Motivo', value: motivo, inline: false },
            { name: 'Evidencia', value: evidencia, inline: false }
          );
        return interaction.reply({ content: total >= 3 ? '🚨 **LÍMITE 3/3 ALCANZADO.**' : undefined, embeds: [embed] });
      }

      if (interaction.customId === 'modal_ausencia') {
        if (!(await esStaffDeServidor(interaction.guild, interaction.user.id))) return interaction.reply({ content: '❌ Solo el equipo de staff puede registrar ausencias.', ephemeral: true });
        const duracion = interaction.fields.getTextInputValue('ausencia_duracion').trim().slice(0, 100);
        const motivo = interaction.fields.getTextInputValue('ausencia_motivo').trim().slice(0, 800);
        db.ausenciasStaff[interaction.user.id] = { duration: duracion, reason: motivo, createdAt: Date.now(), active: true };
        guardarDatos(db);
        await registrarLogStaff(interaction.guild, '🗓️ Ausencia registrada', `Staff: ${interaction.user.tag} (${interaction.user.id})\nDuración: ${duracion}\nMotivo: ${motivo}`, '#9B59B6');
        const embed = new EmbedBuilder()
          .setTitle('🗓️ Ausencia')
          .setColor('#9B59B6')
          .addFields(
            { name: 'Staff', value: `<@${interaction.user.id}>`, inline: true },
            { name: 'Duración', value: duracion, inline: true },
            { name: 'Motivo', value: motivo, inline: false }
          );
        return interaction.reply({ embeds: [embed] });
      }
    }
  } catch (err) {
    console.error('❌ Error:', err);
    if (interaction.isRepliable() && !interaction.replied && !interaction.deferred) {
      await interaction.reply({ content: '❌ Ocurrió un error al ejecutar el comando. Revisa permisos y jerarquía de roles.', ephemeral: true }).catch(() => {});
    }
  }
});

client.on('guildMemberAdd', async member => {
  if (member.guild.id !== process.env.GUILD_ID.trim()) return;

  let title = '⚠️ Nuevo ingreso al equipo de staff: verificación pendiente';
  let rankText = 'No se pudo consultar su rango en Latam Net El Principal.';
  let statusText = 'Verificación pendiente; revisa que el bot esté en ambos servidores y tenga Server Members Intent.';
  let color = '#F1C40F';

  try {
    const mainGuild = await client.guilds.fetch(MAIN_GUILD_ID);
    const mainMember = await mainGuild.members.fetch(member.id).catch(err => {
      if (err.code === 10007 || err.code === 10013) return null;
      throw err;
    });

    if (!mainMember) {
      title = '🚨 Entró un intruso al equipo de staff';
      rankText = 'No pertenece a Latam Net El Principal.';
      statusText = '🚨 Intruso: no aparece como miembro del servidor principal.';
      color = '#ED4245';
    } else {
      const staffRoles = mainMember.roles.cache
        .filter(role => role.id !== mainGuild.id)
        .filter(role => ROLES_QUE_CUENTAN_COMO_STAFF.has(role.name))
        .sort((a, b) => b.position - a.position);
      const highestStaffRole = staffRoles.first();
      const staffPermissions = [
        PermissionFlagsBits.Administrator,
        PermissionFlagsBits.ManageGuild,
        PermissionFlagsBits.ManageRoles,
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.BanMembers,
        PermissionFlagsBits.ModerateMembers
      ];
      const elevated = staffPermissions.some(permission => mainMember.permissions.has(permission));

      if (highestStaffRole || elevated) {
        title = '👋 Entró un miembro de staff';
        rankText = highestStaffRole ? highestStaffRole.name : 'Staff detectado por permisos del servidor';
        statusText = '✅ Tiene rango o permisos de staff en Latam Net El Principal.';
        color = '#57F287';
      } else {
        title = '🚨 Entró un intruso al equipo de staff';
        const otherRoles = mainMember.roles.cache
          .filter(role => role.id !== mainGuild.id)
          .sort((a, b) => b.position - a.position);
        rankText = otherRoles.first()?.name || 'Sin rango asignado';
        statusText = '🚨 No tiene un rango ni permisos de staff detectables en el servidor principal.';
        color = '#ED4245';
      }
    }
  } catch (err) {
    console.error('❌ No se pudo verificar al nuevo miembro en el servidor principal:', err);
  }

  try {
    const recipient = await client.users.fetch(STAFF_ALERT_USER_ID);
    const embed = new EmbedBuilder()
      .setTitle(title)
      .setColor(color)
      .setDescription(`**Usuario:** ${member.user.tag} (<@${member.id}>)\n**ID:** ${member.id}\n**Servidor:** ${member.guild.name}\n**Rango en Latam Net El Principal:** ${rankText}\n**Estado:** ${statusText}`)
      .setThumbnail(member.user.displayAvatarURL())
      .setTimestamp();
    await recipient.send({ embeds: [embed] });
    console.log(`✅ Aviso de ingreso enviado por DM para ${member.user.tag} (${member.id}).`);
  } catch (err) {
    console.error(`❌ No se pudo enviar DM al destinatario ${STAFF_ALERT_USER_ID}:`, err);
  }
});

client.on('error', err => console.error('❌ Error del cliente Discord:', err));

client.login(process.env.TOKEN).catch(err => {
  console.error('❌ No se pudo iniciar sesión en Discord. Revisa TOKEN y la conectividad.', err);
  process.exitCode = 1;
});


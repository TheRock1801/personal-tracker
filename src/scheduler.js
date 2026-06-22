const cron = require('node-cron');
const config = require('./config');
const { getCountdown } = require('./countdown');
const db = require('./database');

function buildDailyMessage() {
  const countdown = getCountdown();
  const workouts = db.getAllWorkoutStats('week');
  const total = db.getSavingsTotal();
  const goal = parseFloat(db.getConfig('savings_goal') || config.savingsGoal);
  const pct = Math.min(100, Math.round((total / goal) * 100));

  let msg = `🌅 *Good morning!*\n\n${countdown.message}`;

  if (workouts.length) {
    msg += '\n\n💪 *Workouts this week:*\n';
    workouts.forEach(w => { msg += `  • ${w.user_name}: ${w.count} 💪\n`; });
  }

  msg += `\n\n💰 *Savings:* ${pct}% of goal`;
  return msg.trim();
}

// getSock is a getter fn so the scheduler always uses the current socket after reconnects
function startScheduler(findGroupJid, getSock) {
  if (!cron.validate(config.dailyCronTime)) {
    console.error(`❌ Invalid cron expression: "${config.dailyCronTime}"`);
    return;
  }

  cron.schedule(config.dailyCronTime, async () => {
    try {
      const jid = await findGroupJid();
      if (!jid) {
        console.log('⏰ Daily tick — no group JID found, skipping');
        return;
      }
      const sock = getSock();
      if (!sock) return;
      await sock.sendMessage(jid, { text: buildDailyMessage() });
      console.log('⏰ Daily countdown sent');
    } catch (err) {
      console.error('Scheduler send error:', err.message);
    }
  }, { timezone: config.timezone });

  console.log(`📅 Daily message scheduled: ${config.dailyCronTime} (${config.timezone})`);
}

module.exports = { startScheduler };

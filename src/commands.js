const db = require('./database');
const { getCountdown } = require('./countdown');
const config = require('./config');

function progressBar(pct, length = 10) {
  const filled = Math.round((pct / 100) * length);
  return `[${'█'.repeat(filled)}${'░'.repeat(length - filled)}] ${pct}%`;
}

function savingsSummary() {
  const total = db.getSavingsTotal();
  const goal = parseFloat(db.getConfig('savings_goal') || config.savingsGoal);
  const pct = Math.min(100, Math.round((total / goal) * 100));
  return { total, goal, pct };
}

async function handleCommand(body, userId, userName) {
  // Strip "steve" prefix and parse the rest
  const cmd = body.trim().replace(/^steve[\s,!?]*/i, '').trim();
  const lower = cmd.toLowerCase();
  const parts = cmd.split(/\s+/);

  // "steve" alone = help
  if (!cmd || lower === 'help') {
    return [
      "👋 Steve here! Here's what I can do:\n",
      '💍 *Wedding*',
      '  _steve countdown_',
      '',
      '💪 *Workouts*',
      '  _steve workout [what you did]_',
      '  _steve workouts_',
      '  _steve leaderboard_',
      '',
      '💰 *Savings*',
      '  _steve savings add [amount] [note]_',
      '  _steve savings total_',
      '  _steve savings goal [amount]_',
      '  _steve savings breakdown_',
      '',
      '📊 _steve week_ — full weekly summary',
    ].join('\n');
  }

  if (lower === 'countdown') {
    return getCountdown().message;
  }

  if (lower.startsWith('workout')) {
    const description = cmd.slice(7).trim() || 'workout';
    db.logWorkout(userId, userName, description);
    const { count } = db.getWorkoutStats(userId, 'week');
    const responses = [
      `💪 Steve has logged *${userName}'s* workout: _${description}_\nThat's *${count} this week* — absolute beast mode 🔥`,
      `Logged! 📝 _${description}_ for *${userName}*. ${count} workout${count !== 1 ? 's' : ''} this week, keep smashing it 💪`,
      `Steve sees you, *${userName}*! _${description}_ is on the board 🏆 (${count} this week)`,
    ];
    return responses[count % responses.length];
  }

  if (lower === 'workouts') {
    const week = db.getWorkoutStats(userId, 'week');
    const month = db.getWorkoutStats(userId, 'month');
    let out = `📊 Steve's report on *${userName}*:\n\nThis week: *${week.count}*  |  This month: *${month.count}*`;
    if (week.recent.length) {
      out += '\n\n_Recent sessions:_';
      week.recent.slice(0, 3).forEach(w => {
        const d = new Date(w.logged_at).toLocaleDateString('en-NZ', { weekday: 'short', month: 'short', day: 'numeric' });
        out += `\n• ${w.description} _(${d})_`;
      });
    }
    return out;
  }

  if (lower === 'leaderboard') {
    const stats = db.getAllWorkoutStats('week');
    if (!stats.length) return "🦗 Steve checked the leaderboard... it's empty. Someone get to work!";
    const medals = ['🥇', '🥈', '🥉'];
    let out = '💪 *Steve\'s Workout Leaderboard (this week)*\n';
    stats.forEach((s, i) => {
      out += `\n${medals[i] || `${i + 1}.`} *${s.user_name}* — ${s.count} workout${s.count !== 1 ? 's' : ''}`;
    });
    return out;
  }

  if (lower.startsWith('savings')) {
    const sub = parts[1]?.toLowerCase();

    if (sub === 'add') {
      const amount = parseFloat(parts[2]);
      if (isNaN(amount) || amount <= 0) {
        return "🤔 Steve needs a number. Try: _steve savings add 200 pay day_";
      }
      const note = parts.slice(3).join(' ') || null;
      db.addSavings(userId, userName, amount, note);
      const { total, goal, pct } = savingsSummary();
      const remaining = Math.max(0, goal - total);
      return [
        `💰 Steve banked *${config.currency} ${amount.toFixed(2)}* for *${userName}*${note ? ` _(${note})_` : ''} 🙌`,
        '',
        `Total: *${config.currency} ${total.toFixed(2)}* / ${config.currency} ${goal.toFixed(2)}`,
        progressBar(pct),
        `Still needed: ${config.currency} ${remaining.toFixed(2)}`,
      ].join('\n');
    }

    if (sub === 'total' || !sub) {
      const { total, goal, pct } = savingsSummary();
      const remaining = Math.max(0, goal - total);
      return [
        '💰 *Steve\'s Savings Report*',
        '',
        `Saved:  *${config.currency} ${total.toFixed(2)}*`,
        `Goal:   *${config.currency} ${goal.toFixed(2)}*`,
        progressBar(pct),
        `Needed: ${config.currency} ${remaining.toFixed(2)}`,
      ].join('\n');
    }

    if (sub === 'goal') {
      const amount = parseFloat(parts[2]);
      if (isNaN(amount) || amount <= 0) return "🤔 Steve needs a number. Try: _steve savings goal 20000_";
      db.setConfig('savings_goal', amount);
      return `🎯 Steve updated the savings goal to *${config.currency} ${amount.toFixed(2)}*. Let's get it!`;
    }

    if (sub === 'breakdown') {
      const rows = db.getSavingsByUser();
      if (!rows.length) return "💸 Steve checked the vault... it's empty. Try _steve savings add 100_";
      const total = db.getSavingsTotal();
      let out = '💰 *Steve\'s Savings Breakdown*\n';
      rows.forEach(r => { out += `\n• *${r.user_name}*: ${config.currency} ${r.total.toFixed(2)}`; });
      out += `\n\n*Total: ${config.currency} ${total.toFixed(2)}*`;
      return out;
    }

    return "🤷 Steve doesn't know that one. Try: _add_, _total_, _goal_, or _breakdown_";
  }

  if (lower === 'week') {
    const countdown = getCountdown();
    const workouts = db.getAllWorkoutStats('week');
    const { total, goal, pct } = savingsSummary();
    let out = `📊 *Steve's Weekly Report*\n\n${countdown.message}\n\n`;
    out += '💪 *Workouts this week:*\n';
    if (!workouts.length) {
      out += '  Nobody logged anything 😬\n';
    } else {
      workouts.forEach(w => { out += `  • ${w.user_name}: ${w.count} 💪\n`; });
    }
    out += `\n💰 *Savings:* ${config.currency} ${total.toFixed(2)} / ${config.currency} ${goal.toFixed(2)}\n`;
    out += progressBar(pct);
    return out.trim();
  }

  return `🤷 Steve has no idea what "${cmd}" means. Try _steve help_`;
}

module.exports = { handleCommand };

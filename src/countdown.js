const config = require('./config');

function getCountdown() {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const wedding = new Date(config.weddingDate + 'T00:00:00');
  const days = Math.round((wedding - today) / 86_400_000);

  const weddingFormatted = wedding.toLocaleDateString('en-NZ', {
    year: 'numeric', month: 'long', day: 'numeric',
  });

  if (days < 0) {
    const n = Math.abs(days);
    return { days: n, isPast: true, message: `💍 We've been married for *${n} day${n !== 1 ? 's' : ''}*! 🥂` };
  }

  if (days === 0) {
    return { days: 0, isPast: false, message: '💍 *TODAY IS THE DAY!* 🎊👰🤵🌹' };
  }

  const weeks = Math.floor(days / 7);
  const rem = days % 7;
  let timeStr;
  if (weeks > 0 && rem > 0) {
    timeStr = `*${weeks} week${weeks !== 1 ? 's' : ''}* and *${rem} day${rem !== 1 ? 's' : ''}*`;
  } else if (weeks > 0) {
    timeStr = `*${weeks} week${weeks !== 1 ? 's' : ''}*`;
  } else {
    timeStr = `*${days} day${days !== 1 ? 's' : ''}*`;
  }

  const emoji = days <= 7 ? '🔥' : days <= 30 ? '💃' : days <= 100 ? '💕' : '💍';
  const message = `${emoji} *Wedding Countdown* ${emoji}\n\n${timeStr} until ${weddingFormatted}!\n_(${days} days to go)_`;

  return { days, isPast: false, message };
}

module.exports = { getCountdown };

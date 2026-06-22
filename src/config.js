require('dotenv').config();

module.exports = {
  weddingDate: process.env.WEDDING_DATE || '2027-06-15',
  groupName: process.env.GROUP_NAME || null,
  timezone: process.env.TIMEZONE || 'Pacific/Auckland',
  dailyCronTime: process.env.DAILY_CRON_TIME || '0 8 * * *',
  savingsGoal: parseFloat(process.env.SAVINGS_GOAL) || 15000,
  currency: process.env.CURRENCY || 'NZD',
};

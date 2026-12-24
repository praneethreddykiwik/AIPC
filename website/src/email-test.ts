import { config } from './config.ts';
import { liveEmailReady, smtp } from './email.ts';
const to = process.argv[2];
if (!liveEmailReady || !to) { console.error('Set SMTP_URL and EMAIL_FROM in .env, then run: npm run email-test -- you@example.com'); process.exit(1) }
try { await smtp({ to_email: to, subject: 'AIPC website test', body: `Email works. It was sent from ${config.emailFrom}.`, link: '' }); console.log('Sent. Check the inbox, and the spam folder.'); process.exit(0) } catch (e: any) { console.error('Not sent:', e.message); process.exit(1) }

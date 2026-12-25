import { mkdirSync, readFileSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
// Settings already given by the system win over the file.
if (existsSync(join(root, '.env'))) process.loadEnvFile(join(root, '.env'));
const dataDir = process.env.DATA_DIR || join(root, 'data');
const demo = (process.env.DEMO ?? 'on') === 'on';

function secret() {
  if (process.env.APP_SECRET) {
    if (process.env.APP_SECRET.length < 32) throw new Error('APP_SECRET must be at least 32 characters.');
    return process.env.APP_SECRET;
  }
  if (!demo) throw new Error('Set APP_SECRET before turning demo mode off.');
  mkdirSync(dataDir, { recursive: true });
  const f = join(dataDir, 'secret');
  if (!existsSync(f)) writeFileSync(f, randomBytes(32).toString('hex'), { mode: 0o600 });
  return readFileSync(f, 'utf8');
}

const port = Number(process.env.PORT || 4820);
// Render gives the site its own address, so nobody has to type it.
const address = process.env.BASE_URL || process.env.RENDER_EXTERNAL_URL || '';
export const config = {
  root, dataDir, demo, port,
  host: process.env.HOST || '127.0.0.1',
  baseUrl: (address || `http://localhost:${port}`).replace(/\/$/, ''),
  databaseUrl: (process.env.DATABASE_URL || '').trim(),
  secret: secret(),
  smtpUrl: (process.env.SMTP_URL || '').trim(),
  emailFrom: (process.env.EMAIL_FROM || '').trim(),
  /** A ClamAV virus scanner, written as host:port. */
  clamav: (process.env.CLAMAV || '').trim(),
  /** A second way to send alerts, for when email is broken. Gets a short text without private details. */
  alertUrl: (process.env.ALERT_URL || '').trim(),
  /** Groq, an outside AI service, answers in the support chat. Without a key the chat asks its questions and sends a ticket. */
  groqKey: (process.env.GROQ_API_KEY || '').trim(),
  groqModel: (process.env.GROQ_MODEL || '').trim() || 'openai/gpt-oss-120b',
  /** How many trusted servers, such as a load balancer, stand in front of the site. */
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  /** Render sits behind Cloudflare, which writes each visitor's own address in this header. Elsewhere a visitor could fake it. */
  visitorHeader: process.env.RENDER ? 'cf-connecting-ip' : '',
  secure: address.startsWith('https://'),
};

/** Rules the team may change later. Kept together so nobody hunts through the code. */
export const rules = {
  followUpsFree: 1,
  /** Questions a person who is not a member can send in 30 days. 0 means no limit. AIPC still has to confirm the number. */
  questionsFree: 2,
  hoursToAssign: 24,
  hoursToAnswer: 48,
  codeMinutes: 10,
  codeResendSeconds: 40,
  codeAttempts: 5,
  sessionDays: 14,
  membershipYears: 2,
  /** Changed in the control room, see settings.ts. */
  fee: 1000,
  mostOpen: 15,
  /** Rupees a month for running the site. 0 means no limit. */
  budget: 0,
  uploadBytes: 10 * 1024 * 1024,
  plans: {
    once: { label: 'Once', amount: 1000, parts: 1, months: 0 },
    yearly: { label: 'Every year', amount: 500, parts: 2, months: 12 },
    half: { label: 'Every 6 months', amount: 250, parts: 4, months: 6 },
    quarter: { label: 'Every 3 months', amount: 125, parts: 8, months: 3 },
  } as Record<string, { label: string; amount: number; parts: number; months: number }>,
};

export const subjects: Record<string, string> = { business: 'Starting or running a business', law: 'Law and rights', work: 'Jobs and work', tax: 'Tax and GST', other: 'Something else' };
export const professions = ['Lawyer', 'Accountant', 'Business owner', 'Software professional', 'Engineer', 'Doctor or health worker', 'Teacher or researcher', 'Architect or designer', 'Artist or media worker', 'Skilled worker', 'Retired professional', 'Other'];
export const states = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry'];
export const roleNames: Record<string, string> = { head: 'Chapter head', expert: 'Expert', reviewer: 'Second reviewer', verifier: 'Verification team', office: 'Office team', leader: 'Leader', support: 'Support team', finance: 'Finance team', chairman: 'Chairman', admin: 'Admin' };
export const newsLabels = ['News', 'Announcement', 'Publication', 'Past work'];
export const languages = ['English', 'Telugu', 'Hindi', 'Urdu'];

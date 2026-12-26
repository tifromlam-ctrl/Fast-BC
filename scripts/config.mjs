// Writes public/config.js at build time from the Netlify environment variables.
// Only PUBLIC values go here: the Supabase address and its public anon key, and the company
// details shown on the privacy and terms pages. Secrets (service role key, API keys) are never read.
import { writeFileSync } from 'node:fs';

const e = (k, max = 300) => String(process.env[k] || '').trim().slice(0, max);
const url = e('SUPABASE_URL');
const cfg = {
  auth: /^https:\/\/[a-z0-9.-]+$/i.test(url) && e('SUPABASE_ANON_KEY', 2000) ? 'supabase' : '',
  supabaseUrl: /^https:\/\/[a-z0-9.-]+$/i.test(url) ? url : '',
  supabaseAnon: e('SUPABASE_ANON_KEY', 2000),
  company: e('FBC_COMPANY', 120),
  cnpj: e('FBC_CNPJ', 30),
  contact: e('FBC_CONTACT_EMAIL', 120),
  dpo: e('FBC_DPO_NAME', 120),
  dpoEmail: e('FBC_DPO_EMAIL', 120),
  city: e('FBC_CITY', 80),
};
if (/^sb_secret_/.test(cfg.supabaseAnon) || /service_role/.test(Buffer.from((cfg.supabaseAnon.split('.')[1] || ''), 'base64').toString('utf8'))) {
  console.error('SUPABASE_ANON_KEY holds a service_role key. Use the anon (public) key; the service role key is secret.');
  process.exit(1);
}
const out = '/* Written by scripts/config.mjs at build time. Public values only. */\nself.FBC_CFG = ' + JSON.stringify(cfg) + ';\n';
writeFileSync(new URL('../public/config.js', import.meta.url), out);
console.log('config.js: cloud accounts ' + (cfg.auth ? 'on' : 'off'));

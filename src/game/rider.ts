const WALLET_QOR = /^qor1[qpzry9x8gf2tvdw0s3jn54khce6mua7l]{38}$/;
const WALLET_EVM = /^0x[0-9a-f]{40}$/;
const EMAIL_KEY = /^e[0-9a-f]{16}$/;

export function isWalletKey(key: string) {
  return WALLET_QOR.test(key) || WALLET_EVM.test(key);
}

export function isEmailKey(key: string) {
  return EMAIL_KEY.test(key);
}

export function walletRiderKey(address: string) {
  const raw = address.trim();
  if (/^qor1/i.test(raw)) {
    const lower = raw.toLowerCase();
    if (WALLET_QOR.test(lower)) return lower;
  }
  if (/^0x[0-9a-fA-F]{40}$/.test(raw)) return raw.toLowerCase();
  throw new Error("Bad wallet");
}

export function emailRiderKey(email: string) {
  const mail = email.trim().toLowerCase();
  let h1 = 2166136261;
  let h2 = 2166136261;
  for (let i = 0; i < mail.length; i++) {
    h1 ^= mail.charCodeAt(i);
    h1 = Math.imul(h1, 16777619);
    h2 ^= mail.charCodeAt(mail.length - 1 - i) + i;
    h2 = Math.imul(h2, 16777619);
  }
  const hex = (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
  return `e${hex}`;
}

export function currentWeek(now = new Date()) {
  const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekday = day.getUTCDay();
  day.setUTCDate(day.getUTCDate() - (weekday === 0 ? 6 : weekday - 1));
  return day.toISOString().slice(0, 10);
}

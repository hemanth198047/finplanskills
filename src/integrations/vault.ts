import crypto from "node:crypto";

/** AES-256-GCM encryption for provider tokens. The key comes only from the environment. */
export class VaultNotConfigured extends Error {
  constructor() { super("Bank connections need a server encryption key (TOKEN_ENCRYPTION_KEY). Ask whoever runs this app to set it."); }
}

function key(): Buffer {
  const raw = process.env.TOKEN_ENCRYPTION_KEY;
  if (!raw) throw new VaultNotConfigured();
  const k = Buffer.from(raw, "base64");
  if (k.length !== 32) throw new VaultNotConfigured();
  return k;
}
export const vaultReady = () => { try { key(); return true; } catch { return false; } };

/** `aad` ties the ciphertext to one row, so a copied value will not decrypt anywhere else. */
export function encrypt(plain: string, aad: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), ct.toString("base64")].join(":");
}

export function decrypt(blob: string, aad: string): string {
  const [v, iv, tag, ct] = blob.split(":");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Stored token is not readable.");
  const d = crypto.createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64"));
  d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, "base64"));
  try { return Buffer.concat([d.update(Buffer.from(ct, "base64")), d.final()]).toString("utf8"); }
  catch { throw new Error("Stored token is not readable."); }
}

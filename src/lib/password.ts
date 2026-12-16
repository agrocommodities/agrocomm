import { scrypt, randomBytes, timingSafeEqual } from "node:crypto";

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/**
 * Valor de `password_hash` nas contas criadas pelo Google. A coluna segue NOT
 * NULL porque torná-la anulável faria o `drizzle-kit push` recriar `users`.
 */
export const NO_PASSWORD = "";

export function hasPassword(hash: string): boolean {
  return hash !== NO_PASSWORD;
}

function scryptHash(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LENGTH, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = await scryptHash(password, salt);
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

export async function verifyPassword(
  hash: string,
  password: string,
): Promise<boolean> {
  if (!hasPassword(hash)) return false;
  const [saltHex, keyHex] = hash.split(":");
  const salt = Buffer.from(saltHex, "hex");
  const storedKey = Buffer.from(keyHex, "hex");
  const derived = await scryptHash(password, salt);
  return timingSafeEqual(storedKey, derived);
}

import { hashPassword } from "../src/server/auth/password";

const pw = process.argv[2];
if (!pw || pw.length < 12) {
  console.error('Aufruf: npm run auth:hash -- "<passwort mit mindestens 12 Zeichen>"');
  process.exit(1);
}
console.log(`APP_PASSWORD_HASH=${hashPassword(pw)}`);

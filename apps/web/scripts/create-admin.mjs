import mysql from "mysql2/promise";
import bcrypt from "bcrypt";

const DEFAULT_DATABASE_URL = "mysql://root@127.0.0.1:3306/blockchain_logistics";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function readEnv() {
  const url = process.env.DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
  return url;
}

async function promptPassword() {
  // Node.js 16+ readline with silent input
  const readline = await import("node:readline");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    terminal: true,
  });

  // Disable echo
  if (
    process.stdin.emit?.("raw") !== undefined &&
    typeof process.stdin.setRawMode === "function"
  ) {
    process.stdin.setRawMode(true);
  }

  return new Promise((resolve) => {
    const chunks = [];
    process.stdin.on("data", (chunk) => {
      chunks.push(chunk);
    });
    rl.question("Masukkan password untuk admin: (input tidak akan ditampilkan) ", (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  }).finally(() => {
    try { process.stdin.setRawMode(false); } catch {}
  });
}

function validateEmail(email) {
  if (typeof email !== "string" || email.trim().length === 0) {
    throw new Error("Email wajib diisi.");
  }
  const normalized = email.trim().toLowerCase();
  if (!EMAIL_RE.test(normalized)) {
    throw new Error("Format email tidak valid.");
  }
  return normalized;
}

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 6) {
    throw new Error("Password minimal 6 karakter.");
  }
  if (password.length > 72) {
    throw new Error("Password maksimal 72 karakter (batas bcrypt).");
  }
  return password;
}

async function main() {
  const emailArg = process.argv.slice(2).find((a) => a && !a.startsWith("--"));
  let email;
  try {
    email = emailArg ? validateEmail(emailArg) : null;
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }

  if (!email) {
    const readline = await import("node:readline");
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const input = await new Promise((resolve) =>
      rl.question("Masukkan email admin: ", (a) => { rl.close(); resolve(a.trim()); })
    );
    try {
      email = validateEmail(input);
    } catch (e) {
      console.error(`Error: ${e.message}`);
      process.exit(1);
    }
  }

  const password = await promptPassword();
  try {
    validatePassword(password);
  } catch (e) {
    console.error(`Error: ${e.message}`);
    process.exit(1);
  }

  const pool = mysql.createPool({
    uri: readEnv(),
    waitForConnections: true,
    connectionLimit: 1,
  });

  let conn;
  try {
    conn = await pool.getConnection();

    const [existing] = await conn.query(
      "SELECT id FROM users WHERE email = ?",
      [email]
    );
    if (Array.isArray(existing) && existing.length > 0) {
      console.error(`Error: Email ${email} sudah terdaftar.`);
      process.exit(1);
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [result] = await conn.query(
      "INSERT INTO users (email, password_hash, role, wallet_address) VALUES (?, ?, 'admin', NULL)",
      [email, passwordHash]
    );

    const insertId = result.insertId;
    console.log(`Admin berhasil dibuat: id=${insertId}, email=${email}`);
    console.log("Catatan: password tidak dicetak dan tidak disimpan dalam shell history.");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("ER_DUP_ENTRY") || msg.includes("Duplicate entry")) {
      console.error(`Error: Email ${email} sudah terdaftar.`);
    } else if (msg.includes("ECONNREFUSED") || msg.includes("connect")) {
      console.error("Error: Tidak dapat terhubung ke database MySQL. Pastikan Laragon/MySQL sedang berjalan.");
    } else {
      console.error(`Error: ${msg}`);
    }
    process.exit(1);
  } finally {
    if (conn) conn.release();
    await pool.end();
  }
}

main().catch((e) => {
  console.error(`Error fatal: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});

import { DurableObject } from "cloudflare:workers";

export class AuthDO extends DurableObject<Env> {
  sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT,
        name TEXT,
        phone TEXT,
        address TEXT,
        landmark TEXT,
        profile_complete INTEGER DEFAULT 0,
        role TEXT DEFAULT 'customer',
        created_at INTEGER DEFAULT (unixepoch())
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        email TEXT NOT NULL,
        role TEXT DEFAULT 'customer',
        created_at INTEGER DEFAULT (unixepoch()),
        expires_at INTEGER NOT NULL
      )
    `);
    // Migrations for existing DBs
    const migrations = [
      "password_hash TEXT",
      "phone TEXT",
      "address TEXT",
      "landmark TEXT",
      "profile_complete INTEGER DEFAULT 0",
    ];
    for (const col of migrations) {
      const colName = col.split(" ")[0];
      try { this.sql.exec(`SELECT ${colName} FROM users LIMIT 1`); }
      catch { this.sql.exec(`ALTER TABLE users ADD COLUMN ${col}`); }
    }
  }

  private async hashPassword(password: string): Promise<string> {
    const encoder = new TextEncoder();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const hash = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      256
    );
    const saltHex = [...salt].map(b => b.toString(16).padStart(2, "0")).join("");
    const hashHex = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
    return `${saltHex}:${hashHex}`;
  }

  private async verifyPassword(password: string, stored: string): Promise<boolean> {
    const [saltHex, hashHex] = stored.split(":");
    const salt = new Uint8Array(saltHex.match(/.{2}/g)!.map(b => parseInt(b, 16)));
    const encoder = new TextEncoder();
    const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
    const hash = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
      keyMaterial,
      256
    );
    const computedHex = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
    return computedHex === hashHex;
  }

  async register(email: string, password: string): Promise<{ success: boolean; token?: string; error?: string }> {
    const existing = this.sql.exec("SELECT * FROM users WHERE email = ?", email).toArray();
    if (existing[0]) return { success: false, error: "An account with this email already exists. Please login instead." };

    const id = crypto.randomUUID();
    const passwordHash = await this.hashPassword(password);
    const name = email.split("@")[0];
    this.sql.exec("INSERT INTO users (id, email, password_hash, name, role) VALUES (?, ?, ?, ?, 'customer')", id, email, passwordHash, name);

    const token = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + 86400 * 7;
    this.sql.exec("INSERT INTO sessions (token, user_id, email, role, expires_at) VALUES (?, ?, ?, 'customer', ?)", token, id, email, expiresAt);

    return { success: true, token };
  }

  async login(email: string, password: string): Promise<{ success: boolean; token?: string; error?: string }> {
    const users = this.sql.exec("SELECT * FROM users WHERE email = ?", email).toArray();
    const user = users[0];
    if (!user) return { success: false, error: "No account found with this email. Please register first." };
    if (!user.password_hash) return { success: false, error: "Please register again with a password." };

    const valid = await this.verifyPassword(password, user.password_hash as string);
    if (!valid) return { success: false, error: "Incorrect password. Please try again." };

    const token = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + 86400 * 7;
    this.sql.exec("INSERT INTO sessions (token, user_id, email, role, expires_at) VALUES (?, ?, ?, ?, ?)",
      token, user.id, email, user.role, expiresAt);

    return { success: true, token };
  }

  async adminLogin(password: string): Promise<{ success: boolean; token?: string; error?: string }> {
    if (password !== "admin123") return { success: false, error: "Invalid admin password" };

    const admins = this.sql.exec("SELECT * FROM users WHERE role = 'admin'").toArray();
    let admin = admins[0];
    if (!admin) {
      const id = crypto.randomUUID();
      this.sql.exec("INSERT INTO users (id, email, name, role) VALUES (?, 'admin@pandacart.com', 'Admin', 'admin')", id);
      admin = this.sql.exec("SELECT * FROM users WHERE id = ?", id).toArray()[0];
    }

    const token = crypto.randomUUID();
    const expiresAt = Math.floor(Date.now() / 1000) + 86400;
    this.sql.exec("INSERT INTO sessions (token, user_id, email, role, expires_at) VALUES (?, ?, ?, 'admin', ?)",
      token, admin!.id, "admin@pandacart.com", expiresAt);

    return { success: true, token };
  }

  async getSession(token: string): Promise<{ valid: boolean; user_id?: string; email?: string; role?: string; name?: string; profile_complete?: boolean; phone?: string; address?: string; landmark?: string }> {
    const sessions = this.sql.exec("SELECT * FROM sessions WHERE token = ? AND expires_at > ?", token, Math.floor(Date.now() / 1000)).toArray();
    const session = sessions[0];
    if (!session) return { valid: false };
    const users = this.sql.exec("SELECT * FROM users WHERE id = ?", session.user_id).toArray();
    const user = users[0];
    return {
      valid: true,
      user_id: session.user_id as string,
      email: session.email as string,
      role: session.role as string,
      name: user?.name as string,
      profile_complete: !!(user?.profile_complete),
      phone: user?.phone as string,
      address: user?.address as string,
      landmark: user?.landmark as string,
    };
  }

  async logout(token: string) {
    this.sql.exec("DELETE FROM sessions WHERE token = ?", token);
  }

  async getAllUsers() {
    return this.sql.exec("SELECT id, email, name, phone, address, landmark, role, profile_complete, created_at FROM users ORDER BY created_at DESC").toArray();
  }

  async getUserCount(): Promise<number> {
    const row = this.sql.exec("SELECT COUNT(*) as c FROM users").one();
    return (row?.c as number) || 0;
  }

  async updateProfile(userId: string, data: { name: string; phone: string; address: string; landmark: string }) {
    this.sql.exec(
      "UPDATE users SET name = ?, phone = ?, address = ?, landmark = ?, profile_complete = 1 WHERE id = ?",
      data.name, data.phone, data.address, data.landmark, userId
    );
  }

  async getProfile(userId: string) {
    const users = this.sql.exec("SELECT * FROM users WHERE id = ?", userId).toArray();
    return users[0] || null;
  }

  async makeAdmin(userId: string) {
    this.sql.exec("UPDATE users SET role = 'admin' WHERE id = ?", userId);
    // Update existing sessions for this user
    this.sql.exec("UPDATE sessions SET role = 'admin' WHERE user_id = ?", userId);
  }

  async removeAdmin(userId: string) {
    this.sql.exec("UPDATE users SET role = 'customer' WHERE id = ?", userId);
    this.sql.exec("UPDATE sessions SET role = 'customer' WHERE user_id = ?", userId);
  }
}

import { DurableObject } from "cloudflare:workers";

export class StoreDO extends DurableObject<Env> {
  sql = this.ctx.storage.sql;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS categories (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        icon TEXT,
        sort_order INTEGER DEFAULT 0
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        price REAL NOT NULL,
        unit TEXT DEFAULT 'pc',
        image_url TEXT,
        category_id TEXT,
        in_stock INTEGER DEFAULT 1,
        created_at INTEGER DEFAULT (unixepoch())
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS cart_items (
        user_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        quantity INTEGER DEFAULT 1,
        PRIMARY KEY (user_id, product_id)
      )
    `);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        items TEXT NOT NULL,
        total REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        customer_name TEXT,
        delivery_address TEXT,
        landmark TEXT,
        phone TEXT,
        payment_method TEXT DEFAULT 'cod',
        created_at INTEGER DEFAULT (unixepoch())
      )
    `);

    // Seed default categories if empty
    const count = this.sql.exec("SELECT COUNT(*) as c FROM categories").one();
    if ((count?.c as number) === 0) {
      this.seedData();
    }

    // Migrations for existing DBs
    for (const col of ["customer_name TEXT", "landmark TEXT", "payment_method TEXT DEFAULT 'cod'"]) {
      const colName = col.split(" ")[0];
      try { this.sql.exec(`SELECT ${colName} FROM orders LIMIT 1`); }
      catch { this.sql.exec(`ALTER TABLE orders ADD COLUMN ${col}`); }
    }
  }

  private seedData() {
    const categories = [
      { id: "fruits", name: "Fruits & Vegetables", icon: "\u{1F96C}" },
      { id: "dairy", name: "Dairy & Eggs", icon: "\u{1F95B}" },
      { id: "bakery", name: "Bakery", icon: "\u{1F35E}" },
      { id: "meat", name: "Meat & Seafood", icon: "\u{1F969}" },
      { id: "snacks", name: "Snacks & Beverages", icon: "\u{1F37F}" },
      { id: "pantry", name: "Pantry Staples", icon: "\u{1FAD8}" },
      { id: "frozen", name: "Frozen Foods", icon: "\u{1F9CA}" },
      { id: "household", name: "Household", icon: "\u{1F9F9}" },
    ];
    for (const c of categories) {
      this.sql.exec("INSERT INTO categories (id, name, icon, sort_order) VALUES (?, ?, ?, ?)", c.id, c.name, c.icon, categories.indexOf(c));
    }
  }

  // Products
  async getAllProducts() {
    return this.sql.exec("SELECT * FROM products ORDER BY created_at DESC").toArray();
  }

  async addCategory(data: { id: string; name: string; icon?: string }) {
    const sortOrder = (this.sql.exec("SELECT COUNT(*) as c FROM categories").one()?.c as number) || 0;
    this.sql.exec("INSERT INTO categories (id, name, icon, sort_order) VALUES (?, ?, ?, ?)", data.id, data.name, data.icon || "", sortOrder);
  }

  async toggleStock(productId: string, inStock: number) {
    this.sql.exec("UPDATE products SET in_stock = ? WHERE id = ?", inStock, productId);
  }

  async getCategories() {
    return this.sql.exec("SELECT * FROM categories ORDER BY sort_order").toArray();
  }

  async getProducts(categoryId?: string) {
    if (categoryId) {
      return this.sql.exec("SELECT * FROM products WHERE category_id = ? AND in_stock = 1 ORDER BY name", categoryId).toArray();
    }
    return this.sql.exec("SELECT * FROM products WHERE in_stock = 1 ORDER BY name").toArray();
  }

  async searchProducts(query: string) {
    return this.sql.exec("SELECT * FROM products WHERE in_stock = 1 AND (name LIKE ? OR description LIKE ?) ORDER BY name", `%${query}%`, `%${query}%`).toArray();
  }

  async getProduct(id: string) {
    return this.sql.exec("SELECT * FROM products WHERE id = ?", id).toArray()[0] || null;
  }

  // Cart
  async getCart(userId: string) {
    return this.sql.exec(`
      SELECT ci.*, p.name, p.price, p.unit, p.image_url, p.category_id
      FROM cart_items ci JOIN products p ON ci.product_id = p.id
      WHERE ci.user_id = ?
    `, userId).toArray();
  }

  async addToCart(userId: string, productId: string, quantity: number = 1) {
    this.sql.exec(`
      INSERT INTO cart_items (user_id, product_id, quantity)
      VALUES (?, ?, ?)
      ON CONFLICT(user_id, product_id) DO UPDATE SET quantity = quantity + ?
    `, userId, productId, quantity, quantity);
  }

  async updateCartItem(userId: string, productId: string, quantity: number) {
    if (quantity <= 0) {
      this.sql.exec("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", userId, productId);
    } else {
      this.sql.exec("UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?", quantity, userId, productId);
    }
  }

  async removeFromCart(userId: string, productId: string) {
    this.sql.exec("DELETE FROM cart_items WHERE user_id = ? AND product_id = ?", userId, productId);
  }

  async clearCart(userId: string) {
    this.sql.exec("DELETE FROM cart_items WHERE user_id = ?", userId);
  }

  async getCartCount(userId: string): Promise<number> {
    const row = this.sql.exec("SELECT COALESCE(SUM(quantity), 0) as count FROM cart_items WHERE user_id = ?", userId).one();

[70 more lines in file. Use offset=151 to continue.]
import { Pool } from "pg";
import { testimonials as fallbackTestimonials } from "@/data/testimonials";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL?.replace("sslmode=require", "sslmode=verify-full"),
});

export interface DBTestimonial {
  id: string;
  name: string;
  content: string;
  rating: number;
  is_active: boolean;
  sort_order: number;
}

/**
 * Returns testimonials strictly formatted for the frontend Component.
 * The frontend expects: { id, name, rating, review } (ignoring role, date, product)
 * So we will map content -> review.
 */
export async function getTestimonials() {
  try {
    const res = await pool.query(`
      SELECT id, name, content, rating
      FROM testimonials
      WHERE is_active = true
      ORDER BY sort_order ASC
    `);

    // Fallback if the database has no rows (we still want to show the hardcoded ones if no DB data exists)
    // OR we could just return what's in the DB. Wait, if the DB is empty but working, do we return empty?
    // Let's assume if the DB is empty, we show the fallback so the site is never blank.
    if (res.rows.length === 0) {
      return fallbackTestimonials;
    }

    return res.rows.map(row => ({
      id: row.id,
      name: row.name,
      rating: row.rating,
      review: row.content,
      role: "",
      date: "",
    }));
  } catch (err) {
    console.error("[getTestimonials] DB error:", err);
    return fallbackTestimonials;
  }
}

/**
 * Returns all testimonials for the Telegram CMS (including inactive).
 */
export async function getAdminTestimonials(): Promise<DBTestimonial[]> {
  try {
    const res = await pool.query(`
      SELECT id, name, content, rating, is_active, sort_order
      FROM testimonials
      ORDER BY sort_order ASC
    `);
    return res.rows;
  } catch (err) {
    console.error("[getAdminTestimonials] DB error:", err);
    return [];
  }
}

/**
 * Get a specific testimonial for editing
 */
export async function getTestimonialById(id: string): Promise<DBTestimonial | null> {
  try {
    const res = await pool.query(`
      SELECT id, name, content, rating, is_active, sort_order
      FROM testimonials
      WHERE id = $1
    `, [id]);
    return res.rows[0] || null;
  } catch (err) {
    console.error("[getTestimonialById] DB error:", err);
    return null;
  }
}

/**
 * Creates a new testimonial
 */
export async function createTestimonial(data: Omit<DBTestimonial, "id">) {
  try {
    await pool.query(`
      INSERT INTO testimonials (name, content, rating, is_active, sort_order)
      VALUES ($1, $2, $3, $4, $5)
    `, [data.name, data.content, data.rating, data.is_active, data.sort_order]);
    return true;
  } catch (err) {
    console.error("[createTestimonial] DB error:", err);
    return false;
  }
}

/**
 * Updates a testimonial
 */
export async function updateTestimonial(id: string, column: string, value: string | number | boolean) {
  const allowedColumns = ["name", "content", "rating", "is_active", "sort_order"];
  if (!allowedColumns.includes(column)) {
    throw new Error(`Invalid column: ${column}`);
  }
  
  try {
    await pool.query(`
      UPDATE testimonials
      SET ${column} = $1, updated_at = NOW()
      WHERE id = $2
    `, [value, id]);
    return true;
  } catch (err) {
    console.error("[updateTestimonial] DB error:", err);
    return false;
  }
}

/**
 * Deletes a testimonial
 */
export async function deleteTestimonial(id: string) {
  try {
    await pool.query(`
      DELETE FROM testimonials
      WHERE id = $1
    `, [id]);
    return true;
  } catch (err) {
    console.error("[deleteTestimonial] DB error:", err);
    return false;
  }
}
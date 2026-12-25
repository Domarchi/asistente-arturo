// Aplica en orden los archivos de supabase/migrations que todavía no se aplicaron.
// Uso: npm run migrar   (lee SUPABASE_DB_URL de .env.local; nunca imprime la clave)
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

for (const linea of readFileSync(".env.local", "utf8").split("\n")) {
  const m = linea.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
  if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const url = process.env.SUPABASE_DB_URL;
if (!url || url.includes("[")) {
  console.error("Falta SUPABASE_DB_URL en .env.local (o todavía tiene [YOUR-PASSWORD]).");
  process.exit(1);
}

const cliente = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
await cliente.connect();
await cliente.query("create table if not exists public._migraciones (nombre text primary key, aplicada_en timestamptz default now())");
await cliente.query("alter table public._migraciones enable row level security");
const { rows } = await cliente.query("select nombre from public._migraciones");
const hechas = new Set(rows.map((r) => r.nombre));

const dir = "supabase/migrations";
const pendientes = readdirSync(dir).filter((f) => f.endsWith(".sql") && !hechas.has(f)).sort();
if (!pendientes.length) console.log("La base ya está al día.");
for (const archivo of pendientes) {
  process.stdout.write(`Aplicando ${archivo}… `);
  try {
    await cliente.query("begin");
    await cliente.query(readFileSync(join(dir, archivo), "utf8"));
    await cliente.query("insert into public._migraciones (nombre) values ($1)", [archivo]);
    await cliente.query("commit");
    console.log("listo");
  } catch (e) {
    await cliente.query("rollback");
    console.log("ERROR");
    console.error(e.message);
    process.exitCode = 1;
    break;
  }
}
await cliente.end();

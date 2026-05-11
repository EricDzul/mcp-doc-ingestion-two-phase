import fs from "node:fs";
import path from "node:path";
import { bootstrapDatabase, type DB } from "../libs/database/src/index.js";

export function createTestDb(name: string): { db: DB; filePath: string } {
  const dir = path.resolve(process.cwd(), ".tmp-tests");
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, `${name}.db`);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }

  const db = bootstrapDatabase(filePath);
  return { db, filePath };
}

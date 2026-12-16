import "dotenv/config";
import { createDb } from "./client";

export const db = createDb();

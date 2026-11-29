import type { VercelRequest, VercelResponse } from "@vercel/node";
import { handleGraphRequest } from "./_board.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  return handleGraphRequest(req, res, "search-summary.json");
}

import { api, body } from "@/lib/api";
import { createGiftCard } from "@/lib/giftcards";

export async function POST(req: Request) {
  return api(req, { limit: ["giftcard", 8, 900] }, async () => {
    const g = await createGiftCard(await body(req));
    return { code: g.code, token: g.token, amountKes: g.amountKes };
  });
}

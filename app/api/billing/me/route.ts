import { authed, handle } from "@/lib/api";
import { firstGenerationFree, getPricing, listPacks, listPlans, recentLedger } from "@/lib/billing";
import { applyDailyFree, isFreeUser } from "@/lib/free-tier";

// Saldo, plan actual, planes/packs disponibles y precios de tokens (todo lo que necesita la UI).
export const GET = handle(async () => {
  const user = await authed();
  const [pricing, free] = await Promise.all([getPricing(), isFreeUser(user)]);
  const tokens = await applyDailyFree(user, pricing, free); // antes de leer el historial, para que aparezca
  // `free` = con límites del tier gratuito; una cuenta exenta por el administrador conserva el relleno diario pero no los límites.
  const [plans, packs, ledger, freeFirst] = await Promise.all([listPlans(), listPacks(), recentLedger(user.id, 30), firstGenerationFree(user)]);
  return Response.json({
    account: {
      email: user.email,
      role: user.role,
      tokens,
      free: free && !user.free_unlocked,
      freeUnlocked: !!user.free_unlocked,
      plan_id: user.plan_id,
      sub_status: user.sub_status,
      sub_period_end: user.sub_period_end,
      cancel_at_period_end: user.cancel_at_period_end,
      has_customer: !!user.stripe_customer_id,
      bypass: process.env.BILLING_BYPASS === "true",
      freeFirst,
    },
    plans,
    packs,
    pricing,
    ledger,
  });
});

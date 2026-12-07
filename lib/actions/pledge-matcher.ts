import { db } from "@/lib/db";
import {
    payments,
    pledges,
    pledgeTransactions,
    parametersTenantSeasons,
} from "@/lib/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";

function normalizeTurkish(value: string | null | undefined): string {
    if (!value) return "";
    return value
        .replace(/İ/g, "I")
        .replace(/I/g, "i")
        .replace(/ı/g, "i")
        .replace(/Ş/g, "s")
        .replace(/ş/g, "s")
        .replace(/Ğ/g, "g")
        .replace(/ğ/g, "g")
        .replace(/Ü/g, "u")
        .replace(/ü/g, "u")
        .replace(/Ö/g, "o")
        .replace(/ö/g, "o")
        .replace(/Ç/g, "c")
        .replace(/ç/g, "c")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}

function last10Digits(phone: string | null | undefined): string {
    if (!phone) return "";
    const digits = phone.replace(/\D/g, "");
    return digits.length >= 10 ? digits.slice(-10) : digits;
}

/**
 * Tamamlanmış (completed) kredi kartı / abonelik ödemelerini ilgili dönemdeki
 * Burs Taahhüdü (pledges) ile otomatik eşleştirir (idempotent).
 */
export async function autoMatchPaymentsToPledge(paymentIds: string[]): Promise<number> {
    if (!paymentIds || paymentIds.length === 0) return 0;

    let matchedCount = 0;

    try {
        const completedPayments = await db.query.payments.findMany({
            where: and(
                inArray(payments.id, paymentIds),
                eq(payments.status, "completed")
            ),
            with: {
                user: true,
                fund: true,
            },
        });

        if (completedPayments.length === 0) return 0;

        // Mevcut eşleşmeleri tek sorguda kontrol et (mükerrer koruması)
        const existingTx = await db
            .select({ paymentId: pledgeTransactions.paymentId })
            .from(pledgeTransactions)
            .where(inArray(pledgeTransactions.paymentId, completedPayments.map((p) => p.id)));

        const alreadyMatchedIds = new Set(existingTx.map((t) => t.paymentId).filter(Boolean));

        // Tenant bazlı dönem ve taahhüt önbelleği
        const seasonsCache = new Map<string, (typeof parametersTenantSeasons.$inferSelect)[]>();
        const pledgesCache = new Map<string, (typeof pledges.$inferSelect)[]>();
        const touchedPledgeIds = new Map<string, { targetStudentCount: number; costPerStudent: number }>();

        for (const payment of completedPayments) {
            try {
                if (alreadyMatchedIds.has(payment.id)) continue;
                if (!payment.amount || payment.amount <= 10) continue;
                if (!payment.fund || !payment.user) continue;
                if (normalizeTurkish(payment.fund.title).includes("test")) continue;

                const tenantId = payment.tenantId;

                // 1. Dönemleri getir ve fon dönemini çöz
                let tenantSeasons = seasonsCache.get(tenantId);
                if (!tenantSeasons) {
                    tenantSeasons = await db.query.parametersTenantSeasons.findMany({
                        where: eq(parametersTenantSeasons.tenantId, tenantId),
                    });
                    seasonsCache.set(tenantId, tenantSeasons);
                }

                const fundPeriod = payment.fund.period;
                const matchedSeason =
                    tenantSeasons.find((s) => s.id === fundPeriod || s.period === fundPeriod) ||
                    tenantSeasons.find((s) => s.isDefault);

                if (!matchedSeason) continue;

                // 2. O döneme ait taahhütleri getir
                const cacheKey = `${tenantId}:${matchedSeason.id}`;
                let periodPledges = pledgesCache.get(cacheKey);
                if (!periodPledges) {
                    periodPledges = await db.query.pledges.findMany({
                        where: and(
                            eq(pledges.tenantId, tenantId),
                            eq(pledges.periodId, matchedSeason.id)
                        ),
                    });
                    pledgesCache.set(cacheKey, periodPledges);
                }

                if (periodPledges.length === 0) continue;

                // 3. Kullanıcıyı (email -> telefon son 10 hane -> normalize ad) taahhütle eşleştir
                const uEmail = (payment.user.email || "").trim().toLowerCase();
                const uPhone = last10Digits(payment.user.phoneNumber);
                const uName = normalizeTurkish(payment.user.fullName);

                const matchedPledge =
                    periodPledges.find(
                        (pl) => uEmail && pl.email && pl.email.trim().toLowerCase() === uEmail
                    ) ||
                    periodPledges.find(
                        (pl) => uPhone && last10Digits(pl.phone) === uPhone
                    ) ||
                    periodPledges.find(
                        (pl) => uName && normalizeTurkish(pl.fullName) === uName
                    );

                if (!matchedPledge) continue;

                // 4. pledge_transactions kaydını ekle
                await db.insert(pledgeTransactions).values({
                    pledgeId: matchedPledge.id,
                    paymentId: payment.id,
                    allocatedAmount: payment.amount,
                });

                alreadyMatchedIds.add(payment.id);
                matchedCount++;

                const costPerStudent =
                    (matchedSeason.defaultFundAmount || 5000) *
                    (matchedSeason.defaultFundDuration || 10);
                touchedPledgeIds.set(matchedPledge.id, {
                    targetStudentCount: matchedPledge.targetStudentCount,
                    costPerStudent,
                });
            } catch (innerErr) {
                console.error(`[autoMatchPaymentsToPledge] Payment ${payment.id} eşleştirme hatası:`, innerErr);
            }
        }

        // 5. Etkilenen taahhütlerin status (fulfilled / pending) durumunu güncelle
        for (const [pledgeId, info] of touchedPledgeIds.entries()) {
            try {
                const sumRes = await db
                    .select({
                        total: sql<number>`COALESCE(SUM(${pledgeTransactions.allocatedAmount}), 0)::int`,
                    })
                    .from(pledgeTransactions)
                    .where(eq(pledgeTransactions.pledgeId, pledgeId));

                const totalAllocated = sumRes[0]?.total || 0;
                const targetAmount = info.targetStudentCount * info.costPerStudent;
                const newStatus = totalAllocated >= targetAmount ? "fulfilled" : "pending";

                await db
                    .update(pledges)
                    .set({ status: newStatus, updatedAt: new Date() })
                    .where(eq(pledges.id, pledgeId));
            } catch (statusErr) {
                console.error(`[autoMatchPaymentsToPledge] Pledge ${pledgeId} status güncelleme hatası:`, statusErr);
            }
        }
    } catch (err) {
        console.error("[autoMatchPaymentsToPledge] Genel hata:", err);
    }

    return matchedCount;
}


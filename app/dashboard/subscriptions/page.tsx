import { db } from "@/lib/db";
import { payments, fundSelections, subscriptionChargeLogs } from "@/lib/db/schema";
import { and, desc, eq, inArray } from "drizzle-orm";
import { getCurrentTenant } from "@/lib/data/tenant";
import { redirect } from "next/navigation";
import SubscriptionList, { PendingSubscriptionItem, HistoryChargeItem } from "./subscription-list";
import { Metadata } from "next";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata: Metadata = {
    title: "Kredi Kartı Abonelikleri (Aylık Otomatik Çekim)",
};

export default async function SubscriptionsPage() {
    const tenantData = await getCurrentTenant();
    if (!tenantData || (!['admin', 'superadmin'].includes(tenantData.userRole) && !tenantData.isSuperAdmin)) {
        redirect("/unauthorized");
    }

    // 1. Fetch all pending subscription payments for current tenant
    const pendingPayments = await db.query.payments.findMany({
        where: and(
            eq(payments.tenantId, tenantData.tenantId),
            eq(payments.status, 'pending'),
            eq(payments.paymentMethod, 'subscription')
        ),
        with: {
            fund: {
                with: {
                    selections: {
                        where: eq(fundSelections.isActive, true),
                        with: {
                            application: {
                                with: { user: true }
                            }
                        }
                    }
                }
            },
            user: true
        }
    });

    // Group pending payments for Tab 1 ("Kredi Kartı Çekim")
    const groupedSubscriptionsMap = new Map<string, PendingSubscriptionItem>();

    pendingPayments.forEach(p => {
        const sponsorName = p.user?.fullName || 'Bilinmeyen Bursveren';
        const isArdaErel = sponsorName.toLowerCase().includes('arda erel');

        let groupKey = p.id; // Default to no grouping for exceptions

        if (!isArdaErel) {
            const dateStr = p.paymentDate
                ? `${p.paymentDate.getFullYear()}-${String(p.paymentDate.getMonth() + 1).padStart(2, '0')}`
                : 'unknown';
            groupKey = `${p.userId || 'nouser'}-${p.fundId}-${dateStr}`;
        }

        if (!groupedSubscriptionsMap.has(groupKey)) {
            let studentDisplayName = "Öğrenci Seçimi Bekleniyor";
            if (p.fund?.selections && p.fund.selections.length > 0) {
                if (p.fund.selections.length === 1) {
                    studentDisplayName = p.fund.selections[0].application?.user?.fullName || "Bursiyer (Gizli)";
                } else {
                    studentDisplayName = `${p.fund.selections.length} Öğrenci`;
                }
            }

            groupedSubscriptionsMap.set(groupKey, {
                id: p.id,
                fundName: p.fund?.title || 'Bilinmeyen Fon',
                studentName: studentDisplayName,
                sponsorName: sponsorName,
                amount: p.amount || 0,
                dueDate: p.paymentDate ? p.paymentDate.toISOString() : p.createdAt.toISOString(),
                status: p.status,
                userId: p.userId || 'Bilinmiyor',
            });
        } else {
            const existing = groupedSubscriptionsMap.get(groupKey)!;
            existing.amount += (p.amount || 0);
            existing.id += `,${p.id}`;
        }
    });

    const pendingSubscriptions = Array.from(groupedSubscriptionsMap.values());

    // 2. Fetch historical completed & failed card/subscription payments for Tab 2 ("Geçmiş Çekimler")
    const historicalPayments = await db.query.payments.findMany({
        where: and(
            eq(payments.tenantId, tenantData.tenantId),
            inArray(payments.paymentMethod, ['subscription', 'credit_card']),
            inArray(payments.status, ['completed', 'failed'])
        ),
        with: {
            fund: true,
            user: true,
        },
        orderBy: [desc(payments.paymentDate), desc(payments.createdAt)],
    });

    const historyItems: HistoryChargeItem[] = historicalPayments.map((p) => ({
        id: `pay-${p.id}`,
        sponsorName: p.user?.fullName || 'Bilinmeyen Bursveren',
        fundName: p.fund?.title || 'Bilinmeyen Fon',
        amount: p.amount || 0,
        dueDate: p.paymentDate ? p.paymentDate.toISOString() : p.createdAt.toISOString(),
        attemptedAt: p.createdAt.toISOString(),
        status: p.status === 'completed' ? 'completed' : 'failed',
        paymentMethod: p.paymentMethod || 'subscription',
        details: p.notes || (p.status === 'completed' ? 'Kredi kartı çekimi başarılı.' : 'Kredi kartı çekimi başarısız.'),
        userId: p.userId || 'Bilinmiyor',
        source: 'payment',
    }));

    // 3. Fetch logged failed Moka charge attempts (where original payment stayed pending for retry)
    try {
        const failedLogs = await db.query.subscriptionChargeLogs.findMany({
            where: and(
                eq(subscriptionChargeLogs.tenantId, tenantData.tenantId),
                eq(subscriptionChargeLogs.status, 'failed')
            ),
            with: {
                fund: true,
                user: true,
            },
            orderBy: [desc(subscriptionChargeLogs.createdAt)],
        });

        for (const log of failedLogs) {
            historyItems.push({
                id: `log-${log.id}`,
                sponsorName: log.user?.fullName || 'Bilinmeyen Bursveren',
                fundName: log.fund?.title || 'Bilinmeyen Fon',
                amount: log.amount || 0,
                dueDate: log.paymentDate ? log.paymentDate.toISOString() : log.createdAt.toISOString(),
                attemptedAt: log.createdAt.toISOString(),
                status: 'failed',
                paymentMethod: 'subscription',
                details: log.errorMessage || 'Moka/Banka çekimi reddetti.',
                userId: log.userId || 'Bilinmiyor',
                source: 'attempt_log',
            });
        }
    } catch (err) {
        console.error("subscription_charge_logs fetch error:", err);
    }

    // Sort history newest first (by payment/due date, then by attempt time)
    historyItems.sort((a, b) => {
        const dateDiff = new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
        if (dateDiff !== 0) return dateDiff;
        return new Date(b.attemptedAt).getTime() - new Date(a.attemptedAt).getTime();
    });

    return (
        <div className="flex flex-col gap-6 p-6 max-w-[1280px] mx-auto w-full">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Kredi Kartı Abonelikleri</h1>
                <p className="text-sm text-gray-500 mt-1">
                    Kredi kartı otomatik tahsilat (Aylık Abonelik) bekleyen taksitlerini çekebilir ve geçmiş başarılı/başarısız çekimleri kontrol edebilirsiniz.
                </p>
            </div>

            <SubscriptionList
                initialPending={pendingSubscriptions}
                initialHistory={historyItems}
            />
        </div>
    );
}

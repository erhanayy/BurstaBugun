"use server";

import { db } from "@/lib/db";
import { applications, funds, fundSelections, fundContributors, payments, parametersTenantSeasons } from "@/lib/db/schema";
import { getCurrentTenant } from "@/lib/data/tenant";
import { eq, and, inArray, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { createNotification } from "@/lib/actions/notification";
import { getSystemParameter } from "@/lib/actions/parameters";

export async function getSponsorFunds() {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return [];

    if (tenantData.userRole === 'admin' || tenantData.isSuperAdmin) {
        return await db.query.funds.findMany({
            where: eq(funds.tenantId, tenantData.tenantId),
            with: {
                owner: true,
                contributors: true,
                selections: { where: eq(fundSelections.isActive, true) },
                invitations: true
            },
            orderBy: (funds, { desc }) => [desc(funds.createdAt)],
        });
    }

    const ownedFunds = await db.query.funds.findMany({
        where: eq(funds.ownerId, tenantData.userId),
        with: {
            owner: true,
            contributors: true,
            selections: { where: eq(fundSelections.isActive, true) },
            invitations: true
        },
        orderBy: (funds, { desc }) => [desc(funds.createdAt)],
    });

    const contributed = await db.query.fundContributors.findMany({
        where: eq(fundContributors.userId, tenantData.userId),
        with: {
            fund: {
                with: {
                    owner: true,
                    contributors: true,
                    selections: { where: eq(fundSelections.isActive, true) },
                    invitations: true
                }
            }
        }
    });

    const fundsMap = new Map();
    ownedFunds.forEach(f => fundsMap.set(f.id, f));
    contributed.forEach(c => fundsMap.set(c.fund.id, c.fund));

    return Array.from(fundsMap.values())
        .filter(f => f.isActive !== false)
        .sort((a, b) => {
            const dateA = a.createdAt ? a.createdAt.getTime() : 0;
            const dateB = b.createdAt ? b.createdAt.getTime() : 0;
            return dateB - dateA;
        });
}

export async function getApplicationPool(fundPeriod?: string | null) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return [];

    if (tenantData.userRole !== 'admin' && !tenantData.isSuperAdmin) {
        const myFunds = await getSponsorFunds();
        if (myFunds.length === 0) return [];
    }

    const conditions = [
        eq(applications.tenantId, tenantData.tenantId),
        eq(applications.status, 'in_pool'),
        eq(applications.isActive, true)
    ];

    if (fundPeriod && fundPeriod !== "none") {
        conditions.push(eq(applications.period, fundPeriod));
    }

    return await db.query.applications.findMany({
        where: and(...conditions),
        with: {
            fund: true,
            user: true,
            form: true,
        },
        orderBy: (applications, { desc }) => [desc(applications.createdAt)],
    });
}



export async function getStudentsAllocationsStats(userIds: string[], targetPeriod?: string | null) {
    if (userIds.length === 0) return {};

    const tenantData = await getCurrentTenant();

    let targetPeriods: string[] = [];
    if (targetPeriod && targetPeriod !== "none" && tenantData) {
        targetPeriods.push(targetPeriod);
        const matchedSeason = await db.query.parametersTenantSeasons.findFirst({
            where: and(
                eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
                or(
                    eq(parametersTenantSeasons.id, targetPeriod),
                    eq(parametersTenantSeasons.period, targetPeriod)
                )
            )
        });
        if (matchedSeason) {
            targetPeriods.push(matchedSeason.id);
            targetPeriods.push(matchedSeason.period);
        }
        targetPeriods = Array.from(new Set(targetPeriods));
    }

    const apps = await db.query.applications.findMany({
        where: inArray(applications.userId, userIds),
        with: {
            selections: {
                where: eq(fundSelections.isActive, true),
                with: {
                    fund: true
                }
            }
        }
    });

    const stats: Record<string, number> = {};
    for (const uid of userIds) {
        stats[uid] = 0;
    }

    apps.forEach(app => {
        if (app.selections && app.selections.length > 0) {
            app.selections.forEach((fs: any) => {
                if (targetPeriods.length > 0) {
                    const fundPeriodVal = fs.fund?.period;
                    const appPeriodVal = app.period;
                    const matchesPeriod = 
                        (fundPeriodVal && targetPeriods.includes(fundPeriodVal)) ||
                        (appPeriodVal && targetPeriods.includes(appPeriodVal));

                    if (!matchesPeriod) {
                        return;
                    }
                }
                stats[app.userId] += (fs.amount || 0);
            });
        }
    });

    return stats;
}

export async function selectBursiyer(applicationId: string, fundId: string) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) throw new Error("Oturum bulunamadı");

    const fundObj = await db.query.funds.findFirst({
        where: eq(funds.id, fundId)
    });
    if (!fundObj) throw new Error("Fon bulunamadı.");

    // Check Global Quota
    if (fundObj.period) {
        const activeSeason = await db.query.parametersTenantSeasons.findFirst({
            where: and(
                eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
                eq(parametersTenantSeasons.period, fundObj.period)
            )
        });

        if (activeSeason && activeSeason.globalStudentQuota) {
            // Count total students assigned in this period
            // Instead of join, we can just get all funds for this period and count selections
            const periodFunds = await db.query.funds.findMany({
                where: and(
                    eq(funds.tenantId, tenantData.tenantId),
                    eq(funds.period, fundObj.period)
                ),
                columns: { id: true }
            });
            const periodFundIds = periodFunds.map(f => f.id);
            
            if (periodFundIds.length > 0) {
                const totalSelections = await db.query.fundSelections.findMany({
                    where: and(
                        inArray(fundSelections.fundId, periodFundIds),
                        eq(fundSelections.isActive, true)
                    )
                });
                
                if (totalSelections.length >= activeSeason.globalStudentQuota) {
                    throw new Error(`Kontenjan Dolu! Bu dönem için vakfın belirlediği maksimum öğrenci kapasitesine (${activeSeason.globalStudentQuota} kişi) ulaşıldığı için yeni bir öğrenci fonlara atanamaz.`);
                }
            }
        }
    }

    // Check capacity
    const currentSelections = await db.query.fundSelections.findMany({
        where: and(
            eq(fundSelections.fundId, fundId),
            eq(fundSelections.isActive, true)
        )
    });

    if (fundObj.targetStudentCount !== null && currentSelections.length >= fundObj.targetStudentCount) {
        throw new Error(`Bu fon tamamen dolmuştur! Belirlenen kapasite (${fundObj.targetStudentCount} kişi) aşılmış olduğu için havuza yeni kişi seçemezsiniz.`);
    }

    const existingSelection = await db.query.fundSelections.findFirst({
        where: and(
            eq(fundSelections.applicationId, applicationId),
            eq(fundSelections.fundId, fundId),
            eq(fundSelections.isActive, true)
        )
    });

    if (existingSelection) {
        throw new Error("Bu başvuruyu zaten seçtiniz.");
    }

    const appObj = await db.query.applications.findFirst({
        where: eq(applications.id, applicationId)
    });

    if (!appObj) throw new Error("Başvuru bulunamadı.");
    if (!appObj.isActive) throw new Error("Pasif durumdaki bir başvuru fona seçilemez.");

    // MAX LIMIT CHECK
    let targetPeriods: string[] = [];
    if (fundObj.period && fundObj.period !== "none") {
        targetPeriods.push(fundObj.period);
        const matchedSeason = await db.query.parametersTenantSeasons.findFirst({
            where: and(
                eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
                or(
                    eq(parametersTenantSeasons.id, fundObj.period),
                    eq(parametersTenantSeasons.period, fundObj.period)
                )
            )
        });
        if (matchedSeason) {
            targetPeriods.push(matchedSeason.id);
            targetPeriods.push(matchedSeason.period);
        }
        targetPeriods = Array.from(new Set(targetPeriods));
    }

    const studentUserApps = await db.query.applications.findMany({
        where: eq(applications.userId, appObj.userId),
        with: {
            selections: {
                where: eq(fundSelections.isActive, true),
                with: {
                    fund: true
                }
            }
        }
    });
    let currentTotalAllocated = 0;
    studentUserApps.forEach(a => {
        if (a.selections) {
            a.selections.forEach((s: any) => {
                if (targetPeriods.length > 0) {
                    const fundPeriodVal = s.fund?.period;
                    const appPeriodVal = a.period;
                    const matchesPeriod = 
                        (fundPeriodVal && targetPeriods.includes(fundPeriodVal)) ||
                        (appPeriodVal && targetPeriods.includes(appPeriodVal));

                    if (!matchesPeriod) {
                        return;
                    }
                }
                currentTotalAllocated += (s.amount || 0);
            });
        }
    });

    const maxLimitParam = await getSystemParameter("MAX_MONTHLY_LIMIT", "5000");
    const dynamicMaxLimit = parseFloat(maxLimitParam) || 5000;

    const amountToAdd = fundObj.monthlyLimit || 0;
    if (currentTotalAllocated + amountToAdd > dynamicMaxLimit) {
        throw new Error(`Bu adayın halihazırda ${currentTotalAllocated} TL aylık burs tahsisatı bulunmaktadır. Bu fona dahil edilmesi durumunda sistemin belirlediği "Öğrenci Başına Maksimum Aylık Limit" (${dynamicMaxLimit} TL) aşılacaktır.`);
    }

    await db.insert(fundSelections).values({
        fundId: fundId,
        applicationId: applicationId,
        amount: amountToAdd,
        paymentType: 'one_time',
        sponsorId: tenantData.userId
    });

    // Update application status
    await db.update(applications)
        .set({ status: 'selected', fundId: fundId })
        .where(eq(applications.id, applicationId));

    // Calculate duration strictly
    let finalDuration = fundObj.durationMonths;
    if (!finalDuration && fundObj.startDate && fundObj.endDate) {
        // Fallback calculation manually or just rely on months
        const m1 = fundObj.startDate.getFullYear() * 12 + fundObj.startDate.getMonth();
        const m2 = fundObj.endDate.getFullYear() * 12 + fundObj.endDate.getMonth();
        finalDuration = Math.max(1, m2 - m1);
    }

    // Generate Payment Orders automatically
    if (finalDuration && finalDuration > 0 && fundObj.startDate) {
        const paymentRecords = [];
        const monthlyAmount = fundObj.monthlyLimit || 0;

        for (let i = 0; i < finalDuration; i++) {
            const currentPayDate = new Date(fundObj.startDate);
            
            if (i === 0) {
                // İlk taksit: hemen fon başlangıç günü
                // Tarihi değiştirmiyoruz, fundObj.startDate kalıyor.
            } else {
                // 2. ve sonraki taksitler: takip eden ayların ilk günü
                currentPayDate.setMonth(currentPayDate.getMonth() + i);
                currentPayDate.setDate(1);
            }

            const pMonth = currentPayDate.getMonth() + 1;
            const pYear = currentPayDate.getFullYear();

            paymentRecords.push({
                tenantId: tenantData.tenantId,
                fundId,
                applicationId,
                userId: fundObj.ownerId, // Eklendi: Hangi kullanıcının (Sponsorun) ödemesi olduğu bilgisi
                amount: monthlyAmount,
                status: 'pending' as const,
                paymentDate: currentPayDate, // Scheduled date
                notes: `${pMonth}/${pYear} Dönemi Ödemesi`, // Note for timeline alignment!
            });
        }

        if (paymentRecords.length > 0) {
            await db.insert(payments).values(paymentRecords);
        }
    }

    /* ÖDEME ÖNCESİ BİLDİRİM GİTMESİN DİYE İPTAL EDİLDİ
    if (appObj) {
        await createNotification(
            tenantData.tenantId,
            [appObj.userId],
            'application',
            'Tebrikler! Bursa Seçildiniz 🎉',
            `Başvurunuz onaylandı ve bir burs fonuna atandınız. Gelecek aylar için ödeme takviminiz oluşturuldu.`
        );
    }
    */

    revalidatePath("/dashboard/pool");
    revalidatePath("/dashboard/applications");
    revalidatePath("/dashboard/payments/upcoming");
}

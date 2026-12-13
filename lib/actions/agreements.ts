"use server";

import { db } from "@/lib/db";
import { contracts, userContracts } from "@/lib/db/schema";
import { eq, and, or, isNull, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentTenant } from "@/lib/data/tenant";

/**
 * Her sözleşme tipi için önce ilgili tenant'a özel aktif sözleşmeyi,
 * yoksa tenantId IS NULL olan genel varsayılan sözleşmeyi seçer.
 */
function pickEffectiveContractsPerType<T extends { type: string; tenantId?: string | null; createdAt?: Date | string }>(
    rows: T[],
    tenantId?: string | null
): T[] {
    const byType = new Map<string, T>();

    // Önce tenant'a özel kayıtları yerleştir (en yeni olanı kazanır)
    if (tenantId) {
        for (const row of rows) {
            if (row.tenantId === tenantId && !byType.has(row.type)) {
                byType.set(row.type, row);
            }
        }
    }

    // Tenant'a özel kaydı olmayan tipler için genel (tenantId === null) varsayılanı kullan
    for (const row of rows) {
        if ((row.tenantId === null || row.tenantId === undefined) && !byType.has(row.type)) {
            byType.set(row.type, row);
        }
    }

    return Array.from(byType.values());
}

export async function getMissingContracts(userId: string) {
    const tenantData = await getCurrentTenant();
    const tenantId = tenantData?.tenantId || null;

    // Tüm aktif (güncel versiyon) zorunlu portal sözleşmeleri
    // NOT: PROPERTY_FUND_AGREEMENT (Ev Fonu Katılım Sözleşmesi) yalnızca fona katılım anında imzalanır;
    // normal ilk portal girişini (ContractEnforcer) ASLA kilitlemez.
    const activeContractsList = await db.query.contracts.findMany({
        where: tenantId
            ? and(
                  eq(contracts.isActive, true),
                  or(eq(contracts.tenantId, tenantId), isNull(contracts.tenantId))
              )
            : and(eq(contracts.isActive, true), isNull(contracts.tenantId)),
        orderBy: [desc(contracts.createdAt)],
    });

    const effectiveContracts = pickEffectiveContractsPerType(activeContractsList, tenantId);

    const portalMandatoryContracts = effectiveContracts.filter(
        (c) =>
            c.type !== "PROPERTY_FUND_AGREEMENT" &&
            c.type !== "WEB_KVKK" &&
            c.type !== "WEB_DONATION_AGREEMENT"
    );

    if (portalMandatoryContracts.length === 0) return [];

    const signedList = await db.query.userContracts.findMany({
        where: eq(userContracts.userId, userId),
    });

    const signedContractIds = new Set(signedList.map((s) => s.contractId));

    // Sign edilmemiş olanları döndür
    return portalMandatoryContracts.filter((c) => !signedContractIds.has(c.id));
}

export async function getActivePropertyFundContract(explicitTenantId?: string | null) {
    const tenantId = explicitTenantId ?? (await getCurrentTenant())?.tenantId ?? null;

    const candidates = await db.query.contracts.findMany({
        where: tenantId
            ? and(
                  eq(contracts.type, "PROPERTY_FUND_AGREEMENT"),
                  eq(contracts.isActive, true),
                  or(eq(contracts.tenantId, tenantId), isNull(contracts.tenantId))
              )
            : and(
                  eq(contracts.type, "PROPERTY_FUND_AGREEMENT"),
                  eq(contracts.isActive, true),
                  isNull(contracts.tenantId)
              ),
        orderBy: [desc(contracts.createdAt)],
    });

    const effective = pickEffectiveContractsPerType(candidates, tenantId);
    return effective[0] || null;
}

export async function signContract(userId: string, contractId: string) {
    if (!userId || !contractId) throw new Error("Eksik bilgi!");

    await db.insert(userContracts).values({
        userId,
        contractId,
        acceptedAt: new Date(),
    });

    revalidatePath("/dashboard");
    return true;
}

export async function getAdminContracts() {
    const tenantData = await getCurrentTenant();
    const tenantId = tenantData?.tenantId || null;

    return await db.query.contracts.findMany({
        where: tenantId
            ? or(eq(contracts.tenantId, tenantId), isNull(contracts.tenantId))
            : isNull(contracts.tenantId),
        orderBy: [desc(contracts.createdAt)],
    });
}

export async function createContractVersion(data: {
    title: string;
    type: any;
    version: string;
    content: string;
}) {
    const tenantData = await getCurrentTenant();
    if (!tenantData || (tenantData.userRole !== "admin" && !tenantData.isSuperAdmin)) {
        throw new Error("Bu işlem için yönetici yetkisi gereklidir.");
    }

    // Yalnızca aktif vakfın (tenant) aynı tipteki eski sözleşmelerini deaktif et;
    // genel varsayılan (tenantId IS NULL) veya başka vakıfların sözleşmelerine dokunma!
    await db
        .update(contracts)
        .set({ isActive: false })
        .where(
            and(
                eq(contracts.type, data.type),
                eq(contracts.tenantId, tenantData.tenantId)
            )
        );

    // Yeni versiyonu aktif vakıf (tenantId) için ekle
    await db.insert(contracts).values({
        tenantId: tenantData.tenantId,
        type: data.type,
        title: data.title,
        version: data.version,
        content: data.content,
        isActive: true,
    });

    revalidatePath("/dashboard/admin/agreements");
    revalidatePath("/dashboard/property-funds");
    return true;
}

export async function getSignedContracts(userId: string) {
    // Get all userContracts for this user, joined with contracts table
    const result = await db
        .select({
            id: contracts.id,
            type: contracts.type,
            version: contracts.version,
            title: contracts.title,
            content: contracts.content,
            acceptedAt: userContracts.acceptedAt,
        })
        .from(userContracts)
        .innerJoin(contracts, eq(userContracts.contractId, contracts.id))
        .where(eq(userContracts.userId, userId))
        .orderBy(desc(userContracts.acceptedAt));

    return result;
}

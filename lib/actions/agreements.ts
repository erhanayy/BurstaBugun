"use server";

import { db } from "@/lib/db";
import { contracts, userContracts } from "@/lib/db/schema";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";

export async function getMissingContracts(userId: string) {
    // Tüm aktif (güncel versiyon) zorunlu portal sözleşmeleri
    // NOT: PROPERTY_FUND_AGREEMENT (Ev Fonu Katılım Sözleşmesi) yalnızca fona katılım anında imzalanır;
    // normal portal girişini (ContractEnforcer) kilitlemez.
    const activeContractsList = await db.query.contracts.findMany({
        where: eq(contracts.isActive, true)
    });

    const portalMandatoryContracts = activeContractsList.filter(
        c => c.type !== 'PROPERTY_FUND_AGREEMENT' && c.type !== 'WEB_KVKK' && c.type !== 'WEB_DONATION_AGREEMENT'
    );

    if (portalMandatoryContracts.length === 0) return [];

    const signedList = await db.query.userContracts.findMany({
        where: eq(userContracts.userId, userId)
    });

    const signedContractIds = new Set(signedList.map(s => s.contractId));

    // Sign edilmemiş olanları döndür
    return portalMandatoryContracts.filter(c => !signedContractIds.has(c.id));
}

export async function getActivePropertyFundContract() {
    return await db.query.contracts.findFirst({
        where: and(
            eq(contracts.type, 'PROPERTY_FUND_AGREEMENT'),
            eq(contracts.isActive, true)
        ),
        orderBy: (c, { desc }) => [desc(c.createdAt)],
    });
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
    return await db.query.contracts.findMany({
        orderBy: (contracts, { desc }) => [desc(contracts.createdAt)]
    });
}

export async function createContractVersion(data: { title: string, type: any, version: string, content: string }) {
    // Aynı tipteki eski sözleşmeleri deaktif et
    await db.update(contracts)
        .set({ isActive: false })
        .where(eq(contracts.type, data.type));

    // Yenisini ekle
    await db.insert(contracts).values({
        type: data.type,
        title: data.title,
        version: data.version,
        content: data.content,
        isActive: true,
    });

    revalidatePath("/dashboard/admin/agreements");
    return true;
}

export async function getSignedContracts(userId: string) {
    const { desc } = await import("drizzle-orm");
    // Get all userContracts for this user, joined with contracts table
    const result = await db.select({
        id: contracts.id,
        type: contracts.type,
        version: contracts.version,
        title: contracts.title,
        content: contracts.content,
        acceptedAt: userContracts.acceptedAt
    }).from(userContracts)
        .innerJoin(contracts, eq(userContracts.contractId, contracts.id))
        .where(eq(userContracts.userId, userId))
        .orderBy(desc(userContracts.acceptedAt));

    return result;
}

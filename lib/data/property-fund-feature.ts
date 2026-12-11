import { db } from "@/lib/db";
import { systemParameters } from "@/lib/db/schema";
import { and, eq } from "drizzle-orm";

export const PROPERTY_FUNDS_FEATURE_KEY = "ENABLE_PROPERTY_FUNDS";

/**
 * Multi-tenant modül anahtarı:
 * İlgili vakıf (tenant) için Sürdürülebilir Ev Fonları modülünün aktif olup olmadığını döner.
 */
export async function isPropertyFundsEnabled(tenantId?: string | null): Promise<boolean> {
    if (!tenantId) return false;
    try {
        const param = await db.query.systemParameters.findFirst({
            where: and(
                eq(systemParameters.tenantId, tenantId),
                eq(systemParameters.key, PROPERTY_FUNDS_FEATURE_KEY)
            ),
        });
        return param?.value === "true";
    } catch (err) {
        console.error("[isPropertyFundsEnabled] error:", err);
        return false;
    }
}


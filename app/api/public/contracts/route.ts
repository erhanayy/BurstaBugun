import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { contracts } from '@/lib/db/schema';
import { eq, and, inArray, or, isNull, desc } from 'drizzle-orm';

export async function GET(req: Request) {
    try {
        const url = new URL(req.url);
        const typesParam = url.searchParams.get('types');
        const tenantId = url.searchParams.get('tenantId') || process.env.NEXT_PUBLIC_TENANT_ID || null;

        const conditions: any[] = [eq(contracts.isActive, true)];

        if (tenantId) {
            conditions.push(or(eq(contracts.tenantId, tenantId), isNull(contracts.tenantId)));
        } else {
            conditions.push(isNull(contracts.tenantId));
        }

        if (typesParam) {
            const types = typesParam.split(',');
            conditions.push(inArray(contracts.type, types as any));
        }

        const activeContracts = await db.query.contracts.findMany({
            where: and(...conditions),
            orderBy: [desc(contracts.createdAt)],
        });

        // Tenant-first resolution per contract type, with global (tenantId === null) fallback
        const latestContracts: Record<string, any> = {};
        if (tenantId) {
            for (const contract of activeContracts) {
                if (contract.tenantId === tenantId && !latestContracts[contract.type]) {
                    latestContracts[contract.type] = contract;
                }
            }
        }
        for (const contract of activeContracts) {
            if (contract.tenantId === null && !latestContracts[contract.type]) {
                latestContracts[contract.type] = contract;
            }
        }

        return NextResponse.json({ success: true, data: Object.values(latestContracts) });
    } catch (error: any) {
        console.error('Error fetching public contracts:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

import { notFound, redirect } from "next/navigation";
import { getCurrentTenant } from "@/lib/data/tenant";
import { isPropertyFundsEnabled } from "@/lib/data/property-fund-feature";
import { getPropertyFundDetailData } from "@/lib/actions/property-funds";
import { PropertyFundDetailClient } from "./property-fund-detail-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PropertyFundDetailPage({
    params,
}: {
    params: Promise<{ id: string }>;
}) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) redirect("/login");

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) redirect("/dashboard/home");

    const { id } = await params;
    const data = await getPropertyFundDetailData(id);

    if (!data) {
        notFound();
    }

    return <PropertyFundDetailClient data={data} />;
}


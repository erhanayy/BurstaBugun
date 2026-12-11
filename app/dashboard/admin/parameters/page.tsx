import { getCurrentTenant } from "@/lib/data/tenant";
import { RedirectToLogin } from "@/components/redirect-to-login";
import { getAllSystemParameters, getSystemParameter } from "@/lib/actions/parameters";
import { ParametersForm } from "./parameters-form";
import { SeasonsManager } from "./seasons-manager";
import { Settings2 } from "lucide-react";
import { db } from "@/lib/db";
import { eq, like } from "drizzle-orm";
import { parametersTenantSeasons, parameters } from "@/lib/db/schema";

export const metadata = {
    title: "Sistem Parametreleri | BurstaBugün",
    description: "Sistem genelindeki kısıtları ve parametreleri yönetin",
};

export default async function ParametersPage() {
    const tenantData = await getCurrentTenant();

    if (!tenantData || tenantData.userRole !== 'admin') {
        return <RedirectToLogin />;
    }

    // Default seed MAX_MONTHLY_LIMIT if not exists
    const maxLimitStr = await getSystemParameter("MAX_MONTHLY_LIMIT", "5000");

    const allParams = await getAllSystemParameters();

    // Prepare map for the form
    const paramMap = new Map();
    allParams.forEach(p => paramMap.set(p.key, p.value));

    // Fallbacks
    if (!paramMap.has("MAX_MONTHLY_LIMIT")) {
        paramMap.set("MAX_MONTHLY_LIMIT", "5000");
    }
    if (!paramMap.has("MASK_STUDENT_NAMES")) {
        paramMap.set("MASK_STUDENT_NAMES", "false");
    }
    if (!paramMap.has("ENABLE_FORMER_STUDENT_EXEMPTION")) {
        paramMap.set("ENABLE_FORMER_STUDENT_EXEMPTION", "false");
    }
    if (!paramMap.has("EXEMPTION_QUESTION_TEXT")) {
        paramMap.set("EXEMPTION_QUESTION_TEXT", "");
    }
    if (!paramMap.has("TENANT_IBAN")) {
        paramMap.set("TENANT_IBAN", "");
    }
    if (!paramMap.has("TENANT_ACCOUNT_NAME")) {
        paramMap.set("TENANT_ACCOUNT_NAME", "");
    }
    if (!paramMap.has("ENABLE_PROPERTY_FUNDS")) {
        paramMap.set("ENABLE_PROPERTY_FUNDS", "false");
    }

    const seasons = await db.query.parametersTenantSeasons.findMany({
        where: eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
        orderBy: (s, { desc }) => [desc(s.createdAt)]
    });

    // Global dönem listesini parameters tablosundan çek (code = SEASON_... olanlar)
    const globalSeasonsData = await db.query.parameters.findMany({
        where: like(parameters.code, 'SEASON_%'),
    });
    const globalPeriods = globalSeasonsData.map(p => p.dataStr).filter(Boolean) as string[];

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <h1 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400 flex items-center gap-2">
                    <Settings2 className="w-6 h-6 text-blue-600" />
                    Sistem Parametreleri
                </h1>
                <p className="text-gray-500 dark:text-gray-400 mt-2">
                    Buradan sistemin limitlerini ve kalıcı ayarlarını değiştirebilirsiniz. Değişiklikler anında tüm sisteme yansır.
                </p>
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-sm p-6 overflow-hidden">
                <ParametersForm
                    initialMaxLimit={paramMap.get("MAX_MONTHLY_LIMIT")}
                    initialMaskNames={paramMap.get("MASK_STUDENT_NAMES")}
                    initialEnableExemption={paramMap.get("ENABLE_FORMER_STUDENT_EXEMPTION")}
                    initialExemptionText={paramMap.get("EXEMPTION_QUESTION_TEXT")}
                    initialTenantIban={paramMap.get("TENANT_IBAN")}
                    initialTenantAccountName={paramMap.get("TENANT_ACCOUNT_NAME")}
                    initialEnablePropertyFunds={paramMap.get("ENABLE_PROPERTY_FUNDS")}
                    initialCanSponsorSelect={tenantData.canSponsorSelectFromPool}
                />
            </div>

            <div className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-2xl shadow-sm p-6 overflow-hidden mt-8">
                <SeasonsManager seasons={seasons} globalPeriods={globalPeriods} />
            </div>
        </div>
    );
}

import { db } from "@/lib/db";
import { payments, funds, applications, users, studentPaymentLogs, parametersTenantSeasons } from "@/lib/db/schema";
import { getCurrentTenant } from "@/lib/data/tenant";
import { eq, desc, and, like, ilike } from "drizzle-orm";
import { redirect } from "next/navigation";
import { Search, CheckCircle2, AlertCircle, Clock } from "lucide-react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import HistoryTable from "./history-table";

export const dynamic = "force-dynamic";

export default async function PaymentsHistoryPage({ searchParams }: { searchParams: { search?: string, fundId?: string, year?: string, month?: string, period?: string } }) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return redirect("/login");

    const resolvedParams = await searchParams;
    const searchObj = resolvedParams;

    const allFunds = await db.query.funds.findMany({
        where: eq(funds.tenantId, tenantData.tenantId),
        orderBy: (funds, { desc }) => [desc(funds.createdAt)],
    });

    const activeSeasons = await db.query.parametersTenantSeasons.findMany({
        where: eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
        orderBy: (s, { desc }) => [desc(s.isDefault), desc(s.period)],
    });

    let currentPeriod = searchObj.period;
    if (!currentPeriod && activeSeasons.length > 0) {
        currentPeriod = activeSeasons.find(s => s.isDefault)?.id || activeSeasons[0]?.id;
    }

    const conditions = [];
    conditions.push(eq(studentPaymentLogs.tenantId, tenantData.tenantId));

    if (searchObj.fundId) {
        conditions.push(eq(studentPaymentLogs.fundId, searchObj.fundId));
    }

    // Currently drizzle-orm doesn't easily support month/year extraction directly without raw SQL.
    // As a simple alternative, we will fetch and filter in-memory for dates if they are selected.

    let history = await db.query.studentPaymentLogs.findMany({
        where: conditions.length > 0 ? and(...conditions) : undefined,
        with: {
            application: {
                with: {
                    user: true
                }
            }
        },
        orderBy: [desc(studentPaymentLogs.paymentDate), desc(studentPaymentLogs.createdAt)],
    });

    // We need fund titles for display. Since studentPaymentLogs doesn't have relation defined to funds yet, 
    // we can map it in memory.
    let mappedHistory = history.map(log => ({
        ...log,
        fund: allFunds.find(f => f.id === log.fundId)
    }));

    if (currentPeriod) {
        mappedHistory = mappedHistory.filter(p => p.fund?.period === currentPeriod);
    }

    // In-memory filters for nested fields / dates:
    if (searchObj.search) {
        const searchLower = searchObj.search.toLowerCase();
        mappedHistory = mappedHistory.filter(p => p.application?.user?.fullName?.toLowerCase().includes(searchLower));
    }

    if (searchObj.year) {
        mappedHistory = mappedHistory.filter(p => new Date(p.paymentDate || p.createdAt).getFullYear() === parseInt(searchObj.year!));
    }

    if (searchObj.month) {
        mappedHistory = mappedHistory.filter(p => new Date(p.paymentDate || p.createdAt).getMonth() + 1 === parseInt(searchObj.month!));
    }

    return (
        <div className="space-y-6">
            <form className="bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 rounded-xl p-4 flex flex-col md:flex-row gap-4">
                <div className="flex-1 relative">
                    <Search className="absolute left-3 top-3 h-4 w-4 text-gray-400" />
                    <input
                        name="search"
                        defaultValue={searchObj.search}
                        placeholder="Öğrenci arayın..."
                        className="w-full pl-9 h-10 rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                </div>
                <div className="flex-1">
                    <select name="period" defaultValue={currentPeriod || ""} className="w-full h-10 rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent text-sm text-gray-900 dark:text-gray-100">
                        <option value="">Tüm Dönemler</option>
                        {activeSeasons.map(s => <option key={s.id} value={s.id}>{s.period}</option>)}
                    </select>
                </div>
                <div className="flex-1">
                    <select name="fundId" defaultValue={searchObj.fundId || ""} className="w-full h-10 rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent text-sm text-gray-900 dark:text-gray-100">
                        <option value="">Tüm Fonlar</option>
                        {allFunds.map(f => <option key={f.id} value={f.id}>{f.title}</option>)}
                    </select>
                </div>
                <div className="flex-1 flex gap-2">
                    <select name="year" defaultValue={searchObj.year || ""} className="w-1/2 h-10 rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent text-sm text-gray-900 dark:text-gray-100">
                        <option value="">Tüm Yıllar</option>
                        {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
                    </select>
                    <select name="month" defaultValue={searchObj.month || ""} className="w-1/2 h-10 rounded-md border border-gray-300 dark:border-zinc-700 bg-transparent text-sm text-gray-900 dark:text-gray-100">
                        <option value="">Tüm Aylar</option>
                        {[...Array(12)].map((_, i) => <option key={i + 1} value={i + 1}>{format(new Date(2024, i, 1), "MMMM", { locale: tr })}</option>)}
                    </select>
                </div>
                <button type="submit" className="h-10 px-6 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700 whitespace-nowrap">
                    Filtrele
                </button>
            </form>

            <HistoryTable history={mappedHistory} />
        </div>
    );
}

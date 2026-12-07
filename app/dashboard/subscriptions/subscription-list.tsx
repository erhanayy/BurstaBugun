"use client";

import { useMemo, useState } from "react";
import { format } from "date-fns";
import { tr } from "date-fns/locale";
import { Search, X, CreditCard, History, CheckCircle2, XCircle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { chargeSubscriptionPayments } from "@/lib/actions/moka-actions";

export type PendingSubscriptionItem = {
    id: string;
    fundName: string;
    studentName: string;
    sponsorName: string;
    amount: number;
    dueDate: string;
    status: string;
    userId: string;
};

export type HistoryChargeItem = {
    id: string;
    sponsorName: string;
    fundName: string;
    amount: number;
    dueDate: string;
    attemptedAt: string;
    status: "completed" | "failed";
    paymentMethod: string;
    details: string;
    userId: string;
    source: "payment" | "attempt_log";
};

function normalizeTurkish(str: string): string {
    return (str || "")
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
        .trim();
}

export default function SubscriptionList({
    initialPending,
    initialHistory,
}: {
    initialPending: PendingSubscriptionItem[];
    initialHistory: HistoryChargeItem[];
}) {
    const [activeTab, setActiveTab] = useState<"charge" | "history">("charge");
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [isCharging, setIsCharging] = useState(false);

    // Shared Filters (persist smoothly across tabs)
    const [searchQuery, setSearchQuery] = useState<string>("");
    const [selectedMonth, setSelectedMonth] = useState<string>("all");
    const [selectedYear, setSelectedYear] = useState<string>("all");

    // Tab 2 Extra Filter: Başarılı / Başarısız
    const [historyStatusFilter, setHistoryStatusFilter] = useState<"all" | "completed" | "failed">("all");

    // Extract unique years from both pending & history data
    const years = useMemo(() => {
        const yearSet = new Set<string>([new Date().getFullYear().toString()]);
        initialPending.forEach((d) => {
            if (d.dueDate) yearSet.add(new Date(d.dueDate).getFullYear().toString());
        });
        initialHistory.forEach((d) => {
            if (d.dueDate) yearSet.add(new Date(d.dueDate).getFullYear().toString());
        });
        return Array.from(yearSet).sort();
    }, [initialPending, initialHistory]);

    const normalizedQuery = useMemo(() => normalizeTurkish(searchQuery), [searchQuery]);

    // Filtered Pending (Tab 1)
    const filteredPending = useMemo(() => {
        return initialPending
            .filter((item) => {
                const date = new Date(item.dueDate);
                const matchYear = selectedYear === "all" || date.getFullYear().toString() === selectedYear;
                const matchMonth = selectedMonth === "all" || (date.getMonth() + 1).toString() === selectedMonth;
                const matchSearch =
                    !normalizedQuery || normalizeTurkish(item.sponsorName).includes(normalizedQuery);
                return matchYear && matchMonth && matchSearch;
            })
            .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }, [initialPending, selectedYear, selectedMonth, normalizedQuery]);

    // Filtered History (Tab 2)
    const filteredHistory = useMemo(() => {
        return initialHistory
            .filter((item) => {
                const date = new Date(item.dueDate);
                const matchYear = selectedYear === "all" || date.getFullYear().toString() === selectedYear;
                const matchMonth = selectedMonth === "all" || (date.getMonth() + 1).toString() === selectedMonth;
                const matchSearch =
                    !normalizedQuery || normalizeTurkish(item.sponsorName).includes(normalizedQuery);
                const matchStatus =
                    historyStatusFilter === "all" || item.status === historyStatusFilter;
                return matchYear && matchMonth && matchSearch && matchStatus;
            })
            .sort((a, b) => {
                const dateDiff = new Date(b.dueDate).getTime() - new Date(a.dueDate).getTime();
                if (dateDiff !== 0) return dateDiff;
                return new Date(b.attemptedAt).getTime() - new Date(a.attemptedAt).getTime();
            });
    }, [initialHistory, selectedYear, selectedMonth, normalizedQuery, historyStatusFilter]);

    // History summary stats
    const historyStats = useMemo(() => {
        let successCount = 0;
        let successTotal = 0;
        let failedCount = 0;
        let failedTotal = 0;
        for (const item of filteredHistory) {
            if (item.status === "completed") {
                successCount++;
                successTotal += item.amount;
            } else {
                failedCount++;
                failedTotal += item.amount;
            }
        }
        return { successCount, successTotal, failedCount, failedTotal };
    }, [filteredHistory]);

    // Visible selected ids on Tab 1
    const visibleSelectedIds = useMemo(
        () => selectedIds.filter((id) => filteredPending.some((p) => p.id === id)),
        [selectedIds, filteredPending]
    );

    const handleSelectAll = (checked: boolean) => {
        if (checked) {
            setSelectedIds(filteredPending.map((d) => d.id));
        } else {
            setSelectedIds([]);
        }
    };

    const handleSelect = (id: string, checked: boolean) => {
        if (checked) {
            setSelectedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
        } else {
            setSelectedIds((prev) => prev.filter((i) => i !== id));
        }
    };

    const handleCharge = async (groupedPaymentIds: string[]) => {
        if (groupedPaymentIds.length === 0) return;

        const allIds: string[] = [];
        groupedPaymentIds.forEach((idStr) => {
            if (idStr.includes(",")) {
                allIds.push(...idStr.split(","));
            } else {
                allIds.push(idStr);
            }
        });

        setIsCharging(true);
        try {
            const result = await chargeSubscriptionPayments(allIds);
            if (result.success) {
                alert("İşlem Başarılı: " + result.message);
                setSelectedIds([]);
                window.location.reload();
            } else {
                alert("Hata: " + (result.error || "Çekim sırasında bir hata oluştu."));
                window.location.reload(); // Refresh so failed log immediately appears in Geçmiş Çekimler
            }
        } catch (e) {
            alert("Hata: Sunucu ile iletişim kurulamadı.");
        } finally {
            setIsCharging(false);
        }
    };

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
            {/* Tabs Header */}
            <div className="flex border-b border-gray-200 bg-gray-50/80 px-4 pt-3 gap-2">
                <button
                    type="button"
                    onClick={() => setActiveTab("charge")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-lg border-b-2 transition-colors ${
                        activeTab === "charge"
                            ? "border-blue-600 text-blue-700 bg-white"
                            : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100/70"
                    }`}
                >
                    <CreditCard className="w-4 h-4" />
                    Kredi Kartı Çekim
                    <span
                        className={`ml-1 text-xs px-2 py-0.5 rounded-full ${
                            activeTab === "charge"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-gray-200 text-gray-600"
                        }`}
                    >
                        {initialPending.length}
                    </span>
                </button>

                <button
                    type="button"
                    onClick={() => setActiveTab("history")}
                    className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-lg border-b-2 transition-colors ${
                        activeTab === "history"
                            ? "border-blue-600 text-blue-700 bg-white"
                            : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100/70"
                    }`}
                >
                    <History className="w-4 h-4" />
                    Geçmiş Çekimler
                    <span
                        className={`ml-1 text-xs px-2 py-0.5 rounded-full ${
                            activeTab === "history"
                                ? "bg-blue-100 text-blue-700"
                                : "bg-gray-200 text-gray-600"
                        }`}
                    >
                        {initialHistory.length}
                    </span>
                </button>
            </div>

            {/* Toolbar & Filters */}
            <div className="p-4 border-b border-gray-100 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3 bg-gray-50/40">
                <div className="flex flex-wrap items-center gap-2.5 flex-1">
                    {/* Bursveren Adı Arama */}
                    <div className="relative flex-1 min-w-[220px] max-w-xs">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Bursveren adına göre ara..."
                            className="w-full bg-white border border-gray-200 rounded-lg pl-9 pr-8 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery("")}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                                title="Aramayı temizle"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Ay Filtresi */}
                    <select
                        className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                    >
                        <option value="all">Tüm Aylar</option>
                        <option value="1">Ocak</option>
                        <option value="2">Şubat</option>
                        <option value="3">Mart</option>
                        <option value="4">Nisan</option>
                        <option value="5">Mayıs</option>
                        <option value="6">Haziran</option>
                        <option value="7">Temmuz</option>
                        <option value="8">Ağustos</option>
                        <option value="9">Eylül</option>
                        <option value="10">Ekim</option>
                        <option value="11">Kasım</option>
                        <option value="12">Aralık</option>
                    </select>

                    {/* Yıl Filtresi */}
                    <select
                        className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500"
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(e.target.value)}
                    >
                        <option value="all">Tüm Yıllar</option>
                        {years.map((y) => (
                            <option key={y} value={y}>
                                {y}
                            </option>
                        ))}
                    </select>

                    {/* Tab 2 Ekstra Filtre: Başarılı / Başarısız Çekim */}
                    {activeTab === "history" && (
                        <select
                            className="bg-white border border-gray-200 rounded-lg px-3 py-1.5 text-sm outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                            value={historyStatusFilter}
                            onChange={(e) =>
                                setHistoryStatusFilter(e.target.value as "all" | "completed" | "failed")
                            }
                        >
                            <option value="all">Tüm Çekimler</option>
                            <option value="completed">Başarılı Çekim</option>
                            <option value="failed">Başarısız Çekim</option>
                        </select>
                    )}
                </div>

                {/* Right Side Summary / Actions */}
                {activeTab === "charge" ? (
                    <div className="flex items-center gap-3 justify-end">
                        <span className="text-sm text-gray-500 font-medium whitespace-nowrap">
                            {filteredPending.length} kayıt, {visibleSelectedIds.length} seçili
                        </span>
                        <Button
                            disabled={visibleSelectedIds.length === 0 || isCharging}
                            onClick={() => handleCharge(visibleSelectedIds)}
                            className="bg-blue-600 hover:bg-blue-700 whitespace-nowrap"
                        >
                            {isCharging ? "İşleniyor..." : `Seçilenleri Çek (${visibleSelectedIds.length})`}
                        </Button>
                    </div>
                ) : (
                    <div className="flex flex-wrap items-center gap-2 justify-end text-xs font-medium">
                        <span className="px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                            Başarılı: {historyStats.successCount} ({historyStats.successTotal.toLocaleString("tr-TR")} ₺)
                        </span>
                        <span className="px-2.5 py-1 rounded-md bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
                            Başarısız: {historyStats.failedCount}
                            {historyStats.failedTotal > 0
                                ? ` (${historyStats.failedTotal.toLocaleString("tr-TR")} ₺)`
                                : ""}
                        </span>
                    </div>
                )}
            </div>

            {/* TAB 1: Kredi Kartı Çekim */}
            {activeTab === "charge" && (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-gray-600 uppercase bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-3 w-12 text-center">
                                    <Checkbox
                                        checked={
                                            filteredPending.length > 0 &&
                                            visibleSelectedIds.length === filteredPending.length
                                        }
                                        onCheckedChange={handleSelectAll}
                                    />
                                </th>
                                <th className="px-4 py-3">Ödeme Tarihi</th>
                                <th className="px-4 py-3">Bursveren</th>
                                <th className="px-4 py-3">Fon Adı</th>
                                <th className="px-4 py-3">Tutar</th>
                                <th className="px-4 py-3">Müşteri (Token) Kodu</th>
                                <th className="px-4 py-3 text-right">İşlem</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredPending.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                                        Seçili filtrelere uygun bekleyen tahsilat kaydı bulunamadı.
                                    </td>
                                </tr>
                            ) : (
                                filteredPending.map((item) => (
                                    <tr
                                        key={item.id}
                                        className="border-b border-gray-50 hover:bg-gray-50/50 transition-colors"
                                    >
                                        <td className="px-4 py-3 text-center">
                                            <Checkbox
                                                checked={selectedIds.includes(item.id)}
                                                onCheckedChange={(c) => handleSelect(item.id, c as boolean)}
                                            />
                                        </td>
                                        <td className="px-4 py-3 font-medium text-gray-900 whitespace-nowrap">
                                            {format(new Date(item.dueDate), "d MMMM yyyy", { locale: tr })}
                                        </td>
                                        <td className="px-4 py-3">
                                            <div className="font-medium text-gray-900">{item.sponsorName}</div>
                                        </td>
                                        <td className="px-4 py-3 text-gray-600">{item.fundName}</td>
                                        <td className="px-4 py-3 whitespace-nowrap">
                                            <span className="font-semibold text-gray-900">
                                                {item.amount.toLocaleString("tr-TR")} ₺
                                            </span>
                                        </td>
                                        <td className="px-4 py-3">
                                            <span className="font-mono text-xs text-gray-500 bg-gray-50 px-2 py-1 rounded-md border border-gray-200">
                                                {item.userId.substring(0, 8)}...
                                            </span>
                                        </td>
                                        <td className="px-4 py-3 text-right">
                                            <Button
                                                size="sm"
                                                variant="outline"
                                                disabled={isCharging}
                                                onClick={() => handleCharge([item.id])}
                                                className="text-blue-600 hover:text-blue-700 hover:bg-blue-50 border-blue-200"
                                            >
                                                KK&apos;dan Çek
                                            </Button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            )}

            {/* TAB 2: Geçmiş Çekimler */}
            {activeTab === "history" && (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        <thead className="text-xs text-gray-600 uppercase bg-gray-50 border-b border-gray-200">
                            <tr>
                                <th className="px-4 py-3">Ödeme Tarihi</th>
                                <th className="px-4 py-3">Bursveren</th>
                                <th className="px-4 py-3">Fon Adı</th>
                                <th className="px-4 py-3">Tutar</th>
                                <th className="px-4 py-3 text-center">Durum</th>
                                <th className="px-4 py-3">İşlem Detayı / Açıklama</th>
                            </tr>
                        </thead>
                        <tbody>
                            {filteredHistory.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                                        Seçili filtrelere uygun geçmiş çekim kaydı bulunamadı.
                                    </td>
                                </tr>
                            ) : (
                                filteredHistory.map((item) => {
                                    const isSuccess = item.status === "completed";
                                    return (
                                        <tr
                                            key={item.id}
                                            className={`border-b transition-colors ${
                                                isSuccess
                                                    ? "bg-emerald-50/70 hover:bg-emerald-100/70 border-emerald-100"
                                                    : "bg-red-50/75 hover:bg-red-100/75 border-red-100"
                                            }`}
                                        >
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <div className="font-medium text-gray-900">
                                                    {format(new Date(item.dueDate), "d MMMM yyyy", { locale: tr })}
                                                </div>
                                                {item.source === "attempt_log" && (
                                                    <div className="text-[11px] text-red-600/80">
                                                        Deneme: {format(new Date(item.attemptedAt), "d MMM yyyy HH:mm", { locale: tr })}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-gray-900">{item.sponsorName}</div>
                                            </td>
                                            <td className="px-4 py-3 text-gray-700">{item.fundName}</td>
                                            <td className="px-4 py-3 whitespace-nowrap">
                                                <span
                                                    className={`font-bold ${
                                                        isSuccess ? "text-emerald-800" : "text-red-700"
                                                    }`}
                                                >
                                                    {item.amount.toLocaleString("tr-TR")} ₺
                                                </span>
                                            </td>
                                            <td className="px-4 py-3 text-center whitespace-nowrap">
                                                {isSuccess ? (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                        Başarılı Çekim
                                                    </span>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-100 text-red-800 border border-red-300">
                                                        <XCircle className="w-3.5 h-3.5" />
                                                        Başarısız Çekim
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3">
                                                <span
                                                    className={`text-xs ${
                                                        isSuccess ? "text-emerald-900/80" : "text-red-800 font-medium"
                                                    }`}
                                                >
                                                    {item.details}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

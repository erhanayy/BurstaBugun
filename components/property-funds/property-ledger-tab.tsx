"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import {
    PieChart,
    Plus,
    ArrowLeftRight,
    Download,
    TrendingUp,
    TrendingDown,
    Wallet,
    GraduationCap,
    ExternalLink,
    Trash2,
    X,
    Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
    addPropertyFundLedgerEntry,
    deletePropertyFundLedgerEntry,
    transferBetweenPropertyFunds,
    type getPropertyFundDetailData,
} from "@/lib/actions/property-funds";
import {
    LEDGER_CATEGORY_META,
    computeLedgerSummary,
} from "@/components/property-funds/status-meta";

type DetailPayload = NonNullable<Awaited<ReturnType<typeof getPropertyFundDetailData>>>;

const MANUAL_CATEGORY_KEYS = [
    "rent_income",
    "other_income",
    "purchase_price",
    "title_deed_fee",
    "broker_fee",
    "notary_fee",
    "renovation",
    "property_tax",
    "income_tax",
    "dask_insurance",
    "maintenance",
    "foundation_overhead",
    "depreciation_reserve",
    "scholarship_payout",
    "other_expense",
] as const;

export function PropertyLedgerTab({ data }: { data: DetailPayload }) {
    const router = useRouter();
    const { fund, stats, ledgerEntries, ledgerYears, otherPropertyFunds, isAdmin } = data;

    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";

    // Filters
    const [selectedYear, setSelectedYear] = useState<string>("all");
    const [directionFilter, setDirectionFilter] = useState<"all" | "income" | "expense">("all");
    const [groupFilter, setGroupFilter] = useState<string>("all");

    const filteredEntries = useMemo(() => {
        return ledgerEntries.filter((e) => {
            if (selectedYear !== "all" && String(e.fiscalYear) !== selectedYear) return false;
            if (directionFilter !== "all" && e.direction !== directionFilter) return false;
            if (groupFilter !== "all") {
                const grp = LEDGER_CATEGORY_META[e.category]?.group || "operating";
                if (grp !== groupFilter) return false;
            }
            return true;
        });
    }, [ledgerEntries, selectedYear, directionFilter, groupFilter]);

    const filteredSummary = useMemo(
        () => computeLedgerSummary(filteredEntries, stats.totalApprovedCollected),
        [filteredEntries, stats.totalApprovedCollected]
    );

    // Add Entry Modal
    const [entryModalOpen, setEntryModalOpen] = useState(false);
    const [category, setCategory] = useState<string>("rent_income");
    const [direction, setDirection] = useState<"income" | "expense">("income");
    const [title, setTitle] = useState("");
    const [amount, setAmount] = useState("");
    const [txDate, setTxDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [docUrl, setDocUrl] = useState("");
    const [docFileName, setDocFileName] = useState("");
    const [notes, setNotes] = useState("");
    const [uploadingDoc, setUploadingDoc] = useState(false);
    const [savingEntry, setSavingEntry] = useState(false);

    // Transfer Modal
    const [transferModalOpen, setTransferModalOpen] = useState(false);
    const [targetFundId, setTargetFundId] = useState(otherPropertyFunds[0]?.id || "");
    const [transferAmount, setTransferAmount] = useState("");
    const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [transferNotes, setTransferNotes] = useState("");
    const [savingTransfer, setSavingTransfer] = useState(false);

    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handleCategoryChange = (cat: string) => {
        setCategory(cat);
        const meta = LEDGER_CATEGORY_META[cat];
        if (meta) setDirection(meta.direction);
    };

    const handleUploadDoc = async (file: File) => {
        if (file.size > 10 * 1024 * 1024) {
            toast.error("Dosya boyutu en fazla 10 MB olabilir.");
            return;
        }
        setUploadingDoc(true);
        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/upload", { method: "POST", body: fd });
            const json = await res.json();
            if (!res.ok || !json.url) {
                toast.error(json.error || "Belge yüklenemedi.");
                return;
            }
            setDocUrl(json.url);
            setDocFileName(file.name);
            toast.success("Belge yüklendi.");
        } catch {
            toast.error("Belge yüklenirken bağlantı hatası oluştu.");
        } finally {
            setUploadingDoc(false);
        }
    };

    const handleAddEntry = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = Number(amount);
        if (!amt || amt <= 0) {
            toast.error("Geçerli bir tutar giriniz.");
            return;
        }
        setSavingEntry(true);
        try {
            const res = await addPropertyFundLedgerEntry({
                propertyFundId: fund.id,
                direction,
                category,
                title,
                amount: amt,
                transactionDate: txDate,
                documentUrl: docUrl || null,
                notes: notes || null,
            });
            if (res.success) {
                toast.success("Gelir/gider hareketi deftere işlendi.");
                setEntryModalOpen(false);
                setTitle("");
                setAmount("");
                setDocUrl("");
                setDocFileName("");
                setNotes("");
                router.refresh();
            } else {
                toast.error(res.error || "Kayıt eklenemedi.");
            }
        } finally {
            setSavingEntry(false);
        }
    };

    const handleTransfer = async (e: React.FormEvent) => {
        e.preventDefault();
        const amt = Number(transferAmount);
        if (!targetFundId) {
            toast.error("Hedef Ev Fonunu seçiniz.");
            return;
        }
        if (!amt || amt <= 0) {
            toast.error("Geçerli bir transfer tutarı giriniz.");
            return;
        }
        setSavingTransfer(true);
        try {
            const res = await transferBetweenPropertyFunds({
                sourcePropertyFundId: fund.id,
                targetPropertyFundId: targetFundId,
                amount: amt,
                transactionDate: transferDate,
                notes: transferNotes || null,
            });
            if (res.success) {
                toast.success("Fonlar arası nakit aktarımı çift kayıt olarak işlendi.");
                setTransferModalOpen(false);
                setTransferAmount("");
                setTransferNotes("");
                router.refresh();
            } else {
                toast.error(res.error || "Transfer gerçekleştirilemedi.");
            }
        } finally {
            setSavingTransfer(false);
        }
    };

    const handleDeleteEntry = async (id: string) => {
        if (!confirm("Bu gelir/gider hareketini silmek istediğinize emin misiniz?")) return;
        setDeletingId(id);
        try {
            const res = await deletePropertyFundLedgerEntry(id);
            if (res.success) {
                toast.success("Hareket silindi.");
                router.refresh();
            } else {
                toast.error(res.error || "Silinemedi.");
            }
        } finally {
            setDeletingId(null);
        }
    };

    const handleExportExcel = () => {
        const rows = filteredEntries.map((e) => ({
            Tarih: new Date(e.transactionDate).toLocaleDateString("tr-TR"),
            Yıl: e.fiscalYear,
            Yön: e.direction === "income" ? "Gelir (+)" : "Gider (-)",
            Kategori: LEDGER_CATEGORY_META[e.category]?.label || e.category,
            Açıklama: e.title,
            "Tutar (TL)": e.direction === "income" ? e.amount : -e.amount,
            "İlgili Ev Fonu": e.relatedPropertyFundLabel || "",
            Not: e.notes || "",
        }));
        const ws = XLSX.utils.json_to_sheet(rows);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Gelir_Gider_Defteri");
        XLSX.writeFile(wb, `${fund.code}_Gelir_Gider_${selectedYear}.xlsx`);
        toast.success("Excel raporu indiriliyor.");
    };

    return (
        <div className="p-4 sm:p-6 space-y-5">
            {/* Üst Başlık ve Aksiyonlar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <PieChart className="w-5 h-5 text-blue-600" />
                        Şeffaf Gelir, Gider &amp; Kasa Defteri (Yıl Yıl)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Aylık kira tahsilatları, alım masrafları, yıllık emlak/gelir vergileri, bakım-onarım ve burs ödemeleri tutarsal olarak takip edilir.
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleExportExcel}
                        disabled={filteredEntries.length === 0}
                        className="gap-1.5 text-xs"
                    >
                        <Download className="w-3.5 h-3.5" />
                        Excel İndir
                    </Button>
                    {isAdmin && otherPropertyFunds.length > 0 && (
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                setTargetFundId(otherPropertyFunds[0]?.id || "");
                                setTransferModalOpen(true);
                            }}
                            className="border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100 gap-1.5 text-xs"
                        >
                            <ArrowLeftRight className="w-3.5 h-3.5" />
                            Fonlar Arası Transfer
                        </Button>
                    )}
                    {isAdmin && (
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => setEntryModalOpen(true)}
                            className="bg-[#1E3A5F] hover:bg-[#162d4a] text-white gap-1.5 text-xs"
                        >
                            <Plus className="w-4 h-4" />
                            Gelir / Gider İşle
                        </Button>
                    )}
                </div>
            </div>

            {/* 4 KPI Kartı */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4" />
                        {selectedYear === "all" ? "Toplam Gelir (Kira + Transfer)" : `${selectedYear} Gelirleri`}
                    </div>
                    <div className="text-xl font-extrabold text-emerald-950 mt-1">
                        +{formatTL(filteredSummary.totalIncome)}
                    </div>
                    <div className="text-[11px] text-emerald-700 mt-0.5">
                        Kira &amp; Diğer: {formatTL(filteredSummary.rentIncome)}
                    </div>
                </div>

                <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3.5">
                    <div className="text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                        <TrendingDown className="w-4 h-4" />
                        {selectedYear === "all" ? "Toplam Giderler" : `${selectedYear} Giderleri`}
                    </div>
                    <div className="text-xl font-extrabold text-rose-950 mt-1">
                        -{formatTL(filteredSummary.totalExpense)}
                    </div>
                    <div className="text-[11px] text-rose-700 mt-0.5">
                        Alım: {formatTL(filteredSummary.acquisitionExpenses)} • İşletme:{" "}
                        {formatTL(filteredSummary.operatingExpenses)}
                    </div>
                </div>

                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                    <div className="text-xs font-semibold text-blue-800 flex items-center gap-1.5">
                        <GraduationCap className="w-4 h-4" />
                        Bursiyer Ödemeleri
                    </div>
                    <div className="text-xl font-extrabold text-blue-950 mt-1">
                        {formatTL(filteredSummary.scholarshipPayouts)}
                    </div>
                    <div className="text-[11px] text-blue-700 mt-0.5">
                        Net Gelir - Gider: {formatTL(filteredSummary.netLedgerBalance)}
                    </div>
                </div>

                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3.5">
                    <div className="text-xs font-semibold text-indigo-800 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4" />
                        Güncel Genel Kasa (Bağış + Net)
                    </div>
                    <div
                        className={`text-xl font-extrabold mt-1 ${
                            data.ledgerSummary.overallCashBalance >= 0
                                ? "text-indigo-950"
                                : "text-red-700"
                        }`}
                    >
                        {formatTL(data.ledgerSummary.overallCashBalance)}
                    </div>
                    <div className="text-[11px] text-indigo-700 mt-0.5">
                        Onaylı Bağış: {formatTL(stats.totalApprovedCollected)}
                    </div>
                </div>
            </div>

            {/* Filtre Şeridi */}
            <div className="flex flex-wrap items-center gap-2 bg-gray-50 p-3 rounded-xl border border-gray-200">
                <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                >
                    <option value="all">Tüm Yıllar ({ledgerEntries.length})</option>
                    {ledgerYears.map((yr) => (
                        <option key={yr} value={String(yr)}>
                            {yr} Yılı
                        </option>
                    ))}
                </select>

                <select
                    value={directionFilter}
                    onChange={(e) => setDirectionFilter(e.target.value as any)}
                    className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                >
                    <option value="all">Gelir &amp; Gider (Tümü)</option>
                    <option value="income">Yalnızca Gelirler (+)</option>
                    <option value="expense">Yalnızca Giderler (-)</option>
                </select>

                <select
                    value={groupFilter}
                    onChange={(e) => setGroupFilter(e.target.value)}
                    className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                >
                    <option value="all">Tüm Kategoriler</option>
                    <option value="rent">Kira &amp; Diğer Gelirler</option>
                    <option value="acquisition">Ev Alım Bilançosu</option>
                    <option value="operating">Vergi, Bakım &amp; Vakıf Giderleri</option>
                    <option value="scholarship">Bursiyer Ödemeleri</option>
                    <option value="transfer">Fonlar Arası Transferler</option>
                </select>

                <span className="ml-auto text-xs text-gray-500 font-medium">
                    {filteredEntries.length} kayıt listeleniyor
                </span>
            </div>

            {/* Hareket Tablosu */}
            <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full text-sm text-left">
                    <thead className="text-xs uppercase text-gray-600 bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="px-4 py-3">Tarih / Yıl</th>
                            <th className="px-4 py-3">Kategori</th>
                            <th className="px-4 py-3">Açıklama / Not</th>
                            <th className="px-4 py-3 text-right">Tutar</th>
                            <th className="px-4 py-3 text-right">Belge / İşlem</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                        {filteredEntries.map((entry) => {
                            const catMeta = LEDGER_CATEGORY_META[entry.category];
                            const isInc = entry.direction === "income";
                            return (
                                <tr
                                    key={entry.id}
                                    className={
                                        isInc
                                            ? "hover:bg-emerald-50/40"
                                            : "hover:bg-rose-50/30"
                                    }
                                >
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <div className="font-semibold text-gray-800 text-xs">
                                            {new Date(entry.transactionDate).toLocaleDateString("tr-TR")}
                                        </div>
                                        <div className="text-[11px] text-gray-400">{entry.fiscalYear}</div>
                                    </td>
                                    <td className="px-4 py-3 whitespace-nowrap">
                                        <span
                                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                                                catMeta?.badgeClass ||
                                                "bg-gray-100 text-gray-700 border-gray-300"
                                            }`}
                                        >
                                            {catMeta?.label || entry.category}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3">
                                        <div className="font-semibold text-gray-900 text-xs sm:text-sm">
                                            {entry.title}
                                        </div>
                                        {entry.relatedPropertyFundLabel && (
                                            <div className="text-[11px] text-teal-700 font-medium mt-0.5">
                                                İlgili Fon: {entry.relatedPropertyFundLabel}
                                            </div>
                                        )}
                                        {entry.notes && (
                                            <div className="text-[11px] text-gray-500 mt-0.5">
                                                {entry.notes}
                                            </div>
                                        )}
                                    </td>
                                    <td
                                        className={`px-4 py-3 text-right font-extrabold whitespace-nowrap ${
                                            isInc ? "text-emerald-700" : "text-rose-700"
                                        }`}
                                    >
                                        {isInc ? "+" : "-"}
                                        {formatTL(entry.amount)}
                                    </td>
                                    <td className="px-4 py-3 text-right whitespace-nowrap">
                                        <div className="flex items-center justify-end gap-2">
                                            {entry.documentUrl && (
                                                <a
                                                    href={entry.documentUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:underline"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                    Belge
                                                </a>
                                            )}
                                            {isAdmin && (
                                                <button
                                                    type="button"
                                                    disabled={deletingId === entry.id}
                                                    onClick={() => handleDeleteEntry(entry.id)}
                                                    title="Hareketi sil"
                                                    className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}

                        {filteredEntries.length === 0 && (
                            <tr>
                                <td colSpan={5} className="px-4 py-10 text-center text-gray-500 text-sm">
                                    Seçili filtrelere uygun gelir veya gider hareketi bulunmuyor.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {/* ADMIN MODAL: Gelir / Gider İşle */}
            {isAdmin && entryModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-[#1E3A5F] text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <Plus className="w-5 h-5" />
                                Yeni Gelir / Gider Hareketi İşle
                            </div>
                            <button type="button" onClick={() => setEntryModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleAddEntry} className="p-6 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Kategori *</label>
                                    <select
                                        value={category}
                                        onChange={(e) => handleCategoryChange(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-blue-500"
                                    >
                                        {MANUAL_CATEGORY_KEYS.map((k) => (
                                            <option key={k} value={k}>
                                                {LEDGER_CATEGORY_META[k].label} (
                                                {LEDGER_CATEGORY_META[k].direction === "income" ? "+" : "-"})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">İşlem Yönü</label>
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => setDirection("income")}
                                            className={`py-2 rounded-lg text-xs font-bold border ${
                                                direction === "income"
                                                    ? "bg-emerald-600 text-white border-emerald-600"
                                                    : "bg-white text-gray-700 border-gray-300"
                                            }`}
                                        >
                                            Gelir (+)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDirection("expense")}
                                            className={`py-2 rounded-lg text-xs font-bold border ${
                                                direction === "expense"
                                                    ? "bg-rose-600 text-white border-rose-600"
                                                    : "bg-white text-gray-700 border-gray-300"
                                            }`}
                                        >
                                            Gider (-)
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Açıklama / Başlık *</label>
                                <input
                                    type="text"
                                    required
                                    value={title}
                                    onChange={(e) => setTitle(e.target.value)}
                                    placeholder="Örn: Aralık 2026 Kira Tahsilatı / 2026 Emlak Vergisi 2. Taksit"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Tutar (TL) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={amount}
                                        onChange={(e) => setAmount(e.target.value)}
                                        placeholder="35000"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">İşlem Tarihi *</label>
                                    <input
                                        type="date"
                                        required
                                        value={txDate}
                                        onChange={(e) => setTxDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Fatura / Dekont Belgesi (Opsiyonel)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                        disabled={uploadingDoc}
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleUploadDoc(f);
                                        }}
                                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700"
                                    />
                                    {uploadingDoc && <Loader2 className="w-4 h-4 animate-spin text-blue-600" />}
                                </div>
                                {docUrl && (
                                    <div className="mt-1 text-xs text-emerald-700 font-medium">
                                        Yüklendi: {docFileName}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Ek Not</label>
                                <input
                                    type="text"
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    placeholder="Opsiyonel detay..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setEntryModalOpen(false)} disabled={savingEntry}>
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={savingEntry || uploadingDoc}
                                    className="bg-[#1E3A5F] hover:bg-[#162d4a] text-white font-bold"
                                >
                                    {savingEntry ? "Kaydediliyor..." : "Deftere İşle"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ADMIN MODAL: Fonlar Arası Nakit Transferi */}
            {isAdmin && transferModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-orange-600 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <ArrowLeftRight className="w-5 h-5" />
                                Ev Fonları Arası Nakit Transferi
                            </div>
                            <button type="button" onClick={() => setTransferModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleTransfer} className="p-6 space-y-4">
                            <p className="text-xs text-orange-900 bg-orange-50 border border-orange-200 rounded-lg p-3">
                                <strong>{fund.code}</strong> fonundan seçtiğiniz hedef Ev Fonuna tek işlemde karşılıklı çıkış/giriş kaydı oluşturulur.
                            </p>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Hedef Ev Fonu *</label>
                                <select
                                    required
                                    value={targetFundId}
                                    onChange={(e) => setTargetFundId(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-orange-500"
                                >
                                    {otherPropertyFunds.map((ofund) => (
                                        <option key={ofund.id} value={ofund.id}>
                                            {ofund.code} — {ofund.title}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Transfer Tutarı (TL) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={transferAmount}
                                        onChange={(e) => setTransferAmount(e.target.value)}
                                        placeholder="250000"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-orange-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Tarih *</label>
                                    <input
                                        type="date"
                                        required
                                        value={transferDate}
                                        onChange={(e) => setTransferDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Açıklama / Gerekçe</label>
                                <input
                                    type="text"
                                    value={transferNotes}
                                    onChange={(e) => setTransferNotes(e.target.value)}
                                    placeholder="Örn: Fazla toplanan fonun 2. Ev Fonuna aktarımı"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-orange-500"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setTransferModalOpen(false)} disabled={savingTransfer}>
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={savingTransfer}
                                    className="bg-orange-600 hover:bg-orange-700 text-white font-bold"
                                >
                                    {savingTransfer ? "Aktarılıyor..." : "Transferi Gerçekleştir"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}


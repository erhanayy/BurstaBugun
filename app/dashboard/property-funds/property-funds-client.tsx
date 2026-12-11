"use client";

import { useState } from "react";
import { Plus, Building2, Bell, X, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
    submitPropertyFundWaitlist,
    type PropertyFundSummaryCard,
} from "@/lib/actions/property-funds";
import { HouseCard } from "@/components/property-funds/house-card";
import {
    PropertyFundFormModal,
    type BankAccountOption,
} from "@/components/property-funds/property-fund-form-modal";
import { HOUSE_STATUS_META, PARTICIPANT_COLOR_META } from "@/components/property-funds/status-meta";

interface WaitlistRow {
    id: string;
    userName: string;
    userEmail: string;
    userPhone: string;
    sourceFundTitle: string;
    sourceFundCode: string;
    note: string | null;
    status: string;
    createdAt: string;
}

export function PropertyFundsClient({
    initialFunds,
    isAdmin,
    bankAccounts,
    waitlist,
}: {
    initialFunds: PropertyFundSummaryCard[];
    isAdmin: boolean;
    bankAccounts: BankAccountOption[];
    waitlist: WaitlistRow[];
}) {
    const router = useRouter();
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [waitlistModalOpen, setWaitlistModalOpen] = useState(false);
    const [waitlistSubmittingId, setWaitlistSubmittingId] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<string>("all");

    const filteredFunds = initialFunds.filter(
        (f) => statusFilter === "all" || f.status === statusFilter
    );

    const handleRequestWaitlist = async (fundId: string) => {
        setWaitlistSubmittingId(fundId);
        try {
            const res = await submitPropertyFundWaitlist(fundId);
            if (res.success) {
                toast.success(
                    res.alreadyExists
                        ? "Bir sonraki Ev Fonu için talebiniz zaten kayıtlı."
                        : "Talebiniz vakıf yönetimine iletildi! Yeni Ev Fonu açıldığında size haber verilecektir."
                );
                router.refresh();
            } else {
                toast.error(res.error || "Talep kaydedilemedi.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setWaitlistSubmittingId(null);
        }
    };

    return (
        <div className="max-w-7xl mx-auto space-y-6">
            {/* Header */}
            <div className="bg-white/95 rounded-2xl border border-gray-200 shadow-xs p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-[#1E3A5F] to-blue-600 text-white flex items-center justify-center shadow-sm shrink-0">
                        <Building2 className="w-6 h-6" />
                    </div>
                    <div>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">
                                Sürdürülebilir Burs Evleri (Ev Fonları)
                            </h1>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300">
                                <Sparkles className="w-3 h-3" />
                                Bugünkü Bağışınız ile Hayat Boyu Yardım
                            </span>
                        </div>
                        <p className="text-sm text-gray-600 mt-1">
                            Vakfımız adına alınan evlerin kira gelirleriyle her yıl yeni öğrencilerimizin eğitimine kalıcı destek sağlayan sürdürülebilir burs fonları.
                        </p>
                    </div>
                </div>

                {/* Admin-only Actions (Bursverenlerde + Yeni Ev Fonu görünmez) */}
                {isAdmin && (
                    <div className="flex items-center gap-2.5 flex-wrap shrink-0">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setWaitlistModalOpen(true)}
                            className="gap-1.5 bg-white border-amber-300 text-amber-900 hover:bg-amber-50"
                        >
                            <Bell className="w-4 h-4" />
                            Sonraki Fon Talepleri
                            {waitlist.length > 0 && (
                                <span className="ml-1 px-1.5 py-0.5 text-[11px] font-bold rounded-full bg-amber-500 text-white">
                                    {waitlist.length}
                                </span>
                            )}
                        </Button>
                        <Button
                            type="button"
                            onClick={() => setCreateModalOpen(true)}
                            className="gap-1.5 bg-[#1E3A5F] hover:bg-[#162d4a] text-white font-semibold"
                        >
                            <Plus className="w-4 h-4" />
                            Yeni Ev Fonu
                        </Button>
                    </div>
                )}
            </div>

            {/* Renk Skalası Rehberi (Hover Tooltip'li + Filtre) */}
            <div className="bg-white/95 rounded-2xl border border-gray-200 px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wide mr-1">
                        Ev Durumu:
                    </span>
                    <button
                        type="button"
                        onClick={() => setStatusFilter("all")}
                        className={`text-xs px-2.5 py-1 rounded-full border font-semibold transition-colors ${
                            statusFilter === "all"
                                ? "bg-slate-900 text-white border-slate-900"
                                : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                        }`}
                    >
                        Tümü ({initialFunds.length})
                    </button>
                    {(["planning", "searching", "purchased", "active"] as const).map((st) => {
                        const m = HOUSE_STATUS_META[st];
                        const count = initialFunds.filter((f) => f.status === st).length;
                        return (
                            <button
                                key={st}
                                type="button"
                                onClick={() => setStatusFilter(st)}
                                title={m.tooltip}
                                className={`relative group inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border font-semibold transition-colors ${
                                    statusFilter === st
                                        ? "ring-2 ring-blue-500 " + m.badgeBg
                                        : "bg-white text-gray-700 border-gray-200 hover:bg-gray-50"
                                }`}
                            >
                                <span className={`w-3 h-3 rounded-full ${m.dotClass}`} />
                                {m.shortLabel} ({count})
                                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 w-56 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-normal leading-snug shadow-lg text-center">
                                    {m.tooltip}
                                </span>
                            </button>
                        );
                    })}
                </div>

                {/* Katılımcı Renk Rehberi */}
                <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600 border-t lg:border-t-0 pt-2 lg:pt-0 border-gray-100">
                    <span className="font-bold text-gray-500 uppercase text-[11px]">Katılımcı:</span>
                    {(["white", "yellow", "green"] as const).map((c) => {
                        const pm = PARTICIPANT_COLOR_META[c];
                        return (
                            <span
                                key={c}
                                title={pm.tooltip}
                                className="relative group inline-flex items-center gap-1.5 cursor-help"
                            >
                                <span className={`w-3 h-3 rounded-full ${pm.dotClass}`} />
                                <span className="font-medium">{pm.label}</span>
                                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 w-52 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-normal leading-snug shadow-lg text-center">
                                    {pm.tooltip}
                                </span>
                            </span>
                        );
                    })}
                </div>
            </div>

            {/* Ev Silueti Kartları Grid */}
            {filteredFunds.length === 0 ? (
                <div className="bg-white/95 rounded-2xl border border-dashed border-gray-300 p-12 text-center space-y-3">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center">
                        <Building2 className="w-7 h-7" />
                    </div>
                    <h2 className="text-lg font-bold text-gray-900">
                        {initialFunds.length === 0
                            ? "Henüz Ev Alım Fonu Oluşturulmamış"
                            : "Seçili Durumda Ev Fonu Bulunamadı"}
                    </h2>
                    <p className="text-sm text-gray-500 max-w-md mx-auto">
                        {isAdmin
                            ? "Sağ üstteki '+ Yeni Ev Fonu' butonuna tıklayarak vakfın ilk kalıcı burs evi hedefini tanımlayabilirsiniz."
                            : "Vakıf yönetimi tarafından yeni bir Ev Alım Fonu açıldığında burada görüntülenecektir."}
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    {filteredFunds.map((card) => (
                        <HouseCard
                            key={card.id}
                            card={card}
                            isAdmin={isAdmin}
                            onRequestWaitlist={handleRequestWaitlist}
                            waitlistLoading={waitlistSubmittingId === card.id}
                        />
                    ))}
                </div>
            )}

            {/* Admin: + Yeni Ev Fonu Modalı */}
            {isAdmin && (
                <PropertyFundFormModal
                    open={createModalOpen}
                    onClose={() => setCreateModalOpen(false)}
                    bankAccounts={bankAccounts}
                />
            )}

            {/* Admin: Sonraki Fon Talepleri (Waitlist) Modalı */}
            {isAdmin && waitlistModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-5 py-4 border-b bg-amber-50">
                            <div className="flex items-center gap-2 text-amber-900 font-bold">
                                <Bell className="w-5 h-5" />
                                Sonraki Ev Fonuna Katılmak İsteyenler ({waitlist.length})
                            </div>
                            <button
                                type="button"
                                onClick={() => setWaitlistModalOpen(false)}
                                className="p-1 rounded-lg hover:bg-amber-100"
                            >
                                <X className="w-5 h-5 text-amber-900" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            {waitlist.length === 0 ? (
                                <p className="text-sm text-gray-500 text-center py-8">
                                    Henüz talep bırakmış bursveren bulunmuyor.
                                </p>
                            ) : (
                                <table className="w-full text-sm text-left">
                                    <thead className="text-xs uppercase text-gray-500 border-b">
                                        <tr>
                                            <th className="py-2 px-3">Bursveren</th>
                                            <th className="py-2 px-3">İletişim</th>
                                            <th className="py-2 px-3">Talep Edilen Fon</th>
                                            <th className="py-2 px-3">Tarih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {waitlist.map((w) => (
                                            <tr key={w.id} className="hover:bg-gray-50">
                                                <td className="py-2.5 px-3 font-semibold text-gray-900">
                                                    {w.userName}
                                                </td>
                                                <td className="py-2.5 px-3 text-xs text-gray-600">
                                                    <div>{w.userEmail}</div>
                                                    <div>{w.userPhone}</div>
                                                </td>
                                                <td className="py-2.5 px-3 text-xs">
                                                    <span className="font-mono font-bold mr-1">
                                                        {w.sourceFundCode}
                                                    </span>
                                                    {w.sourceFundTitle}
                                                </td>
                                                <td className="py-2.5 px-3 text-xs text-gray-500 whitespace-nowrap">
                                                    {new Date(w.createdAt).toLocaleDateString("tr-TR")}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


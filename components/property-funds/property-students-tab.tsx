"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    GraduationCap,
    Plus,
    Users,
    Calendar,
    Wallet,
    ExternalLink,
    Edit3,
    X,
    Shield,
    BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
    createPropertyFundPeriodAllocation,
    updatePropertyFundPeriodAllocation,
    type getPropertyFundDetailData,
} from "@/lib/actions/property-funds";

type DetailPayload = NonNullable<Awaited<ReturnType<typeof getPropertyFundDetailData>>>;

export function PropertyStudentsTab({ data }: { data: DetailPayload }) {
    const router = useRouter();
    const { fund, periodAllocations, availableSeasons, isAdmin } = data;

    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";

    const [selectedPeriodFilter, setSelectedPeriodFilter] = useState<string>("all");

    const filteredAllocations = useMemo(() => {
        if (selectedPeriodFilter === "all") return periodAllocations;
        return periodAllocations.filter((pa) => pa.periodId === selectedPeriodFilter);
    }, [periodAllocations, selectedPeriodFilter]);

    const totalStudentsAcrossAll = useMemo(
        () => periodAllocations.reduce((acc, pa) => acc + pa.selectedStudentCount, 0),
        [periodAllocations]
    );
    const totalPaidAcrossAll = useMemo(
        () => periodAllocations.reduce((acc, pa) => acc + pa.totalPaidToStudents, 0),
        [periodAllocations]
    );

    // Unused seasons for "New Period Quota" modal
    const usedPeriodIds = useMemo(
        () => new Set(periodAllocations.map((pa) => pa.periodId)),
        [periodAllocations]
    );
    const unusedSeasons = useMemo(
        () => availableSeasons.filter((s) => !usedPeriodIds.has(s.id)),
        [availableSeasons, usedPeriodIds]
    );

    // Create Quota Modal State
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [newPeriodId, setNewPeriodId] = useState("");
    const [newMonthlyAmount, setNewMonthlyAmount] = useState("5000");
    const [newDurationMonths, setNewDurationMonths] = useState("10");
    const [newTargetCount, setNewTargetCount] = useState("3");
    const [savingCreate, setSavingCreate] = useState(false);

    // Edit Quota Modal State
    const [editAlloc, setEditAlloc] = useState<DetailPayload["periodAllocations"][number] | null>(null);
    const [editMonthlyAmount, setEditMonthlyAmount] = useState("");
    const [editDurationMonths, setEditDurationMonths] = useState("");
    const [editTargetCount, setEditTargetCount] = useState("");
    const [savingEdit, setSavingEdit] = useState(false);

    const openCreateModal = () => {
        const first = unusedSeasons[0];
        if (!first) {
            toast.error("Tüm tanımlı dönemler için zaten burs kotası açılmış.");
            return;
        }
        setNewPeriodId(first.id);
        setNewMonthlyAmount(String(first.defaultFundAmount || 5000));
        setNewDurationMonths(String(first.defaultFundDuration || 10));
        setNewTargetCount("3");
        setCreateModalOpen(true);
    };

    const handleSeasonSelectChange = (seasonId: string) => {
        setNewPeriodId(seasonId);
        const found = availableSeasons.find((s) => s.id === seasonId);
        if (found) {
            setNewMonthlyAmount(String(found.defaultFundAmount || 5000));
            setNewDurationMonths(String(found.defaultFundDuration || 10));
        }
    };

    const handleCreateAllocation = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingCreate(true);
        try {
            const res = await createPropertyFundPeriodAllocation({
                propertyFundId: fund.id,
                periodId: newPeriodId,
                monthlyAmount: Number(newMonthlyAmount),
                durationMonths: Number(newDurationMonths),
                targetStudentCount: Number(newTargetCount),
            });
            if (res.success) {
                toast.success("Dönem burs kotası oluşturuldu! Artık Bursiyer Havuzu'ndan öğrenci atayabilirsiniz.");
                setCreateModalOpen(false);
                router.refresh();
            } else {
                toast.error(res.error || "Kota oluşturulamadı.");
            }
        } finally {
            setSavingCreate(false);
        }
    };

    const openEditModal = (pa: DetailPayload["periodAllocations"][number]) => {
        setEditAlloc(pa);
        setEditMonthlyAmount(String(pa.monthlyAmount));
        setEditDurationMonths(String(pa.durationMonths));
        setEditTargetCount(String(pa.targetStudentCount));
    };

    const handleUpdateAllocation = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!editAlloc) return;
        setSavingEdit(true);
        try {
            const res = await updatePropertyFundPeriodAllocation(editAlloc.id, {
                monthlyAmount: Number(editMonthlyAmount),
                durationMonths: Number(editDurationMonths),
                targetStudentCount: Number(editTargetCount),
            });
            if (res.success) {
                toast.success("Dönem burs kotası güncellendi.");
                setEditAlloc(null);
                router.refresh();
            } else {
                toast.error(res.error || "Güncellenemedi.");
            }
        } finally {
            setSavingEdit(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 space-y-5">
            {/* Başlık ve Admin Aksiyonu */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <GraduationCap className="w-5 h-5 text-indigo-600" />
                        Bu Evden Fonlanan Öğrenciler (Yıl Yıl)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        &ldquo;Bugünkü Bağışınız ile Hayat Boyu Yardım&rdquo; — Evin kira gelirleriyle her akademik dönemde desteklenen bursiyerler listelenir.
                    </p>
                </div>

                {isAdmin && (
                    <Button
                        type="button"
                        size="sm"
                        onClick={openCreateModal}
                        disabled={unusedSeasons.length === 0}
                        className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 text-xs"
                    >
                        <Plus className="w-4 h-4" />
                        Yeni Dönem Burs Kotası Aç
                    </Button>
                )}
            </div>

            {/* 3 KPI Kartı */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3.5">
                    <div className="text-xs font-semibold text-indigo-800 flex items-center gap-1.5">
                        <Users className="w-4 h-4" />
                        Toplam Fonlanan Bursiyer
                    </div>
                    <div className="text-2xl font-extrabold text-indigo-950 mt-1">
                        {totalStudentsAcrossAll} Öğrenci
                    </div>
                </div>
                <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5">
                    <div className="text-xs font-semibold text-blue-800 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4" />
                        Aktif / Geçmiş Burs Dönemi
                    </div>
                    <div className="text-2xl font-extrabold text-blue-950 mt-1">
                        {periodAllocations.length} Akademik Dönem
                    </div>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5">
                    <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                        <Wallet className="w-4 h-4" />
                        Bursiyerlere Ulaşan Toplam
                    </div>
                    <div className="text-2xl font-extrabold text-emerald-950 mt-1">
                        {formatTL(totalPaidAcrossAll)}
                    </div>
                </div>
            </div>

            {!isAdmin && periodAllocations.length > 0 && (
                <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 flex items-center gap-2">
                    <Shield className="w-4 h-4 text-indigo-600 shrink-0" />
                    <span>
                        Bursiyer mahremiyeti (KVKK) gereği öğrenci isimleri katılımcılara baş harfleriyle maskelenerek gösterilmektedir.
                    </span>
                </div>
            )}

            {/* Dönem Filtresi */}
            {periodAllocations.length > 1 && (
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setSelectedPeriodFilter("all")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                            selectedPeriodFilter === "all"
                                ? "bg-indigo-600 text-white border-indigo-600"
                                : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                        }`}
                    >
                        Tüm Dönemler ({periodAllocations.length})
                    </button>
                    {periodAllocations.map((pa) => (
                        <button
                            key={pa.id}
                            type="button"
                            onClick={() => setSelectedPeriodFilter(pa.periodId)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                                selectedPeriodFilter === pa.periodId
                                    ? "bg-indigo-600 text-white border-indigo-600"
                                    : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"
                            }`}
                        >
                            {pa.periodName} ({pa.selectedStudentCount}/{pa.targetStudentCount})
                        </button>
                    ))}
                </div>
            )}

            {/* Dönem Kartları */}
            {filteredAllocations.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-slate-50/70 p-10 text-center space-y-3">
                    <GraduationCap className="w-10 h-10 mx-auto text-indigo-400" />
                    <h3 className="text-base font-bold text-gray-800">
                        Henüz Açılmış Dönem Burs Kotası Bulunmuyor
                    </h3>
                    <p className="text-sm text-gray-500 max-w-md mx-auto">
                        Ev kiraya verilip burs dağıtımına başlandığında, yönetici her akademik dönem için kota açarak Bursiyer Havuzu&apos;ndan öğrenci atayabilir.
                    </p>
                    {isAdmin && unusedSeasons.length > 0 && (
                        <Button
                            type="button"
                            onClick={openCreateModal}
                            className="bg-indigo-600 hover:bg-indigo-700 text-white gap-1.5 mt-2"
                        >
                            <Plus className="w-4 h-4" />
                            İlk Dönem Burs Kotasını Aç
                        </Button>
                    )}
                </div>
            ) : (
                <div className="space-y-4">
                    {filteredAllocations.map((pa) => (
                        <div
                            key={pa.id}
                            className="rounded-xl border border-indigo-200 bg-white overflow-hidden shadow-2xs"
                        >
                            <div className="bg-indigo-50/70 px-4 py-3 border-b border-indigo-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-3 flex-wrap">
                                    <span className="px-3 py-1 rounded-full bg-indigo-600 text-white text-xs font-bold">
                                        {pa.periodName} Dönemi
                                    </span>
                                    <span className="text-xs font-semibold text-gray-700">
                                        Kontenjan:{" "}
                                        <strong className="text-indigo-950">
                                            {pa.selectedStudentCount} / {pa.targetStudentCount} Öğrenci
                                        </strong>
                                    </span>
                                    <span className="text-xs text-gray-600">
                                        Aylık <strong>{formatTL(pa.monthlyAmount)}</strong> × {pa.durationMonths} Ay
                                    </span>
                                    <span className="text-xs text-emerald-700 font-semibold">
                                        Ödenen: {formatTL(pa.totalPaidToStudents)}
                                    </span>
                                </div>

                                {isAdmin && (
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <Link
                                            href={`/dashboard/pool?fundId=${pa.fundId}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                                        >
                                            <Users className="w-3.5 h-3.5" />
                                            Havuzdan Öğrenci Seç
                                        </Link>
                                        <Link
                                            href={`/dashboard/funds/${pa.fundId}/students`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-800 hover:bg-indigo-50 text-xs font-semibold"
                                        >
                                            <ExternalLink className="w-3.5 h-3.5" />
                                            Ödemeleri Yönet
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(pa)}
                                            title="Dönem kotasını düzenle"
                                            className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-600 hover:text-indigo-700 hover:border-indigo-300"
                                        >
                                            <Edit3 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                )}
                            </div>

                            {pa.students.length === 0 ? (
                                <div className="px-4 py-6 text-center text-xs text-gray-500">
                                    Bu dönem kotasına henüz Bursiyer Havuzu&apos;ndan öğrenci atanmamış.
                                </div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs sm:text-sm text-left">
                                        <thead className="text-[11px] uppercase text-gray-500 bg-gray-50 border-b border-gray-100">
                                            <tr>
                                                <th className="px-4 py-2.5">Bursiyer</th>
                                                <th className="px-4 py-2.5">Üniversite / Bölüm</th>
                                                <th className="px-4 py-2.5 text-right">Aylık Burs</th>
                                                <th className="px-4 py-2.5 text-right">Ödenen Toplam</th>
                                                <th className="px-4 py-2.5 text-right">Atanma Tarihi</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100">
                                            {pa.students.map((st) => (
                                                <tr key={st.selectionId} className="hover:bg-slate-50">
                                                    <td className="px-4 py-2.5 font-semibold text-gray-900">
                                                        {st.displayName}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-gray-600">
                                                        {st.university || st.department ? (
                                                            <span className="inline-flex items-center gap-1">
                                                                <BookOpen className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                                                                {[st.university, st.department]
                                                                    .filter(Boolean)
                                                                    .join(" — ")}
                                                            </span>
                                                        ) : (
                                                            <span className="text-gray-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right font-semibold text-indigo-800 whitespace-nowrap">
                                                        {formatTL(st.monthlyAmount)}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right font-bold text-emerald-700 whitespace-nowrap">
                                                        {formatTL(st.totalPaid)}
                                                        {st.paymentCount > 0 && (
                                                            <span className="text-[11px] font-normal text-gray-400 ml-1">
                                                                ({st.paymentCount} ödeme)
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-2.5 text-right text-gray-500 whitespace-nowrap">
                                                        {new Date(st.selectedAt).toLocaleDateString("tr-TR")}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {/* ADMIN MODAL: Yeni Dönem Burs Kotası Aç */}
            {isAdmin && createModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-indigo-700 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <GraduationCap className="w-5 h-5" />
                                Yeni Dönem Burs Kotası Aç
                            </div>
                            <button type="button" onClick={() => setCreateModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateAllocation} className="p-6 space-y-4">
                            <p className="text-xs text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg p-3">
                                Seçilen dönem için bu Ev Fonuna özel burs dağıtım kotası oluşturulur ve mevcut <strong>Bursiyer Havuzu</strong> ile doğrudan bağlanır. Varsayılan dönem tutarı ve süresini bu ev için dilediğiniz gibi değiştirebilirsiniz.
                            </p>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Akademik Dönem *</label>
                                <select
                                    required
                                    value={newPeriodId}
                                    onChange={(e) => handleSeasonSelectChange(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-indigo-500"
                                >
                                    {unusedSeasons.map((s) => (
                                        <option key={s.id} value={s.id}>
                                            {s.period} (Varsayılan: {formatTL(s.defaultFundAmount)} × {s.defaultFundDuration} ay)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Aylık (TL) *</label>
                                    <input
                                        type="number"
                                        min={100}
                                        required
                                        value={newMonthlyAmount}
                                        onChange={(e) => setNewMonthlyAmount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Süre (Ay) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={12}
                                        required
                                        value={newDurationMonths}
                                        onChange={(e) => setNewDurationMonths(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Öğrenci *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        required
                                        value={newTargetCount}
                                        onChange={(e) => setNewTargetCount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between">
                                <span className="text-gray-600">Yıllık Toplam Burs Bütçesi:</span>
                                <strong className="text-indigo-950 text-sm">
                                    {formatTL(
                                        (Number(newMonthlyAmount) || 0) *
                                            (Number(newDurationMonths) || 0) *
                                            (Number(newTargetCount) || 0)
                                    )}
                                </strong>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setCreateModalOpen(false)} disabled={savingCreate}>
                                    Vazgeç
                                </Button>
                                <Button type="submit" disabled={savingCreate} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                                    {savingCreate ? "Oluşturuluyor..." : "Kotayı Oluştur"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ADMIN MODAL: Kotayı Düzenle */}
            {isAdmin && editAlloc && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-md overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-indigo-700 text-white">
                            <div className="font-bold">
                                {editAlloc.periodName} Dönemi Kotasını Düzenle
                            </div>
                            <button type="button" onClick={() => setEditAlloc(null)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateAllocation} className="p-6 space-y-4">
                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Aylık (TL) *</label>
                                    <input
                                        type="number"
                                        min={100}
                                        required
                                        value={editMonthlyAmount}
                                        onChange={(e) => setEditMonthlyAmount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Süre (Ay) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={12}
                                        required
                                        value={editDurationMonths}
                                        onChange={(e) => setEditDurationMonths(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Öğrenci *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        required
                                        value={editTargetCount}
                                        onChange={(e) => setEditTargetCount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-indigo-500"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setEditAlloc(null)} disabled={savingEdit}>
                                    Vazgeç
                                </Button>
                                <Button type="submit" disabled={savingEdit} className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold">
                                    {savingEdit ? "Kaydediliyor..." : "Güncelle"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}


"use client";

import { useState, useEffect } from "react";
import { X, Plus, Trash2, Landmark, Percent, Loader2, Building2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
    createPropertyFund,
    updatePropertyFund,
    type PropertyFundFormInput,
    type PropertyFundStatus,
    type AllocationRuleInput,
} from "@/lib/actions/property-funds";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

export interface BankAccountOption {
    id: string;
    bankName: string;
    accountName: string;
    iban: string | null;
}

export interface EditablePropertyFund {
    id: string;
    code: string;
    title: string;
    description: string | null;
    status: PropertyFundStatus;
    isOpenForParticipation: boolean;
    lotAmount: number;
    targetLotCount: number;
    targetCollectionDate: string | null;
    estimatedPurchaseDate: string | null;
    bankAccountId: string | null;
    ibanNote: string | null;
    allocationRules: { label: string; percentage: string; description: string | null }[];
}

export function PropertyFundFormModal({
    open,
    onClose,
    bankAccounts,
    initialData,
}: {
    open: boolean;
    onClose: () => void;
    bankAccounts: BankAccountOption[];
    initialData?: EditablePropertyFund | null;
}) {
    const router = useRouter();
    const isEdit = !!initialData;

    const [code, setCode] = useState("");
    const [title, setTitle] = useState("");
    const [description, setDescription] = useState("");
    const [status, setStatus] = useState<PropertyFundStatus>("planning");
    const [isOpenForParticipation, setIsOpenForParticipation] = useState(true);
    const [lotAmount, setLotAmount] = useState("250000");
    const [targetLotCount, setTargetLotCount] = useState("20");
    const [targetCollectionDate, setTargetCollectionDate] = useState("");
    const [estimatedPurchaseDate, setEstimatedPurchaseDate] = useState("");
    const [bankAccountId, setBankAccountId] = useState("");
    const [ibanNote, setIbanNote] = useState("");
    const [rules, setRules] = useState<AllocationRuleInput[]>([
        { label: "Vakıf Giderleri", percentage: "5", description: "" },
        { label: "Ev Amortisman ve Bakım Rezervi", percentage: "10", description: "" },
    ]);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (!open) return;
        if (initialData) {
            setCode(initialData.code);
            setTitle(initialData.title);
            setDescription(initialData.description || "");
            setStatus(initialData.status);
            setIsOpenForParticipation(initialData.isOpenForParticipation);
            setLotAmount(String(initialData.lotAmount));
            setTargetLotCount(String(initialData.targetLotCount));
            setTargetCollectionDate(
                initialData.targetCollectionDate ? initialData.targetCollectionDate.slice(0, 10) : ""
            );
            setEstimatedPurchaseDate(
                initialData.estimatedPurchaseDate ? initialData.estimatedPurchaseDate.slice(0, 10) : ""
            );
            setBankAccountId(initialData.bankAccountId || "");
            setIbanNote(initialData.ibanNote || "");
            setRules(
                initialData.allocationRules.length > 0
                    ? initialData.allocationRules.map((r) => ({
                          label: r.label,
                          percentage: r.percentage,
                          description: r.description || "",
                      }))
                    : []
            );
        } else {
            setCode("EV-001");
            setTitle("");
            setDescription("");
            setStatus("planning");
            setIsOpenForParticipation(true);
            setLotAmount("250000");
            setTargetLotCount("20");
            setTargetCollectionDate("");
            setEstimatedPurchaseDate("");
            setBankAccountId(bankAccounts[0]?.id || "");
            setIbanNote("");
            setRules([
                { label: "Vakıf Giderleri", percentage: "5", description: "" },
                { label: "Ev Amortisman ve Bakım Rezervi", percentage: "10", description: "" },
            ]);
        }
    }, [open, initialData, bankAccounts]);

    if (!open) return null;

    const parsedLotAmount = Math.max(0, parseInt(lotAmount) || 0);
    const parsedTargetLots = Math.max(0, parseInt(targetLotCount) || 0);
    const computedTarget = parsedLotAmount * parsedTargetLots;
    const selectedBank = bankAccounts.find((b) => b.id === bankAccountId);

    const addRuleRow = () => {
        setRules((prev) => [...prev, { label: "", percentage: "", description: "" }]);
    };

    const updateRuleRow = (idx: number, field: keyof AllocationRuleInput, value: string) => {
        setRules((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
    };

    const removeRuleRow = (idx: number) => {
        setRules((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        try {
            const payload: PropertyFundFormInput = {
                code,
                title,
                description,
                status,
                isOpenForParticipation,
                lotAmount: parsedLotAmount,
                targetLotCount: parsedTargetLots,
                targetCollectionDate: targetCollectionDate || null,
                estimatedPurchaseDate: estimatedPurchaseDate || null,
                bankAccountId: bankAccountId || null,
                ibanNote: ibanNote || null,
                allocationRules: rules,
            };

            const res = isEdit && initialData
                ? await updatePropertyFund(initialData.id, payload)
                : await createPropertyFund(payload);

            if (res.success) {
                toast.success(isEdit ? "Ev Fonu güncellendi." : "Yeni Ev Fonu oluşturuldu.");
                router.refresh();
                onClose();
            } else {
                toast.error(res.error || "İşlem başarısız.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 bg-[#1E3A5F] text-white">
                    <div className="flex items-center gap-2.5">
                        <Building2 className="w-5 h-5" />
                        <h2 className="text-lg font-bold">
                            {isEdit ? "Ev Fonunu Düzenle" : "Yeni Ev Alım Fonu Oluştur"}
                        </h2>
                    </div>
                    <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-white/10">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
                    {/* Kod & Başlık */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Fon / Alt Hesap Kodu *
                            </label>
                            <input
                                type="text"
                                required
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                placeholder="EV-001"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-mono uppercase focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Ev Fonu Adı *
                            </label>
                            <input
                                type="text"
                                required
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Örn: FBİAD 1. Kalıcı Burs Evi"
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Açıklama (Katılımcılara Gösterilir)
                        </label>
                        <textarea
                            rows={2}
                            value={description}
                            onChange={(e) => setDescription(e.target.value)}
                            placeholder="Bugünkü bağışınız ile hayat boyu yardım... Projenin hedefi ve kapsamı."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none resize-none"
                        />
                    </div>

                    {/* Durum & Katılıma Açık */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Ev Fonu Aşaması (Renk Skalası)
                            </label>
                            <select
                                value={status}
                                onChange={(e) => setStatus(e.target.value as PropertyFundStatus)}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            >
                                <option value="planning">⚪ Beyaz — Planlama / Para Toplama</option>
                                <option value="searching">🟡 Sarı — Para Toplandı, Ev Bakılıyor</option>
                                <option value="purchased">🟢 Yeşil — Ev Alındı</option>
                                <option value="active">🔵 Mavi — Kiraya Verildi & Burs Vermeye Hazır</option>
                            </select>
                        </div>

                        <div className="flex items-center justify-between sm:justify-start sm:gap-3 pt-4 sm:pt-5">
                            <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={isOpenForParticipation}
                                    onChange={(e) => setIsOpenForParticipation(e.target.checked)}
                                    className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                                <span className="text-sm font-semibold text-gray-800">
                                    Yeni Katılıma (Lot Alımına) Açık
                                </span>
                            </label>
                        </div>
                    </div>

                    {/* Lot & Hedef Bilgileri */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                1 Lot Tutarı (₺) *
                            </label>
                            <input
                                type="number"
                                required
                                min={1000}
                                step={1000}
                                value={lotAmount}
                                onChange={(e) => setLotAmount(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Hedef Lot Sayısı *
                            </label>
                            <input
                                type="number"
                                required
                                min={1}
                                value={targetLotCount}
                                onChange={(e) => setTargetLotCount(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Hesaplanan Hedef Tutar
                            </label>
                            <div className="w-full px-3 py-2 bg-emerald-50 border border-emerald-200 rounded-lg text-sm font-bold text-emerald-800">
                                {computedTarget.toLocaleString("tr-TR")} ₺
                            </div>
                        </div>
                    </div>

                    {/* Tarihler */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Hedeflenen Para Toplama Tarihi
                            </label>
                            <input
                                type="date"
                                value={targetCollectionDate}
                                onChange={(e) => setTargetCollectionDate(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Tahmini Ev Alım Tarihi
                            </label>
                            <input
                                type="date"
                                value={estimatedPurchaseDate}
                                onChange={(e) => setEstimatedPurchaseDate(e.target.value)}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>

                    {/* Banka Hesabı / IBAN Seçimi */}
                    <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-bold text-blue-900">
                            <Landmark className="w-4 h-4 text-blue-600" />
                            Fona Ait Banka Hesabı ve IBAN Bilgileri
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                Vakıf Banka Hesabı (Banka Hesapları Modülünden)
                            </label>
                            <select
                                value={bankAccountId}
                                onChange={(e) => setBankAccountId(e.target.value)}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            >
                                <option value="">— Hesap Seçiniz —</option>
                                {bankAccounts.map((b) => (
                                    <option key={b.id} value={b.id}>
                                        {b.bankName} — {b.accountName} {b.iban ? `(${b.iban})` : ""}
                                    </option>
                                ))}
                            </select>
                            {bankAccounts.length === 0 && (
                                <p className="text-[11px] text-amber-700 mt-1">
                                    Henüz tanımlı banka hesabı yok. Bütçe &rarr; Banka Hesapları ekranından hesap ekleyebilirsiniz.
                                </p>
                            )}
                        </div>

                        {selectedBank && (
                            <div className="bg-white rounded-lg p-2.5 border border-blue-200 text-xs space-y-0.5">
                                <div className="font-bold text-gray-900">
                                    {selectedBank.bankName} — {selectedBank.accountName}
                                </div>
                                <div className="font-mono text-blue-800">{selectedBank.iban || "IBAN tanımlanmamış"}</div>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                EFT / Havale Açıklama Notu (Katılımcıya Yönlendirme)
                            </label>
                            <input
                                type="text"
                                value={ibanNote}
                                onChange={(e) => setIbanNote(e.target.value)}
                                placeholder={`Örn: Açıklamaya "${code} - Ad Soyad" yazınız.`}
                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>

                    {/* Satır Satır Oransal Kesinti Politikası */}
                    <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 text-sm font-bold text-gray-900">
                                <Percent className="w-4 h-4 text-indigo-600" />
                                Kira Geliri Kesinti Oranları (Bilgilendirme — Satır Satır)
                            </div>
                            <button
                                type="button"
                                onClick={addRuleRow}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 px-2.5 py-1 rounded-lg bg-white border border-blue-200 hover:bg-blue-50"
                            >
                                <Plus className="w-3.5 h-3.5" />
                                Satır Ekle
                            </button>
                        </div>

                        {rules.length === 0 ? (
                            <p className="text-xs text-gray-500 italic">
                                Kesinti satırı eklenmedi. &ldquo;Satır Ekle&rdquo; ile ekleyebilirsiniz.
                            </p>
                        ) : (
                            <div className="space-y-2">
                                {rules.map((r, idx) => (
                                    <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                                        <input
                                            type="text"
                                            value={r.label}
                                            onChange={(e) => updateRuleRow(idx, "label", e.target.value)}
                                            placeholder="Kesinti Adı (Örn: Vakıf Giderleri)"
                                            className="col-span-6 px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                                        />
                                        <div className="col-span-2 relative">
                                            <input
                                                type="text"
                                                value={r.percentage}
                                                onChange={(e) => updateRuleRow(idx, "percentage", e.target.value)}
                                                placeholder="5"
                                                className="w-full pl-2.5 pr-6 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                                            />
                                            <span className="absolute right-2 top-1.5 text-xs text-gray-500">%</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={r.description || ""}
                                            onChange={(e) => updateRuleRow(idx, "description", e.target.value)}
                                            placeholder="Kısa not (opsiyonel)"
                                            className="col-span-3 px-2.5 py-1.5 bg-white border border-gray-300 rounded-lg text-xs focus:ring-2 focus:ring-blue-500 outline-none"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeRuleRow(idx)}
                                            className="col-span-1 flex items-center justify-center p-1.5 text-red-500 hover:bg-red-50 rounded-lg"
                                            title="Satırı sil"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Footer */}
                    <div className="flex items-center justify-end gap-2 pt-3 border-t border-gray-200">
                        <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
                            Vazgeç
                        </Button>
                        <Button
                            type="submit"
                            disabled={saving}
                            className="bg-[#1E3A5F] hover:bg-[#162d4a] text-white"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                    Kaydediliyor...
                                </>
                            ) : isEdit ? (
                                "Değişiklikleri Kaydet"
                            ) : (
                                "Ev Fonunu Oluştur"
                            )}
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}


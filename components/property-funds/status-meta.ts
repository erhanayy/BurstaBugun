import type { PropertyFundStatus } from "@/lib/actions/property-funds";

export const HOUSE_STATUS_META: Record<
    PropertyFundStatus,
    {
        label: string;
        shortLabel: string;
        tooltip: string;
        roofStroke: string;
        roofFill: string;
        bodyBorder: string;
        bodyBg: string;
        badgeBg: string;
        dotClass: string;
    }
> = {
    planning: {
        label: "Planlama / Para Toplama",
        shortLabel: "Planlama",
        tooltip: "Beyaz: Planlama ve para toplama aşamasında. Lot alımları ve EFT/Havale katkıları devam ediyor.",
        roofStroke: "#94A3B8",
        roofFill: "#F8FAFC",
        bodyBorder: "border-slate-300",
        bodyBg: "bg-white",
        badgeBg: "bg-slate-100 text-slate-700 border-slate-300",
        dotClass: "bg-white border-2 border-slate-400",
    },
    searching: {
        label: "Para Toplandı, Ev Bakılıyor",
        shortLabel: "Ev Bakılıyor",
        tooltip: "Sarı: Hedef tutar toplandı, vakıf yönetimi uygun evi araştırıyor.",
        roofStroke: "#F59E0B",
        roofFill: "#FEF3C7",
        bodyBorder: "border-amber-400",
        bodyBg: "bg-amber-50/40",
        badgeBg: "bg-amber-100 text-amber-800 border-amber-300",
        dotClass: "bg-amber-400 border-2 border-amber-500",
    },
    purchased: {
        label: "Ev Alındı",
        shortLabel: "Ev Alındı",
        tooltip: "Yeşil: Ev satın alındı, 1'e 1 eşlendi ve kiralama sürecine hazırlanıyor.",
        roofStroke: "#10B981",
        roofFill: "#D1FAE5",
        bodyBorder: "border-emerald-500",
        bodyBg: "bg-emerald-50/40",
        badgeBg: "bg-emerald-100 text-emerald-800 border-emerald-300",
        dotClass: "bg-emerald-500 border-2 border-emerald-600",
    },
    active: {
        label: "Kiraya Verildi & Burs Vermeye Hazır",
        shortLabel: "Kirada / Aktif",
        tooltip: "Mavi: Ev kiraya verildi, kira gelirleri ile her dönem bursiyer fonlamaya hazır.",
        roofStroke: "#2563EB",
        roofFill: "#DBEAFE",
        bodyBorder: "border-blue-500",
        bodyBg: "bg-blue-50/40",
        badgeBg: "bg-blue-100 text-blue-800 border-blue-300",
        dotClass: "bg-blue-600 border-2 border-blue-700",
    },
};

export const PARTICIPANT_COLOR_META = {
    white: {
        label: "Davet Edildi",
        tooltip: "Beyaz: Davet gönderildi, henüz katılım sözleşmesini imzalamadı.",
        dotClass: "bg-white border-2 border-slate-400",
        badgeClass: "bg-white text-slate-700 border-slate-300",
        rowClass: "bg-white hover:bg-slate-50",
    },
    yellow: {
        label: "Sözleşme İmzalandı",
        tooltip: "Sarı: Katılım sözleşmesini imzaladı; ödeme bekleniyor veya kısmi taksit gönderildi.",
        dotClass: "bg-amber-400 border-2 border-amber-500",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
        rowClass: "bg-amber-50/50 hover:bg-amber-50",
    },
    green: {
        label: "Ödeme Tamamlandı",
        tooltip: "Yeşil: Taahhüt ettiği lot tutarının tamamını onaylı dekontlarla ödedi.",
        dotClass: "bg-emerald-500 border-2 border-emerald-600",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
        rowClass: "bg-emerald-50/50 hover:bg-emerald-50",
    },
} as const;

export type ParticipationPaymentStatus = "committed" | "partial" | "paid";

export function computeParticipationStatus(
    approvedSum: number,
    committedAmount: number
): ParticipationPaymentStatus {
    if (committedAmount > 0 && approvedSum >= committedAmount) {
        return "paid";
    }
    if (approvedSum > 0) {
        return "partial";
    }
    return "committed";
}

export function formatPhoneForWhatsapp(phone: string | null | undefined): string | null {
    if (!phone) return null;
    let clean = phone.replace(/\D/g, "");
    if (clean.startsWith("0090")) {
        clean = clean.substring(2);
    } else if (clean.startsWith("090")) {
        clean = clean.substring(1);
    } else if (clean.startsWith("90")) {
        // already formatted
    } else if (clean.startsWith("05")) {
        clean = "9" + clean;
    } else if (clean.startsWith("5")) {
        clean = "90" + clean;
    }
    return clean.length >= 10 ? clean : null;
}

export function buildPropertyFundWhatsappMessage(params: {
    fullName: string;
    fundTitle: string;
    fundCode: string;
    lotCount: number;
    committedAmount: number;
    approvedPaidAmount: number;
    remainingAmount: number;
    bankName?: string | null;
    accountName?: string | null;
    iban?: string | null;
    ibanNote?: string | null;
    tenantName?: string | null;
    fundUrl?: string;
}): string {
    const formatTL = (val: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(val) + " ₺";
    const tenantLabel = params.tenantName || "FBİAD Vakfı";

    const bankLines = params.iban
        ? `🏦 Fona Özel Banka Hesabı (EFT / Havale):
Banka: ${params.bankName || "-"}
Hesap Adı: ${params.accountName || "-"}
IBAN: ${params.iban}${params.ibanNote ? `\nAçıklama Notu: ${params.ibanNote}` : ""}`
        : `🏦 Ödeme hesap bilgilerine portal üzerinden ulaşabilirsiniz.`;

    return `Sayın ${params.fullName},

${tenantLabel} "${params.fundTitle}" (${params.fundCode}) Kalıcı Burs Evi programına ${params.lotCount} lot ile katılarak verdiğiniz değerli destek için sonsuz teşekkür ederiz.

📌 Katılım Özetiniz:
• Toplam Taahhüt: ${formatTL(params.committedAmount)}
• Onaylı Ödemeniz: ${formatTL(params.approvedPaidAmount)}
• Kalan Bakiye: ${formatTL(params.remainingAmount)}

${bankLines}

📎 Havale/EFT işleminizin ardından dekontunuzu portal üzerinden kolayca yükleyebilirsiniz:
${params.fundUrl || "https://burs.fbiadvakfi.org/dashboard/property-funds"}

"Bugünkü Bağışınız ile Hayat Boyu Yardım" — Geleceğimiz olan gençler adına kıymetli destekleriniz için teşekkür ederiz.
${tenantLabel} Yönetimi`;
}

export function buildPropertyFundInviteWhatsappMessage(params: {
    inviteeName?: string | null;
    fundTitle: string;
    fundCode: string;
    lotAmount: number;
    targetLotCount: number;
    targetAmount: number;
    targetCollectionDate?: string | null;
    estimatedPurchaseDate?: string | null;
    customMessage?: string | null;
    tenantName?: string | null;
    baseUrl?: string;
}): string {
    const formatTL = (val: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(val) + " ₺";
    const fmtDate = (iso?: string | null) =>
        iso ? new Date(iso).toLocaleDateString("tr-TR") : "Belirlenecek";
    const tenantLabel = params.tenantName || "FBİAD Vakfı";
    const rootUrl = (params.baseUrl || "https://burs.fbiadvakfi.org").replace(/\/+$/, "");
    const greeting = params.inviteeName?.trim()
        ? `Sayın ${params.inviteeName.trim()},`
        : "Değerli Bursverenimiz,";

    const personalNoteBlock = params.customMessage?.trim()
        ? `\n💬 ${params.customMessage.trim()}\n`
        : "";

    return `${greeting}

🏠 *${tenantLabel} — Sürdürülebilir Kalıcı Burs Evi Programı*
✨ _"Bugünkü Bağışınız ile Hayat Boyu Yardım"_

Vakfımız adına satın alınacak gayrimenkulün kira gelirleriyle her yıl yeni gençlerimizin eğitimine kalıcı destek olacağımız *${params.fundTitle} (${params.fundCode})* projesine sizi de kurucu katılımcılarımız arasında görmekten onur duyarız.${personalNoteBlock}
📌 *Fon Özeti:*
• 1 Lot Katılım Tutarı: ${formatTL(params.lotAmount)}
• Hedef Fon Tutarı: ${formatTL(params.targetAmount)} (${params.targetLotCount} Lot)
• Hedef Para Toplama Tarihi: ${fmtDate(params.targetCollectionDate)}
• Tahmini Ev Alım Tarihi: ${fmtDate(params.estimatedPurchaseDate)}

Dilerseniz kendi adınıza, dilerseniz bir sevdiğinizin anısına 1 veya daha fazla lot ile katılabilirsiniz. Detayları incelemek ve katılım sözleşmesini onaylamak için:

🔑 *Daha önce sisteme giriş yaptıysanız (Giriş Yap):*
${rootUrl}/login

📝 *İlk defa giriş yapıyorsanız (Yeni Kayıt):*
${rootUrl}/register

_(Giriş yaptıktan sonra sol menüdeki *Burs Fonları → Ev Fonları* ekranından projeye katılabilirsiniz.)_

Geleceğimiz olan gençler adına kıymetli destekleriniz için sonsuz teşekkür ederiz.
*${tenantLabel} Yönetimi*`;
}

// ============================================================
// FAZ C: Alım Bilançosu, Gelir-Gider Kategorileri & KVKK Yardımcıları
// ============================================================

export type LedgerCategoryGroup = "acquisition" | "rent" | "operating" | "scholarship" | "transfer";

export const LEDGER_CATEGORY_META: Record<
    string,
    {
        label: string;
        direction: "income" | "expense";
        group: LedgerCategoryGroup;
        badgeClass: string;
    }
> = {
    // Alım Bilançosu
    purchase_price: {
        label: "Ev Satın Alma Bedeli",
        direction: "expense",
        group: "acquisition",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    },
    title_deed_fee: {
        label: "Tapu Harcı & Döner Sermaye",
        direction: "expense",
        group: "acquisition",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    },
    broker_fee: {
        label: "Emlakçı / Aracılık Komisyonu",
        direction: "expense",
        group: "acquisition",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    },
    notary_fee: {
        label: "Noter & Ekspertiz Gideri",
        direction: "expense",
        group: "acquisition",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    },
    renovation: {
        label: "Tadilat & Demirbaş Gideri",
        direction: "expense",
        group: "acquisition",
        badgeClass: "bg-slate-100 text-slate-800 border-slate-300",
    },
    // Gelirler
    rent_income: {
        label: "Aylık Kira Geliri",
        direction: "income",
        group: "rent",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    },
    other_income: {
        label: "Diğer Gelir / Katkı",
        direction: "income",
        group: "rent",
        badgeClass: "bg-emerald-100 text-emerald-800 border-emerald-300",
    },
    // İşletme & Vergiler
    property_tax: {
        label: "Yıllık Emlak Vergisi",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    },
    income_tax: {
        label: "Kira Gelir Vergisi",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-rose-100 text-rose-800 border-rose-300",
    },
    dask_insurance: {
        label: "DASK & Konut Sigortası",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    },
    maintenance: {
        label: "Bakım, Onarım & Aidat",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-amber-100 text-amber-800 border-amber-300",
    },
    foundation_overhead: {
        label: "Vakıf Gider Payı",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-300",
    },
    depreciation_reserve: {
        label: "Ev Amortisman / Rezerv Payı",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-indigo-100 text-indigo-800 border-indigo-300",
    },
    other_expense: {
        label: "Diğer Gider",
        direction: "expense",
        group: "operating",
        badgeClass: "bg-gray-100 text-gray-800 border-gray-300",
    },
    // Burslar
    scholarship_payout: {
        label: "Bursiyer Ödemesi",
        direction: "expense",
        group: "scholarship",
        badgeClass: "bg-blue-100 text-blue-800 border-blue-300",
    },
    // Fonlar Arası Transfer
    fund_transfer_in: {
        label: "Başka Ev Fonundan Aktarım (+)",
        direction: "income",
        group: "transfer",
        badgeClass: "bg-teal-100 text-teal-800 border-teal-300",
    },
    fund_transfer_out: {
        label: "Başka Ev Fonuna Aktarım (-)",
        direction: "expense",
        group: "transfer",
        badgeClass: "bg-orange-100 text-orange-800 border-orange-300",
    },
};

export interface PropertyMediaItem {
    url: string;
    name: string;
    uploadedAt?: string;
}

export interface LedgerEntrySummaryInput {
    direction: "income" | "expense";
    category: string;
    amount: number;
}

export function computeLedgerSummary(
    entries: LedgerEntrySummaryInput[],
    totalApprovedDonations: number = 0
) {
    let totalIncome = 0;
    let totalExpense = 0;
    let rentIncome = 0;
    let acquisitionExpenses = 0;
    let operatingExpenses = 0;
    let scholarshipPayouts = 0;
    let transferIn = 0;
    let transferOut = 0;

    for (const e of entries) {
        const amt = Number(e.amount) || 0;
        const meta = LEDGER_CATEGORY_META[e.category];
        if (e.direction === "income") {
            totalIncome += amt;
            if (e.category === "fund_transfer_in") {
                transferIn += amt;
            } else {
                rentIncome += amt;
            }
        } else {
            totalExpense += amt;
            if (meta?.group === "acquisition") {
                acquisitionExpenses += amt;
            } else if (e.category === "scholarship_payout") {
                scholarshipPayouts += amt;
            } else if (e.category === "fund_transfer_out") {
                transferOut += amt;
            } else {
                operatingExpenses += amt;
            }
        }
    }

    return {
        totalIncome,
        totalExpense,
        rentIncome,
        acquisitionExpenses,
        operatingExpenses,
        scholarshipPayouts,
        transferIn,
        transferOut,
        netLedgerBalance: totalIncome - totalExpense,
        overallCashBalance: totalApprovedDonations + totalIncome - totalExpense,
        acquisitionRemainingCash: totalApprovedDonations - acquisitionExpenses,
    };
}

export interface RawPropertyLease {
    id: string;
    tenantFullName: string;
    tenantTc: string | null;
    tenantPhone: string | null;
    tenantEmail: string | null;
    monthlyRent: number;
    depositAmount: number;
    startDate: Date | string;
    endDate: Date | string | null;
    contractFileUrl: string | null;
    isCurrent: boolean;
    notes: string | null;
}

export interface SanitizedPropertyLease {
    id: string;
    monthlyRent: number;
    depositAmount: number;
    startDate: string;
    endDate: string | null;
    isCurrent: boolean;
    // Admin-only KVKK fields (strictly null for non-admin viewers)
    tenantFullName: string | null;
    tenantTc: string | null;
    tenantPhone: string | null;
    tenantEmail: string | null;
    contractFileUrl: string | null;
    notes: string | null;
}

export function sanitizeLeaseForViewer(
    lease: RawPropertyLease,
    isAdmin: boolean
): SanitizedPropertyLease {
    const startIso =
        lease.startDate instanceof Date ? lease.startDate.toISOString() : String(lease.startDate);
    const endIso =
        lease.endDate == null
            ? null
            : lease.endDate instanceof Date
            ? lease.endDate.toISOString()
            : String(lease.endDate);

    if (!isAdmin) {
        return {
            id: lease.id,
            monthlyRent: lease.monthlyRent,
            depositAmount: lease.depositAmount,
            startDate: startIso,
            endDate: endIso,
            isCurrent: lease.isCurrent,
            tenantFullName: null,
            tenantTc: null,
            tenantPhone: null,
            tenantEmail: null,
            contractFileUrl: null,
            notes: null,
        };
    }

    return {
        id: lease.id,
        monthlyRent: lease.monthlyRent,
        depositAmount: lease.depositAmount,
        startDate: startIso,
        endDate: endIso,
        isCurrent: lease.isCurrent,
        tenantFullName: lease.tenantFullName,
        tenantTc: lease.tenantTc,
        tenantPhone: lease.tenantPhone,
        tenantEmail: lease.tenantEmail,
        contractFileUrl: lease.contractFileUrl,
        notes: lease.notes,
    };
}

// ============================================================
// FAZ D: Çok Yıllı Havuz Köprüsü (Non-Null Guard) & Bütçe Özeti
// ============================================================

export function buildBridgedFundPayload(params: {
    tenantId: string;
    ownerId: string;
    propertyFundId: string;
    propertyFundCode: string;
    propertyFundTitle: string;
    periodId: string;
    periodName: string;
    monthlyAmount: number;
    durationMonths: number;
    targetStudentCount: number;
    startDate?: Date | null;
    endDate?: Date | null;
}) {
    const start = params.startDate || new Date();
    const end =
        params.endDate ||
        new Date(start.getTime() + Math.max(1, params.durationMonths) * 30 * 24 * 60 * 60 * 1000);

    return {
        tenantId: params.tenantId,
        ownerId: params.ownerId,
        propertyFundId: params.propertyFundId,
        title: `${params.propertyFundTitle} (${params.periodName})`,
        description: `${params.propertyFundCode} Ev Fonu kira gelirlerinden karşılanan ${params.periodName} dönemi burs kotası`,
        period: params.periodId,
        monthlyLimit: params.monthlyAmount,
        durationMonths: params.durationMonths,
        yearlyLimit: params.monthlyAmount * params.durationMonths * params.targetStudentCount,
        targetStudentCount: params.targetStudentCount,
        startDate: start,
        endDate: end,
        paymentMethod: "wire_transfer" as const,
        collectedAmount: 0,
        distributedAmount: 0,
        isActive: true,
        publishOnWebsite: false,
        showOwnerName: false,
    };
}

export function extractStudentAcademicInfo(answersJson: string | null | undefined): {
    university: string | null;
    department: string | null;
} {
    if (!answersJson) return { university: null, department: null };
    try {
        const parsed = JSON.parse(answersJson);
        if (!parsed || typeof parsed !== "object") return { university: null, department: null };
        let university: string | null = null;
        let department: string | null = null;

        for (const [k, v] of Object.entries(parsed)) {
            if (typeof v !== "string" || !v.trim()) continue;
            const lk = k.toLocaleLowerCase("tr-TR");
            if (!university && (lk.includes("üniversite") || lk.includes("universite") || lk.includes("okul"))) {
                university = v.trim();
            } else if (!department && (lk.includes("bölüm") || lk.includes("bolum") || lk.includes("fakülte") || lk.includes("fakulte"))) {
                department = v.trim();
            }
        }
        return { university, department };
    } catch {
        return { university: null, department: null };
    }
}





"use client";

import { useState, useMemo, Fragment } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
    ArrowLeft,
    Landmark,
    Copy,
    Check,
    Users,
    Building2,
    PieChart,
    GraduationCap,
    Plus,
    UserPlus,
    Edit3,
    BellPlus,
    CheckCircle2,
    Percent,
    Calendar,
    Heart,
    Shield,
    X,
    Loader2,
    FileText,
    Eye,
    EyeOff,
    Lock,
    AlertCircle,
    Search,
    Upload,
    Clock,
    XCircle,
    Banknote,
    MessageCircle,
    Mail,
    ChevronDown,
    ChevronRight,
    ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { toast } from "sonner";
import {
    joinPropertyFund,
    inviteToPropertyFund,
    sendPropertyFundInvitationEmail,
    updateParticipationPrivacy,
    submitPropertyFundWaitlist,
    submitPropertyFundReceipt,
    recordPropertyFundPaymentByAdmin,
    reviewPropertyFundPayment,
    sendPropertyFundReminderEmail,
    type getPropertyFundDetailData,
} from "@/lib/actions/property-funds";
import {
    HOUSE_STATUS_META,
    PARTICIPANT_COLOR_META,
    formatPhoneForWhatsapp,
    buildPropertyFundWhatsappMessage,
    buildPropertyFundInviteWhatsappMessage,
} from "@/components/property-funds/status-meta";
import { PropertyFundFormModal } from "@/components/property-funds/property-fund-form-modal";
import { PropertyAssetTab } from "@/components/property-funds/property-asset-tab";
import { PropertyLedgerTab } from "@/components/property-funds/property-ledger-tab";
import { PropertyStudentsTab } from "@/components/property-funds/property-students-tab";

type DetailPayload = NonNullable<Awaited<ReturnType<typeof getPropertyFundDetailData>>>;

function ColorDotWithTooltip({
    dotClass,
    tooltip,
    label,
}: {
    dotClass: string;
    tooltip: string;
    label?: string;
}) {
    return (
        <span className="relative group inline-flex items-center gap-1.5 cursor-help" title={tooltip}>
            <span className={`w-3.5 h-3.5 rounded-full inline-block shrink-0 ${dotClass}`} />
            {label && <span className="text-xs font-semibold">{label}</span>}
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-40 w-56 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] font-normal leading-snug shadow-lg text-center">
                {tooltip}
            </span>
        </span>
    );
}

export function PropertyFundDetailClient({ data }: { data: DetailPayload }) {
    const router = useRouter();
    const { fund, stats, isAdmin, canSeeFullDetails, isCurrentUserParticipant } = data;
    const meta = HOUSE_STATUS_META[fund.status];

    const [activeTab, setActiveTab] = useState<"participants" | "property" | "ledger" | "students">(
        "participants"
    );
    const [copiedIban, setCopiedIban] = useState(false);

    // Modals
    const [editModalOpen, setEditModalOpen] = useState(false);
    const [joinModalOpen, setJoinModalOpen] = useState(false);
    const [inviteModalOpen, setInviteModalOpen] = useState(false);
    const [privacyEditPart, setPrivacyEditPart] = useState<DetailPayload["participations"][number] | null>(
        null
    );

    // Waitlist state
    const [waitlistSaving, setWaitlistSaving] = useState(false);

    // Join Modal Form State
    const [lotCount, setLotCount] = useState(1);
    const [onBehalfOf, setOnBehalfOf] = useState(false);
    const [onBehalfOfName, setOnBehalfOfName] = useState("");
    const [onBehalfOfNote, setOnBehalfOfNote] = useState("");
    const [nameVisibility, setNameVisibility] = useState<"full" | "initials">("full");
    const [amountVisibility, setAmountVisibility] = useState<"visible" | "hidden">("visible");
    const [acceptedContract, setAcceptedContract] = useState(false);
    const [joining, setJoining] = useState(false);

    // Invite Modal Form State (2-Step: Save first, then Email / WhatsApp active)
    const [savedInvitationId, setSavedInvitationId] = useState<string | null>(null);
    const [inviteSearch, setInviteSearch] = useState("");
    const [selectedInviteUserId, setSelectedInviteUserId] = useState<string>("");
    const [inviteeName, setInviteeName] = useState("");
    const [inviteeEmail, setInviteeEmail] = useState("");
    const [inviteePhone, setInviteePhone] = useState("");
    const [inviteCustomMsg, setInviteCustomMsg] = useState("");
    const [inviting, setInviting] = useState(false);
    const [sendingInviteEmailId, setSendingInviteEmailId] = useState<string | null>(null);

    // Privacy Edit State
    const [editNameVis, setEditNameVis] = useState<"full" | "initials">("full");
    const [editAmountVis, setEditAmountVis] = useState<"visible" | "hidden">("visible");
    const [savingPrivacy, setSavingPrivacy] = useState(false);

    // FAZ B: Expanded 1-to-N payments rows
    const [expandedPartIds, setExpandedPartIds] = useState<Record<string, boolean>>({});

    // FAZ B: Participant Receipt Upload Modal
    const myParticipations = useMemo(
        () => data.participations.filter((p) => p.isOwner),
        [data.participations]
    );
    const [receiptModalOpen, setReceiptModalOpen] = useState(false);
    const [receiptPartId, setReceiptPartId] = useState("");
    const [receiptAmount, setReceiptAmount] = useState("");
    const [receiptDate, setReceiptDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [receiptUrl, setReceiptUrl] = useState("");
    const [receiptFileName, setReceiptFileName] = useState("");
    const [receiptNotes, setReceiptNotes] = useState("");
    const [uploadingReceiptFile, setUploadingReceiptFile] = useState(false);
    const [submittingReceipt, setSubmittingReceipt] = useState(false);

    // FAZ B: Admin Direct Payment Modal
    const [adminPayPart, setAdminPayPart] = useState<DetailPayload["participations"][number] | null>(null);
    const [adminPayAmount, setAdminPayAmount] = useState("");
    const [adminPayDate, setAdminPayDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [adminPayReceiptUrl, setAdminPayReceiptUrl] = useState("");
    const [adminPayFileName, setAdminPayFileName] = useState("");
    const [adminPayNotes, setAdminPayNotes] = useState("");
    const [uploadingAdminFile, setUploadingAdminFile] = useState(false);
    const [submittingAdminPay, setSubmittingAdminPay] = useState(false);

    // FAZ B: Pending Receipt Review (Approve / Reject)
    const [reviewingPaymentId, setReviewingPaymentId] = useState<string | null>(null);
    const [rejectTargetPayment, setRejectTargetPayment] = useState<{
        id: string;
        userName: string;
        amount: number;
    } | null>(null);
    const [rejectionReason, setRejectionReason] = useState("");

    // FAZ B: Email Reminder Confirm Modal
    const [emailReminderPart, setEmailReminderPart] = useState<
        DetailPayload["participations"][number] | null
    >(null);
    const [sendingReminderEmail, setSendingReminderEmail] = useState(false);

    const toggleExpandPart = (id: string) => {
        setExpandedPartIds((prev) => ({ ...prev, [id]: !prev[id] }));
    };

    const openReceiptModal = (targetPart?: DetailPayload["participations"][number]) => {
        const chosen =
            targetPart ||
            myParticipations.find((p) => (p.remainingAmount || 0) > 0) ||
            myParticipations[0];
        if (!chosen) return;
        setReceiptPartId(chosen.id);
        setReceiptAmount(
            chosen.remainingAmount && chosen.remainingAmount > 0
                ? String(chosen.remainingAmount)
                : String(chosen.committedAmount || fund.lotAmount)
        );
        setReceiptDate(new Date().toISOString().slice(0, 10));
        setReceiptUrl("");
        setReceiptFileName("");
        setReceiptNotes("");
        setReceiptModalOpen(true);
    };

    const openAdminPayModal = (part: DetailPayload["participations"][number]) => {
        setAdminPayPart(part);
        setAdminPayAmount(
            part.remainingAmount && part.remainingAmount > 0
                ? String(part.remainingAmount)
                : String(part.committedAmount || fund.lotAmount)
        );
        setAdminPayDate(new Date().toISOString().slice(0, 10));
        setAdminPayReceiptUrl("");
        setAdminPayFileName("");
        setAdminPayNotes("");
    };

    const handleUploadFile = async (
        file: File,
        mode: "participant" | "admin"
    ) => {
        if (file.size > 10 * 1024 * 1024) {
            toast.error("Dosya boyutu en fazla 10 MB olabilir.");
            return;
        }
        if (mode === "participant") setUploadingReceiptFile(true);
        else setUploadingAdminFile(true);

        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/upload", { method: "POST", body: fd });
            const json = await res.json();
            if (!res.ok || !json.url) {
                toast.error(json.error || "Dekont yüklenemedi.");
                return;
            }
            if (mode === "participant") {
                setReceiptUrl(json.url);
                setReceiptFileName(file.name);
            } else {
                setAdminPayReceiptUrl(json.url);
                setAdminPayFileName(file.name);
            }
            toast.success("Dekont dosyası yüklendi.");
        } catch {
            toast.error("Dosya yüklenirken bağlantı hatası oluştu.");
        } finally {
            if (mode === "participant") setUploadingReceiptFile(false);
            else setUploadingAdminFile(false);
        }
    };

    const handleSubmitReceipt = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!receiptPartId) {
            toast.error("Lütfen katılım kaydını seçiniz.");
            return;
        }
        const amt = Number(receiptAmount);
        if (!amt || amt <= 0) {
            toast.error("Geçerli bir tutar giriniz.");
            return;
        }
        setSubmittingReceipt(true);
        try {
            const res = await submitPropertyFundReceipt({
                participationId: receiptPartId,
                amount: amt,
                paymentDate: receiptDate,
                receiptUrl: receiptUrl || null,
                notes: receiptNotes || null,
            });
            if (res.success) {
                toast.success("Dekontunuz alındı ve yönetici onayına iletildi.");
                setReceiptModalOpen(false);
                setExpandedPartIds((prev) => ({ ...prev, [receiptPartId]: true }));
                router.refresh();
            } else {
                toast.error(res.error || "Dekont kaydedilemedi.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setSubmittingReceipt(false);
        }
    };

    const handleSubmitAdminPayment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!adminPayPart) return;
        const amt = Number(adminPayAmount);
        if (!amt || amt <= 0) {
            toast.error("Geçerli bir tahsilat tutarı giriniz.");
            return;
        }
        setSubmittingAdminPay(true);
        try {
            const res = await recordPropertyFundPaymentByAdmin({
                participationId: adminPayPart.id,
                amount: amt,
                paymentDate: adminPayDate,
                receiptUrl: adminPayReceiptUrl || null,
                notes: adminPayNotes || null,
            });
            if (res.success) {
                toast.success(
                    res.newStatus === "paid"
                        ? "Tahsilat işlendi! Katılımcı ödemesi tamamlandı (Yeşil)."
                        : "Tahsilat onaylı olarak işlendi."
                );
                const partId = adminPayPart.id;
                setAdminPayPart(null);
                setExpandedPartIds((prev) => ({ ...prev, [partId]: true }));
                router.refresh();
            } else {
                toast.error(res.error || "Tahsilat işlenemedi.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setSubmittingAdminPay(false);
        }
    };

    const handleApproveReceipt = async (paymentId: string) => {
        setReviewingPaymentId(paymentId);
        try {
            const res = await reviewPropertyFundPayment({
                paymentId,
                decision: "approve",
            });
            if (res.success) {
                toast.success(
                    res.newStatus === "paid"
                        ? "Dekont onaylandı! Katılımcı statüsü Yeşil (Tamamlandı) oldu."
                        : "Dekont onaylandı ve katılımcıya bildirim gönderildi."
                );
                router.refresh();
            } else {
                toast.error(res.error || "Dekont onaylanamadı.");
            }
        } finally {
            setReviewingPaymentId(null);
        }
    };

    const handleConfirmRejectReceipt = async () => {
        if (!rejectTargetPayment) return;
        setReviewingPaymentId(rejectTargetPayment.id);
        try {
            const res = await reviewPropertyFundPayment({
                paymentId: rejectTargetPayment.id,
                decision: "reject",
                rejectionReason: rejectionReason.trim() || undefined,
            });
            if (res.success) {
                toast.success("Dekont reddedildi ve katılımcıya bildirim gönderildi.");
                setRejectTargetPayment(null);
                setRejectionReason("");
                router.refresh();
            } else {
                toast.error(res.error || "Dekont reddedilemedi.");
            }
        } finally {
            setReviewingPaymentId(null);
        }
    };

    const openWhatsappShare = (text: string, rawPhone?: string | null) => {
        const cleanPhone = formatPhoneForWhatsapp(rawPhone);
        const encodedText = encodeURIComponent(text);
        const isMobile =
            typeof navigator !== "undefined" &&
            /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

        if (isMobile) {
            const waUrl = cleanPhone
                ? `https://wa.me/${cleanPhone}?text=${encodedText}`
                : `https://wa.me/?text=${encodedText}`;
            window.open(waUrl, "_blank");
        } else {
            let hasAppOpened = false;
            const handleBlur = () => {
                hasAppOpened = true;
            };
            window.addEventListener("blur", handleBlur, { once: true });

            const waDesktopUrl = cleanPhone
                ? `whatsapp://send?phone=${cleanPhone}&text=${encodedText}`
                : `whatsapp://send?text=${encodedText}`;
            const link = document.createElement("a");
            link.href = waDesktopUrl;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);

            setTimeout(() => {
                window.removeEventListener("blur", handleBlur);
                if (!hasAppOpened && document.hasFocus()) {
                    const waWebUrl = cleanPhone
                        ? `https://web.whatsapp.com/send?phone=${cleanPhone}&text=${encodedText}`
                        : `https://web.whatsapp.com/send?text=${encodedText}`;
                    window.open(waWebUrl, "_blank");
                }
            }, 1500);
        }
    };

    const handleShareInviteWhatsapp = (opts?: {
        name?: string | null;
        phone?: string | null;
        customMsg?: string | null;
    }) => {
        const name = opts ? opts.name : inviteeName;
        const phone = opts ? opts.phone : inviteePhone;
        const customMsg = opts ? opts.customMsg : inviteCustomMsg;

        const baseUrl =
            typeof window !== "undefined" && !window.location.hostname.includes("localhost") && !window.location.hostname.includes("127.0.0.1")
                ? window.location.origin
                : "https://burs.fbiadvakfi.org";

        const text = buildPropertyFundInviteWhatsappMessage({
            inviteeName: name,
            fundTitle: fund.title,
            fundCode: fund.code,
            lotAmount: fund.lotAmount,
            targetLotCount: fund.targetLotCount,
            targetAmount: fund.targetAmount,
            targetCollectionDate: fund.targetCollectionDate,
            estimatedPurchaseDate: fund.estimatedPurchaseDate,
            customMessage: customMsg,
            tenantName: data.tenantName,
            baseUrl,
        });

        openWhatsappShare(text, phone);
        toast.success(
            name?.trim()
                ? `${name.trim()} için WhatsApp davet metni açılıyor...`
                : "WhatsApp davet paylaşım penceresi açılıyor..."
        );
    };

    const handleWhatsappReminder = (part: DetailPayload["participations"][number]) => {
        if (!part.userPhone) {
            toast.error("Bu katılımcının kayıtlı telefon numarası bulunamadı.");
            return;
        }
        const cleanPhone = formatPhoneForWhatsapp(part.userPhone);
        if (!cleanPhone) {
            toast.error("Geçerli bir telefon numarası bulunamadı.");
            return;
        }
        const fundUrl =
            typeof window !== "undefined" && !window.location.hostname.includes("localhost") && !window.location.hostname.includes("127.0.0.1")
                ? `${window.location.origin}/dashboard/property-funds/${fund.id}`
                : `https://burs.fbiadvakfi.org/dashboard/property-funds/${fund.id}`;

        const text = buildPropertyFundWhatsappMessage({
            fullName: part.realFullName || part.displayName,
            fundTitle: fund.title,
            fundCode: fund.code,
            lotCount: part.lotCount || 1,
            committedAmount: part.committedAmount || 0,
            approvedPaidAmount: part.approvedPaidAmount || 0,
            remainingAmount: part.remainingAmount || 0,
            bankName: fund.bankAccount?.bankName,
            accountName: fund.bankAccount?.accountName,
            iban: fund.bankAccount?.iban,
            ibanNote: fund.ibanNote,
            tenantName: data.tenantName,
            fundUrl,
        });

        openWhatsappShare(text, part.userPhone);
        toast.success(`${part.realFullName || part.displayName} için WhatsApp açılıyor...`);
    };

    const handleConfirmSendReminderEmail = async () => {
        if (!emailReminderPart) return;
        setSendingReminderEmail(true);
        try {
            const res = await sendPropertyFundReminderEmail(emailReminderPart.id);
            if (res.success) {
                toast.success(
                    `${emailReminderPart.realFullName || emailReminderPart.displayName} katılımcısına hatırlatma e-postası gönderildi.`
                );
                setEmailReminderPart(null);
            } else {
                toast.error(res.error || "E-posta gönderilemedi.");
            }
        } catch {
            toast.error("E-posta gönderilirken bir hata oluştu.");
        } finally {
            setSendingReminderEmail(false);
        }
    };

    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
    const fmtDate = (iso: string | null) =>
        iso ? new Date(iso).toLocaleDateString("tr-TR") : "Belirlenmedi";

    const progressPct =
        fund.targetAmount > 0
            ? Math.min(100, Math.round((stats.totalApprovedCollected / fund.targetAmount) * 100))
            : 0;
    const committedPct =
        fund.targetAmount > 0
            ? Math.min(100, Math.round((stats.totalCommittedAmount / fund.targetAmount) * 100))
            : 0;

    const filteredCandidates = useMemo(() => {
        const q = inviteSearch.trim().toLocaleLowerCase("tr-TR");
        if (!q) return data.inviteCandidateUsers.slice(0, 8);
        return data.inviteCandidateUsers
            .filter(
                (u) =>
                    u.fullName.toLocaleLowerCase("tr-TR").includes(q) ||
                    (u.email || "").toLowerCase().includes(q) ||
                    (u.phone || "").includes(q)
            )
            .slice(0, 8);
    }, [inviteSearch, data.inviteCandidateUsers]);

    const handleCopyIban = () => {
        if (!fund.bankAccount?.iban) return;
        navigator.clipboard.writeText(fund.bankAccount.iban);
        setCopiedIban(true);
        toast.success("IBAN panoya kopyalandı.");
        setTimeout(() => setCopiedIban(false), 2000);
    };

    const handleJoinSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setJoining(true);
        try {
            const res = await joinPropertyFund({
                propertyFundId: fund.id,
                lotCount,
                onBehalfOf,
                onBehalfOfName,
                onBehalfOfNote,
                nameVisibility,
                amountVisibility,
                acceptedContract,
            });
            if (res.success) {
                toast.success("Tebrikler! Sözleşmeniz onaylandı ve lot katılımınız kaydedildi.");
                setJoinModalOpen(false);
                setLotCount(1);
                setOnBehalfOf(false);
                setOnBehalfOfName("");
                setOnBehalfOfNote("");
                setAcceptedContract(false);
                router.refresh();
            } else {
                toast.error(res.error || "Katılım kaydedilemedi.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setJoining(false);
        }
    };

    const normalizePhoneForInput = (raw?: string | null): string => {
        if (!raw) return "00 90 ";
        const digits = raw.replace(/\D/g, "");
        if (digits.length < 7) return "00 90 ";
        let full = digits;
        if (full.startsWith("0090")) {
            // already 0090...
        } else if (full.startsWith("90") && full.length === 12) {
            full = "00" + full;
        } else if (full.startsWith("05") && full.length === 11) {
            full = "009" + full;
        } else if (full.startsWith("5") && full.length === 10) {
            full = "0090" + full;
        }
        return [
            full.substring(0, 2),
            full.substring(2, 4),
            full.substring(4, 7),
            full.substring(7, 10),
            full.substring(10, 12),
            full.substring(12, 14),
        ]
            .filter(Boolean)
            .join(" ");
    };

    const sanitizeOptionalPhone = (val: string): string | null => {
        const digits = (val || "").replace(/\D/g, "");
        return digits.length >= 10 ? val.trim() : null;
    };

    const openNewInviteModal = () => {
        setSavedInvitationId(null);
        setSelectedInviteUserId("");
        setInviteeName("");
        setInviteeEmail("");
        setInviteePhone("00 90 ");
        setInviteCustomMsg("");
        setInviteSearch("");
        setInviteModalOpen(true);
    };

    const openExistingInviteModal = (inv: DetailPayload["invitations"][number]) => {
        setSavedInvitationId(inv.id);
        setSelectedInviteUserId("");
        setInviteeName(inv.displayName || "");
        setInviteeEmail(inv.email || "");
        setInviteePhone(normalizePhoneForInput(inv.phone));
        setInviteCustomMsg(inv.customMessage || "");
        setInviteSearch("");
        setInviteModalOpen(true);
    };

    const handleSendInvitationEmail = async (invitationId: string, labelName?: string) => {
        setSendingInviteEmailId(invitationId);
        try {
            const res = await sendPropertyFundInvitationEmail(invitationId);
            if (res.success) {
                toast.success(
                    labelName
                        ? `${labelName} için davet e-postası başarıyla gönderildi.`
                        : "Davet e-postası başarıyla gönderildi."
                );
                router.refresh();
            } else {
                toast.error(res.error || "Davet e-postası gönderilemedi.");
            }
        } catch {
            toast.error("E-posta gönderilirken bir hata oluştu.");
        } finally {
            setSendingInviteEmailId(null);
        }
    };

    const handleInviteSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setInviting(true);
        try {
            const isUpdate = !!savedInvitationId;
            const res = await inviteToPropertyFund({
                propertyFundId: fund.id,
                invitationId: savedInvitationId,
                invitedUserId: selectedInviteUserId || null,
                inviteeName,
                inviteeEmail,
                inviteePhone: sanitizeOptionalPhone(inviteePhone),
                customMessage: inviteCustomMsg,
                sendEmailNow: false,
            });
            if (res.success && res.invitationId) {
                toast.success(
                    isUpdate
                        ? "Davet bilgileri güncellendi."
                        : "Davet kaydedildi. Aşağıdaki listeden E-Posta veya WhatsApp ile davet mesajı gönderebilirsiniz."
                );
                setInviteModalOpen(false);
                setSavedInvitationId(null);
                router.refresh();
            } else {
                toast.error(res.error || "Davet kaydedilemedi.");
            }
        } catch {
            toast.error("Sunucu ile iletişim kurulamadı.");
        } finally {
            setInviting(false);
        }
    };

    const handleWaitlist = async () => {
        setWaitlistSaving(true);
        try {
            const res = await submitPropertyFundWaitlist(fund.id);
            if (res.success) {
                toast.success("Talebiniz vakıf yönetimine iletildi.");
                router.refresh();
            } else {
                toast.error(res.error || "Hata oluştu.");
            }
        } finally {
            setWaitlistSaving(false);
        }
    };

    const handleSavePrivacy = async () => {
        if (!privacyEditPart) return;
        setSavingPrivacy(true);
        try {
            const res = await updateParticipationPrivacy({
                participationId: privacyEditPart.id,
                nameVisibility: editNameVis,
                amountVisibility: editAmountVis,
            });
            if (res.success) {
                toast.success("Görünürlük tercihleriniz güncellendi ve loglandı.");
                setPrivacyEditPart(null);
                router.refresh();
            } else {
                toast.error(res.error || "Güncellenemedi.");
            }
        } finally {
            setSavingPrivacy(false);
        }
    };

    return (
        <div className="max-w-7xl mx-auto space-y-6">
            {/* Back Link */}
            <div className="flex items-center justify-between gap-4 flex-wrap">
                <Link
                    href="/dashboard/property-funds"
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 hover:text-blue-700 bg-white/90 px-3 py-1.5 rounded-lg border border-gray-200 shadow-2xs"
                >
                    <ArrowLeft className="w-4 h-4" />
                    Ev Fonlarına Dön
                </Link>

                {isAdmin && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={openNewInviteModal}
                            className="bg-white gap-1.5 border-blue-300 text-blue-800 hover:bg-blue-50"
                        >
                            <UserPlus className="w-4 h-4" />
                            Katılımcı Davet Et
                        </Button>
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setEditModalOpen(true)}
                            className="bg-white gap-1.5"
                        >
                            <Edit3 className="w-4 h-4" />
                            Fonu Düzenle
                        </Button>
                    </div>
                )}
            </div>

            {/* Hero Card */}
            <div className={`rounded-2xl border-2 ${meta.bodyBorder} bg-white shadow-sm p-6 space-y-5`}>
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded bg-slate-900 text-white">
                                {fund.code}
                            </span>
                            <span
                                className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-xs font-bold border ${meta.badgeBg}`}
                            >
                                <ColorDotWithTooltip dotClass={meta.dotClass} tooltip={meta.tooltip} />
                                {meta.label}
                            </span>
                            {fund.status === "active" && fund.occupancyStatus === "vacant" && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-orange-100 text-orange-800 border border-orange-300">
                                    <AlertCircle className="w-3.5 h-3.5" />
                                    Kiracı Aranıyor / Boş
                                </span>
                            )}
                            {fund.isOpenForParticipation ? (
                                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-200">
                                    Katılıma Açık
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 border border-gray-300">
                                    <Lock className="w-3 h-3" />
                                    Katılıma Kapalı
                                </span>
                            )}
                        </div>

                        <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">{fund.title}</h1>
                        {fund.description && <p className="text-sm text-gray-600 max-w-3xl">{fund.description}</p>}

                        <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600 pt-1">
                            <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                                Hedef Para Toplama: <strong className="text-gray-900">{fmtDate(fund.targetCollectionDate)}</strong>
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-emerald-600" />
                                Tahmini Ev Alım: <strong className="text-gray-900">{fmtDate(fund.estimatedPurchaseDate)}</strong>
                            </span>
                            <span>
                                1 Lot: <strong className="text-gray-900">{formatTL(fund.lotAmount)}</strong> ({fund.targetLotCount} Lot Hedef)
                            </span>
                        </div>
                    </div>

                    {/* Primary CTA */}
                    <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0">
                        {fund.isOpenForParticipation && (
                            <Button
                                type="button"
                                onClick={() => setJoinModalOpen(true)}
                                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold gap-1.5 px-5 py-2.5 h-auto shadow-sm"
                            >
                                <Plus className="w-4 h-4" />
                                {isCurrentUserParticipant ? "Ek Lot Al (Yeni Katılım)" : "Fona Katıl (Lot Al & İmzala)"}
                            </Button>
                        )}
                        {myParticipations.length > 0 && (
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => openReceiptModal()}
                                className="border-blue-400 bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold gap-1.5 px-5 py-2.5 h-auto"
                            >
                                <Upload className="w-4 h-4" />
                                Dekont Yükle (EFT / Havale)
                            </Button>
                        )}
                        {!fund.isOpenForParticipation && !isCurrentUserParticipant && !isAdmin && (
                            <Button
                                type="button"
                                disabled={data.isCurrentUserOnWaitlist || waitlistSaving}
                                onClick={handleWaitlist}
                                variant="outline"
                                className="border-amber-400 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold gap-1.5"
                            >
                                {data.isCurrentUserOnWaitlist ? (
                                    <>
                                        <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                        Sonraki Fon Talebiniz Alındı
                                    </>
                                ) : (
                                    <>
                                        <BellPlus className="w-4 h-4" />
                                        Bir Dahaki Ev Fonuna Katılmak İstiyorum
                                    </>
                                )}
                            </Button>
                        )}
                    </div>
                </div>

                {/* Progress Bar & KPI Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2">
                    <div className="md:col-span-2 bg-slate-50 rounded-xl p-3.5 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-gray-700">Onaylı Toplanan / Hedef Tutar</span>
                            <span className="font-bold text-gray-900">
                                {formatTL(stats.totalApprovedCollected)} / {formatTL(fund.targetAmount)} ({progressPct}%)
                            </span>
                        </div>
                        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden relative">
                            <div
                                className="absolute inset-y-0 left-0 bg-amber-300/70"
                                style={{ width: `${committedPct}%` }}
                            />
                            <div
                                className="absolute inset-y-0 left-0 bg-emerald-500"
                                style={{ width: `${progressPct}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-gray-500">
                            <span>
                                Toplam Taahhüt: <strong>{stats.totalCommittedLots} Lot</strong> ({formatTL(stats.totalCommittedAmount)})
                            </span>
                            <span>
                                Hedef: <strong>{fund.targetLotCount} Lot</strong>
                            </span>
                        </div>
                    </div>

                    <div className="bg-blue-50/70 rounded-xl p-3.5 border border-blue-200 flex flex-col justify-between">
                        <div className="text-xs font-semibold text-blue-800 flex items-center gap-1.5">
                            <Users className="w-4 h-4" />
                            Katılımcı Özeti
                        </div>
                        <div className="text-2xl font-bold text-blue-950 my-1">
                            {stats.uniqueParticipantCount} Katılımcı
                        </div>
                        <div className="flex items-center gap-3">
                            <ColorDotWithTooltip
                                dotClass={PARTICIPANT_COLOR_META.green.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.green.tooltip}
                                label={String(stats.participantColorCounts.greenPaid)}
                            />
                            <ColorDotWithTooltip
                                dotClass={PARTICIPANT_COLOR_META.yellow.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.yellow.tooltip}
                                label={String(stats.participantColorCounts.yellowCommitted)}
                            />
                            <ColorDotWithTooltip
                                dotClass={PARTICIPANT_COLOR_META.white.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.white.tooltip}
                                label={String(stats.participantColorCounts.whiteInvited)}
                            />
                        </div>
                    </div>

                    <div className="bg-indigo-50/70 rounded-xl p-3.5 border border-indigo-200 flex flex-col justify-between">
                        <div className="text-xs font-semibold text-indigo-800 flex items-center gap-1.5">
                            <GraduationCap className="w-4 h-4" />
                            Bu Evden Burs Alan
                        </div>
                        <div className="text-2xl font-bold text-indigo-950 my-1">
                            {stats.totalFundedStudentsCount} Öğrenci
                        </div>
                        <div className="text-[11px] text-indigo-700">
                            Bugünkü Bağışınız ile Hayat Boyu Yardım
                        </div>
                    </div>
                </div>

                {/* IBAN & Kesinti Politikası Şeridi */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-1">
                    {/* Banka Hesabı / IBAN Kartı */}
                    <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-blue-900">
                                <Landmark className="w-4 h-4 text-blue-600" />
                                Fona Özel Banka Hesabı (EFT / Havale)
                            </div>
                            {fund.bankAccount?.iban && (
                                <button
                                    type="button"
                                    onClick={handleCopyIban}
                                    className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 hover:bg-blue-50"
                                >
                                    {copiedIban ? (
                                        <>
                                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                                            Kopyalandı
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-3.5 h-3.5" />
                                            IBAN Kopyala
                                        </>
                                    )}
                                </button>
                            )}
                        </div>
                        {fund.bankAccount ? (
                            <div className="space-y-1">
                                <div className="text-sm font-bold text-gray-900">
                                    {fund.bankAccount.bankName} — {fund.bankAccount.accountName}
                                </div>
                                <div className="font-mono text-sm font-semibold text-blue-900 bg-white px-3 py-1.5 rounded-lg border border-blue-100 select-all">
                                    {fund.bankAccount.iban || "IBAN girilmemiş"}
                                </div>
                                {fund.ibanNote && (
                                    <p className="text-xs text-blue-800 pt-0.5">{fund.ibanNote}</p>
                                )}
                            </div>
                        ) : (
                            <p className="text-xs text-amber-800">
                                Bu Ev Fonu için henüz banka hesabı atanmamış. Yönetici &ldquo;Fonu Düzenle&rdquo; üzerinden seçebilir.
                            </p>
                        )}
                    </div>

                    {/* Oransal Kesinti Politikası (Satır Satır) */}
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-indigo-900">
                            <Percent className="w-4 h-4 text-indigo-600" />
                            Öngörülen Kira Geliri Kesinti Politikası
                        </div>
                        {fund.allocationRules.length === 0 ? (
                            <p className="text-xs text-gray-500">
                                Tanımlı kesinti satırı bulunmuyor. Kira gelirinin tamamı burs dağıtımına ayrılır.
                            </p>
                        ) : (
                            <div className="flex flex-wrap gap-2">
                                {fund.allocationRules.map((rule) => (
                                    <div
                                        key={rule.id}
                                        title={rule.description || `${rule.label}: %${rule.percentage}`}
                                        className="bg-white border border-indigo-200 rounded-lg px-3 py-1.5 text-xs flex items-center gap-2 shadow-2xs"
                                    >
                                        <span className="font-bold text-indigo-700 bg-indigo-100 px-1.5 py-0.5 rounded">
                                            %{rule.percentage}
                                        </span>
                                        <span className="font-semibold text-gray-800">{rule.label}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <p className="text-[11px] text-indigo-800/80">
                            Oranlar bilgilendirme amaçlıdır; tüm fiili gelir, vergi, bakım ve burs hareketleri tutarsal olarak yıl yıl şeffafça yayınlanır.
                        </p>
                    </div>
                </div>
            </div>

            {/* Role Gate: Katılmamış Bursveren Sadece Özet Görür */}
            {!canSeeFullDetails ? (
                <div className="bg-white rounded-2xl border border-gray-200 p-8 text-center space-y-3 shadow-xs">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
                        <Shield className="w-6 h-6" />
                    </div>
                    <h2 className="text-lg font-bold text-gray-900">
                        Detaylı Bilgiler Katılımcılara Özeldir
                    </h2>
                    <p className="text-sm text-gray-600 max-w-lg mx-auto">
                        Katılımcı listesi, ev fotoğrafları, tapu belgeleri, yıl yıl gelir-gider tablosu ve bu evden fonlanan bursiyerler listesi yalnızca bu Ev Fonu&apos;na dahil olan katılımcılara açıktır.
                    </p>
                </div>
            ) : (
                /* 4 Sekmeli Detay Merkezi (Katılımcılar + Admin) */
                <div className="bg-white rounded-2xl border border-gray-200 shadow-xs overflow-hidden">
                    <div className="flex flex-wrap border-b border-gray-200 bg-gray-50/80 px-4 pt-3 gap-1.5">
                        {[
                            { id: "participants", label: "Katılımcılar & Taahhütler", icon: Users, count: data.participations.length + data.invitations.length },
                            { id: "property", label: "Ev Bilgileri & Alım Bilançosu", icon: Building2 },
                            { id: "ledger", label: "Gelir, Gider & Kasa (Yıl Yıl)", icon: PieChart, count: data.ledgerEntries.length },
                            { id: "students", label: "Fonlanan Öğrenciler (Yıl Yıl)", icon: GraduationCap, count: stats.totalFundedStudentsCount },
                        ].map((tab) => {
                            const Icon = tab.icon;
                            const isAct = activeTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setActiveTab(tab.id as any)}
                                    className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-lg border-b-2 transition-colors ${
                                        isAct
                                            ? "border-[#1E3A5F] text-[#1E3A5F] bg-white"
                                            : "border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-100/70"
                                    }`}
                                >
                                    <Icon className="w-4 h-4" />
                                    {tab.label}
                                    {typeof tab.count === "number" && (
                                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-700">
                                            {tab.count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* SEKME 1: Katılımcılar & Taahhütler */}
                    {activeTab === "participants" && (
                        <div className="p-4 sm:p-6 space-y-5">
                            {/* ADMIN: Onay Bekleyen Dekontlar Paneli */}
                            {isAdmin && data.pendingReceipts.length > 0 && (
                                <div className="rounded-xl border-2 border-amber-300 bg-amber-50/70 p-4 space-y-3">
                                    <div className="flex items-center justify-between gap-2 flex-wrap">
                                        <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                                            <Clock className="w-4 h-4 text-amber-600" />
                                            Onay Bekleyen Dekontlar ({data.pendingReceipts.length})
                                        </div>
                                        <span className="text-xs text-amber-800">
                                            Banka hesabından doğruladıktan sonra tek tıkla onaylayabilir veya gerekçeyle reddedebilirsiniz.
                                        </span>
                                    </div>
                                    <div className="divide-y divide-amber-200/80 bg-white rounded-lg border border-amber-200 overflow-hidden">
                                        {data.pendingReceipts.map((rec) => {
                                            const isBusy = reviewingPaymentId === rec.id;
                                            return (
                                                <div
                                                    key={rec.id}
                                                    className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                                >
                                                    <div className="space-y-0.5">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="font-bold text-gray-900 text-sm">
                                                                {rec.userName}
                                                            </span>
                                                            <span className="text-sm font-extrabold text-emerald-700">
                                                                {formatTL(rec.amount)}
                                                            </span>
                                                            <span className="text-xs text-gray-500">
                                                                ({rec.lotCount} Lot •{" "}
                                                                {new Date(rec.paymentDate).toLocaleDateString("tr-TR")})
                                                            </span>
                                                        </div>
                                                        {rec.notes && (
                                                            <p className="text-xs text-gray-600">{rec.notes}</p>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                                                        {rec.receiptUrl && (
                                                            <a
                                                                href={rec.receiptUrl}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                                                            >
                                                                <ExternalLink className="w-3.5 h-3.5" />
                                                                Dekontu Gör
                                                            </a>
                                                        )}
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            disabled={isBusy}
                                                            onClick={() => handleApproveReceipt(rec.id)}
                                                            className="bg-emerald-600 hover:bg-emerald-700 text-white h-8 text-xs gap-1"
                                                        >
                                                            {isBusy ? (
                                                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                            ) : (
                                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                            )}
                                                            Onayla
                                                        </Button>
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            variant="outline"
                                                            disabled={isBusy}
                                                            onClick={() => {
                                                                setRejectTargetPayment({
                                                                    id: rec.id,
                                                                    userName: rec.userName,
                                                                    amount: rec.amount,
                                                                });
                                                                setRejectionReason("");
                                                            }}
                                                            className="border-red-300 text-red-700 hover:bg-red-50 h-8 text-xs gap-1"
                                                        >
                                                            <XCircle className="w-3.5 h-3.5" />
                                                            Reddet
                                                        </Button>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="overflow-x-auto">
                                <table className="w-full text-sm text-left">
                                    <thead className="text-xs uppercase text-gray-600 bg-gray-50 border-b border-gray-200">
                                        <tr>
                                            <th className="px-4 py-3">Durum</th>
                                            <th className="px-4 py-3">Katılımcı / İthaf</th>
                                            <th className="px-4 py-3 text-center">Lot</th>
                                            <th className="px-4 py-3 text-right">Taahhüt Tutarı</th>
                                            <th className="px-4 py-3 text-right">Onaylı Ödenen</th>
                                            <th className="px-4 py-3 text-right">Kalan</th>
                                            <th className="px-4 py-3 text-right">İşlemler / Tercih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {data.participations.map((part) => {
                                            const pm = PARTICIPANT_COLOR_META[part.colorStatus];
                                            const isExpanded = !!expandedPartIds[part.id];
                                            const hasPayments = part.payments.length > 0;
                                            const paidPct =
                                                part.committedAmount && part.committedAmount > 0 && part.approvedPaidAmount !== null
                                                    ? Math.min(100, Math.round((part.approvedPaidAmount / part.committedAmount) * 100))
                                                    : 0;
                                            const hasRemaining =
                                                part.remainingAmount !== null && part.remainingAmount > 0;

                                            return (
                                                <Fragment key={part.id}>
                                                    <tr className={pm.rowClass}>
                                                        <td className="px-4 py-3 whitespace-nowrap">
                                                            <div className="flex items-center gap-1.5">
                                                                {hasPayments ? (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleExpandPart(part.id)}
                                                                        title="Taksit / dekont geçmişini göster"
                                                                        className="p-0.5 rounded hover:bg-black/5 text-gray-500"
                                                                    >
                                                                        {isExpanded ? (
                                                                            <ChevronDown className="w-4 h-4" />
                                                                        ) : (
                                                                            <ChevronRight className="w-4 h-4" />
                                                                        )}
                                                                    </button>
                                                                ) : (
                                                                    <span className="w-5 inline-block" />
                                                                )}
                                                                <ColorDotWithTooltip
                                                                    dotClass={pm.dotClass}
                                                                    tooltip={pm.tooltip}
                                                                    label={
                                                                        part.paymentStatus === "partial"
                                                                            ? `Kısmi (%${paidPct})`
                                                                            : pm.label
                                                                    }
                                                                />
                                                            </div>
                                                            {part.paymentStatus === "partial" && part.committedAmount !== null && (
                                                                <div className="mt-1.5 ml-6 w-28 h-1.5 bg-amber-200/80 rounded-full overflow-hidden">
                                                                    <div
                                                                        className="h-full bg-amber-500 rounded-full"
                                                                        style={{ width: `${paidPct}%` }}
                                                                    />
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3">
                                                            <div className="font-semibold text-gray-900 flex items-center gap-2 flex-wrap">
                                                                {part.displayName}
                                                                {part.isOwner && (
                                                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">
                                                                        Siz
                                                                    </span>
                                                                )}
                                                                {hasPayments && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => toggleExpandPart(part.id)}
                                                                        className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200"
                                                                    >
                                                                        {part.payments.length} hareket
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {part.onBehalfOfName && (
                                                                <div className="text-xs text-rose-700 font-medium flex items-center gap-1 mt-0.5">
                                                                    <Heart className="w-3 h-3 fill-rose-500 text-rose-500" />
                                                                    <span>
                                                                        <strong>{part.onBehalfOfName}</strong> adına / anısına
                                                                        {part.onBehalfOfNote ? ` — ${part.onBehalfOfNote}` : ""}
                                                                    </span>
                                                                </div>
                                                            )}
                                                            {isAdmin && part.userEmail && (
                                                                <div className="text-[11px] text-gray-500 mt-0.5">
                                                                    {part.userEmail} {part.userPhone ? `• ${part.userPhone}` : ""}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-center font-semibold">
                                                            {part.lotCount !== null ? (
                                                                `${part.lotCount} Lot`
                                                            ) : (
                                                                <span className="text-xs text-gray-400 italic">Gizli</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold text-gray-900 whitespace-nowrap">
                                                            {part.committedAmount !== null ? (
                                                                formatTL(part.committedAmount)
                                                            ) : (
                                                                <span className="text-xs text-gray-400 italic">Gizli</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold text-emerald-700 whitespace-nowrap">
                                                            {part.approvedPaidAmount !== null ? (
                                                                <div>
                                                                    <div>{formatTL(part.approvedPaidAmount)}</div>
                                                                    {part.pendingApprovalAmount !== null &&
                                                                        part.pendingApprovalAmount > 0 && (
                                                                            <div className="text-[11px] font-semibold text-amber-700 flex items-center justify-end gap-0.5 mt-0.5">
                                                                                <Clock className="w-3 h-3" />+
                                                                                {formatTL(part.pendingApprovalAmount)} onay bekliyor
                                                                            </div>
                                                                        )}
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs text-gray-400 italic">Gizli</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right font-semibold text-amber-700 whitespace-nowrap">
                                                            {part.remainingAmount !== null ? (
                                                                formatTL(part.remainingAmount)
                                                            ) : (
                                                                <span className="text-xs text-gray-400 italic">Gizli</span>
                                                            )}
                                                        </td>
                                                        <td className="px-4 py-3 text-right whitespace-nowrap">
                                                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                                {part.isOwner && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openReceiptModal(part)}
                                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                                                                    >
                                                                        <Upload className="w-3 h-3" />
                                                                        Dekont
                                                                    </button>
                                                                )}
                                                                {isAdmin && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openAdminPayModal(part)}
                                                                        title="Banka hareketinden doğrudan onaylı tahsilat işle"
                                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100"
                                                                    >
                                                                        <Banknote className="w-3 h-3" />
                                                                        Tahsilat Gir
                                                                    </button>
                                                                )}
                                                                {isAdmin && hasRemaining && (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleWhatsappReminder(part)}
                                                                            title="WhatsApp ile IBAN ve bakiye hatırlatması gönder"
                                                                            className="p-1.5 rounded-md bg-green-50 text-green-700 border border-green-200 hover:bg-green-100"
                                                                        >
                                                                            <MessageCircle className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setEmailReminderPart(part)}
                                                                            title="E-Posta ile IBAN ve bakiye hatırlatması gönder"
                                                                            className="p-1.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100"
                                                                        >
                                                                            <Mail className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </>
                                                                )}
                                                            </div>
                                                            <div className="flex items-center justify-end gap-2 mt-1">
                                                                <span className="text-[11px] text-gray-400">
                                                                    {new Date(part.contractAcceptedAt).toLocaleDateString("tr-TR")}
                                                                    {part.contractVersion && ` (v${part.contractVersion})`}
                                                                </span>
                                                                {(part.isOwner || isAdmin) && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setPrivacyEditPart(part);
                                                                            setEditNameVis(part.nameVisibility);
                                                                            setEditAmountVis(part.amountVisibility);
                                                                        }}
                                                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:underline"
                                                                    >
                                                                        {part.nameVisibility === "full" &&
                                                                        part.amountVisibility === "visible" ? (
                                                                            <Eye className="w-3 h-3" />
                                                                        ) : (
                                                                            <EyeOff className="w-3 h-3" />
                                                                        )}
                                                                        Gizlilik
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>

                                                    {/* 1-to-N Taksit / Dekont Alt Satırı */}
                                                    {isExpanded && hasPayments && (
                                                        <tr className="bg-slate-50/90">
                                                            <td colSpan={7} className="px-6 py-3">
                                                                <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500 mb-2">
                                                                    Ödeme &amp; Dekont Hareketleri (1-to-N Taksit Takibi)
                                                                </div>
                                                                <div className="space-y-1.5">
                                                                    {part.payments.map((pay) => {
                                                                        const isBusy = reviewingPaymentId === pay.id;
                                                                        return (
                                                                            <div
                                                                                key={pay.id}
                                                                                className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                                                                            >
                                                                                <div className="flex items-center gap-3 flex-wrap">
                                                                                    <span className="font-semibold text-gray-700">
                                                                                        {new Date(pay.paymentDate).toLocaleDateString("tr-TR")}
                                                                                    </span>
                                                                                    <span className="font-bold text-gray-900">
                                                                                        {formatTL(pay.amount)}
                                                                                    </span>
                                                                                    {pay.status === "approved" && (
                                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold text-[11px]">
                                                                                            <CheckCircle2 className="w-3 h-3" />
                                                                                            Onaylandı
                                                                                        </span>
                                                                                    )}
                                                                                    {pay.status === "pending_approval" && (
                                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold text-[11px]">
                                                                                            <Clock className="w-3 h-3" />
                                                                                            Yönetici Onayı Bekliyor
                                                                                        </span>
                                                                                    )}
                                                                                    {pay.status === "rejected" && (
                                                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-semibold text-[11px]">
                                                                                            <XCircle className="w-3 h-3" />
                                                                                            Reddedildi
                                                                                        </span>
                                                                                    )}
                                                                                    {pay.notes && (
                                                                                        <span className="text-gray-500">
                                                                                            {pay.notes}
                                                                                        </span>
                                                                                    )}
                                                                                    {pay.status === "rejected" &&
                                                                                        pay.rejectionReason && (
                                                                                            <span className="text-red-700 font-medium">
                                                                                                Gerekçe: {pay.rejectionReason}
                                                                                            </span>
                                                                                        )}
                                                                                </div>
                                                                                <div className="flex items-center gap-2 shrink-0">
                                                                                    {pay.receiptUrl && (
                                                                                        <a
                                                                                            href={pay.receiptUrl}
                                                                                            target="_blank"
                                                                                            rel="noopener noreferrer"
                                                                                            className="inline-flex items-center gap-1 text-blue-700 font-semibold hover:underline"
                                                                                        >
                                                                                            <ExternalLink className="w-3 h-3" />
                                                                                            Dekont
                                                                                        </a>
                                                                                    )}
                                                                                    {isAdmin &&
                                                                                        pay.status === "pending_approval" && (
                                                                                            <>
                                                                                                <button
                                                                                                    type="button"
                                                                                                    disabled={isBusy}
                                                                                                    onClick={() =>
                                                                                                        handleApproveReceipt(pay.id)
                                                                                                    }
                                                                                                    className="px-2 py-0.5 rounded bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
                                                                                                >
                                                                                                    Onayla
                                                                                                </button>
                                                                                                <button
                                                                                                    type="button"
                                                                                                    disabled={isBusy}
                                                                                                    onClick={() => {
                                                                                                        setRejectTargetPayment({
                                                                                                            id: pay.id,
                                                                                                            userName:
                                                                                                                part.realFullName ||
                                                                                                                part.displayName,
                                                                                                            amount: pay.amount,
                                                                                                        });
                                                                                                        setRejectionReason("");
                                                                                                    }}
                                                                                                    className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-semibold hover:bg-red-100"
                                                                                                >
                                                                                                    Reddet
                                                                                                </button>
                                                                                            </>
                                                                                        )}
                                                                                </div>
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}

                                        {/* Bekleyen Davetler (Beyaz) */}
                                        {data.invitations.map((inv) => {
                                            const pm = PARTICIPANT_COLOR_META.white;
                                            return (
                                                <tr key={`inv-${inv.id}`} className={pm.rowClass}>
                                                    <td className="px-4 py-3 whitespace-nowrap">
                                                        <ColorDotWithTooltip
                                                            dotClass={pm.dotClass}
                                                            tooltip={pm.tooltip}
                                                            label={pm.label}
                                                        />
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <div className="font-medium text-gray-700">{inv.displayName}</div>
                                                        {isAdmin && inv.email && (
                                                            <div className="text-[11px] text-gray-400">
                                                                {inv.email} {inv.phone ? `• ${inv.phone}` : ""}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-4 py-3 text-center text-xs text-gray-400">—</td>
                                                    <td className="px-4 py-3 text-right text-xs text-gray-400">—</td>
                                                    <td className="px-4 py-3 text-right text-xs text-gray-400">—</td>
                                                    <td className="px-4 py-3 text-right text-xs text-gray-400">—</td>
                                                    <td className="px-4 py-3 text-right text-xs text-gray-400 whitespace-nowrap">
                                                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                                                            {isAdmin && (
                                                                <>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => openExistingInviteModal(inv)}
                                                                        title="Davet bilgilerini veya kişisel notu düzenle"
                                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-700 border border-slate-200 hover:bg-slate-200"
                                                                    >
                                                                        <Edit3 className="w-3 h-3" />
                                                                        Düzenle
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        disabled={sendingInviteEmailId === inv.id || !inv.email}
                                                                        onClick={() =>
                                                                            handleSendInvitationEmail(inv.id, inv.displayName)
                                                                        }
                                                                        title="Davet e-postasını gönder / tekrar hatırlat"
                                                                        className="p-1.5 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50"
                                                                    >
                                                                        {sendingInviteEmailId === inv.id ? (
                                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                        ) : (
                                                                            <Mail className="w-3.5 h-3.5" />
                                                                        )}
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            handleShareInviteWhatsapp({
                                                                                name: inv.displayName,
                                                                                phone: inv.phone,
                                                                                customMsg: inv.customMessage,
                                                                            })
                                                                        }
                                                                        title="Davet metnini WhatsApp ile gönder"
                                                                        className="p-1.5 rounded-md bg-green-50 text-green-700 border border-green-200 hover:bg-green-100"
                                                                    >
                                                                        <MessageCircle className="w-3.5 h-3.5" />
                                                                    </button>
                                                                </>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-gray-400 mt-1">
                                                            Davet: {new Date(inv.sentAt).toLocaleDateString("tr-TR")}
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}

                                        {data.participations.length === 0 && data.invitations.length === 0 && (
                                            <tr>
                                                <td colSpan={7} className="px-4 py-10 text-center text-gray-500">
                                                    Henüz katılımcı veya gönderilmiş davet bulunmuyor.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    {/* SEKME 2: Ev Bilgileri, Tapu Belgeleri, Alım Bilançosu & KVKK Kira */}
                    {activeTab === "property" && (
                        <PropertyAssetTab
                            data={data}
                            onGoToLedger={() => setActiveTab("ledger")}
                        />
                    )}

                    {/* SEKME 3: Gelir-Gider Defteri (Yıl Yıl) & Transferler */}
                    {activeTab === "ledger" && <PropertyLedgerTab data={data} />}

                    {/* SEKME 4: Fonlanan Öğrenciler (Yıl Yıl) */}
                    {activeTab === "students" && <PropertyStudentsTab data={data} />}
                </div>
            )}

            {/* MODAL 1: Admin Fonu Düzenle */}
            {isAdmin && (
                <PropertyFundFormModal
                    open={editModalOpen}
                    onClose={() => setEditModalOpen(false)}
                    bankAccounts={data.bankAccounts}
                    initialData={{
                        id: fund.id,
                        code: fund.code,
                        title: fund.title,
                        description: fund.description,
                        status: fund.status,
                        isOpenForParticipation: fund.isOpenForParticipation,
                        lotAmount: fund.lotAmount,
                        targetLotCount: fund.targetLotCount,
                        targetCollectionDate: fund.targetCollectionDate,
                        estimatedPurchaseDate: fund.estimatedPurchaseDate,
                        bankAccountId: fund.bankAccountId,
                        ibanNote: fund.ibanNote,
                        allocationRules: fund.allocationRules,
                    }}
                />
            )}

            {/* MODAL 2: Lot Al & Sözleşme Onayla */}
            {joinModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-emerald-700 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <FileText className="w-5 h-5" />
                                {fund.title} — Lot Alımı ve Sözleşme Onayı
                            </div>
                            <button type="button" onClick={() => setJoinModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleJoinSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
                            {/* Adım 1: Lot & İthaf */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-emerald-50/60 p-4 rounded-xl border border-emerald-200">
                                <div>
                                    <label className="block text-xs font-bold text-gray-800 mb-1">
                                        Kaç Lot Katılmak İstiyorsunuz?
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={50}
                                        required
                                        value={lotCount}
                                        onChange={(e) => setLotCount(Math.max(1, parseInt(e.target.value) || 1))}
                                        className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-sm font-bold focus:ring-2 focus:ring-emerald-500 outline-none"
                                    />
                                    <p className="text-[11px] text-gray-500 mt-1">
                                        1 Lot = {formatTL(fund.lotAmount)} (2-3 taksitle EFT/Havale gönderebilirsiniz)
                                    </p>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-800 mb-1">
                                        Toplam Taahhüt Tutarınız
                                    </label>
                                    <div className="w-full px-3 py-2 bg-white border border-emerald-300 rounded-lg text-lg font-extrabold text-emerald-800">
                                        {formatTL(lotCount * fund.lotAmount)}
                                    </div>
                                </div>
                            </div>

                            {/* Başkasının Adına / Anısına */}
                            <div className="p-4 rounded-xl border border-rose-200 bg-rose-50/40 space-y-3">
                                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                                    <input
                                        type="checkbox"
                                        checked={onBehalfOf}
                                        onChange={(e) => setOnBehalfOf(e.target.checked)}
                                        className="w-4 h-4 rounded border-rose-300 text-rose-600 focus:ring-rose-500"
                                    />
                                    <span className="text-sm font-bold text-rose-950 flex items-center gap-1.5">
                                        <Heart className="w-4 h-4 text-rose-500" />
                                        Başkasının Adına / Bir Sevdiğimin Anısına Katılıyorum
                                    </span>
                                </label>
                                {onBehalfOf && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                                Ad Soyad (Anısına / Adına) *
                                            </label>
                                            <input
                                                type="text"
                                                required={onBehalfOf}
                                                value={onBehalfOfName}
                                                onChange={(e) => setOnBehalfOfName(e.target.value)}
                                                placeholder="Örn: Merhum Ahmet Yılmaz"
                                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-rose-400"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-gray-700 mb-1">
                                                Kısa Not (Opsiyonel)
                                            </label>
                                            <input
                                                type="text"
                                                value={onBehalfOfNote}
                                                onChange={(e) => setOnBehalfOfNote(e.target.value)}
                                                placeholder="Örn: Rahmetli Babam Anısına"
                                                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-rose-400"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Adım 2: Gizlilik Tercihleri (Loglanır) */}
                            <div className="p-4 rounded-xl border border-gray-200 bg-gray-50/70 space-y-3">
                                <div className="text-xs font-bold uppercase tracking-wide text-gray-700 flex items-center gap-1.5">
                                    <Shield className="w-4 h-4 text-blue-600" />
                                    Görünürlük Tercihleriniz (Diğer Katılımcılara Nasıl Görünsün?)
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                                    <div className="space-y-1.5">
                                        <div className="text-xs font-semibold text-gray-600">İsim Görünürlüğü</div>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="nameVis"
                                                checked={nameVisibility === "full"}
                                                onChange={() => setNameVisibility("full")}
                                            />
                                            <span>Adım Soyadım Açık Görünsün</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="nameVis"
                                                checked={nameVisibility === "initials"}
                                                onChange={() => setNameVisibility("initials")}
                                            />
                                            <span>Baş Harflerimle Görünsün (Örn: A.Y.)</span>
                                        </label>
                                    </div>
                                    <div className="space-y-1.5">
                                        <div className="text-xs font-semibold text-gray-600">Yatırım / Lot Görünürlüğü</div>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="amtVis"
                                                checked={amountVisibility === "visible"}
                                                onChange={() => setAmountVisibility("visible")}
                                            />
                                            <span>Yatırımlarım ve Lot Sayım Görünsün</span>
                                        </label>
                                        <label className="flex items-center gap-2 cursor-pointer">
                                            <input
                                                type="radio"
                                                name="amtVis"
                                                checked={amountVisibility === "hidden"}
                                                onChange={() => setAmountVisibility("hidden")}
                                            />
                                            <span>Yatırımlarım Gizli Kalsın</span>
                                        </label>
                                    </div>
                                </div>
                                <p className="text-[11px] text-gray-500">
                                    Bu tercihleriniz tarih/saat damgasıyla kayıt altına alınır; istediğiniz zaman güncelleyebilirsiniz.
                                </p>
                            </div>

                            {/* Adım 3: Sözleşme Metni */}
                            <div className="space-y-2">
                                <div className="flex items-center justify-between">
                                    <label className="text-xs font-bold uppercase tracking-wide text-gray-700">
                                        Ev Fonu Katılım Sözleşmesi
                                    </label>
                                    {data.activeContract && (
                                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-indigo-100 text-indigo-800">
                                            {data.activeContract.title} (v{data.activeContract.version})
                                        </span>
                                    )}
                                </div>

                                {data.activeContract ? (
                                    <>
                                        <div className="max-h-48 overflow-y-auto p-4 rounded-xl border border-gray-300 bg-slate-50 text-xs text-gray-700 whitespace-pre-wrap leading-relaxed">
                                            {data.activeContract.content}
                                        </div>
                                        <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                                            <input
                                                type="checkbox"
                                                required
                                                checked={acceptedContract}
                                                onChange={(e) => setAcceptedContract(e.target.checked)}
                                                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                                            />
                                            <span className="text-xs font-semibold text-gray-800">
                                                Yukarıdaki <strong>{data.activeContract.title} (v{data.activeContract.version})</strong> metnini okudum, anladım; {lotCount} Lot ({formatTL(lotCount * fund.lotAmount)}) bağış taahhüdümü ve görünürlük tercihlerimi dijital olarak onaylıyorum.
                                            </span>
                                        </label>
                                    </>
                                ) : (
                                    <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 font-medium">
                                        Sistemde yayında olan bir Ev Fonu Katılım Sözleşmesi (PROPERTY_FUND_AGREEMENT) bulunamadı. Yöneticiniz Sözleşmeler ekranından yayınladıktan sonra katılım aktif olacaktır.
                                    </div>
                                )}
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setJoinModalOpen(false)} disabled={joining}>
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={joining || !acceptedContract || !data.activeContract}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                    {joining ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                            Onaylanıyor...
                                        </>
                                    ) : (
                                        "Sözleşmeyi Onayla ve Katıl"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 3: Admin Katılımcı Davet Et */}
            {isAdmin && inviteModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-[#1E3A5F] text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <UserPlus className="w-5 h-5" />
                                Ev Fonuna Katılımcı Davet Et
                            </div>
                            <button type="button" onClick={() => setInviteModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleInviteSubmit} className="flex-1 overflow-y-auto p-6 space-y-4">
                            <p className="text-xs text-gray-600 bg-blue-50 border border-blue-200 rounded-lg p-3">
                                Sözleşme onayı hukuken kişiye özel olduğu için davet kaydı <strong>⚪ Beyaz (Davet Edildi)</strong> olarak eklenir. Kaydettikten sonra aşağıdaki katılımcı listesinden <strong>E-Posta</strong> veya <strong>WhatsApp</strong> ile davet mesajı gönderebilirsiniz.
                            </p>

                            {/* Kayıtlı Bursverenden Hızlı Seç (Sadece yeni davet oluştururken) */}
                            {!savedInvitationId && (
                                <div className="space-y-1.5">
                                <label className="block text-xs font-semibold text-gray-700">
                                    Kayıtlı Bursverenlerden Seç (Hızlı Doldur)
                                </label>
                                <div className="relative">
                                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                                    <input
                                        type="text"
                                        value={inviteSearch}
                                        onChange={(e) => setInviteSearch(e.target.value)}
                                        placeholder="Ad, e-posta veya telefon ile ara..."
                                        className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                {filteredCandidates.length > 0 && (
                                    <div className="max-h-32 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-100">
                                        {filteredCandidates.map((u) => (
                                            <button
                                                key={u.id}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedInviteUserId(u.id);
                                                    setInviteeName(u.fullName);
                                                    setInviteeEmail(u.email || "");
                                                    setInviteePhone(normalizePhoneForInput(u.phone));
                                                }}
                                                className={`w-full text-left px-3 py-1.5 text-xs hover:bg-blue-50 flex items-center justify-between ${
                                                    selectedInviteUserId === u.id ? "bg-blue-50 font-bold text-blue-900" : ""
                                                }`}
                                            >
                                                <span>{u.fullName}</span>
                                                <span className="text-gray-400">{u.email || u.phone}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">Ad Soyad *</label>
                                    <input
                                        type="text"
                                        required
                                        value={inviteeName}
                                        onChange={(e) => setInviteeName(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-700 mb-1">E-Posta *</label>
                                    <input
                                        type="email"
                                        required
                                        value={inviteeEmail}
                                        onChange={(e) => setInviteeEmail(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">Telefon (Opsiyonel)</label>
                                <PhoneInput
                                    value={inviteePhone}
                                    onChange={(val: string) => setInviteePhone(val)}
                                    placeholder="00 90 5XX XXX XX XX"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-gray-700 mb-1">
                                    Kişisel Not (Opsiyonel — Otomatik davet metnine eklenir)
                                </label>
                                <textarea
                                    rows={2}
                                    value={inviteCustomMsg}
                                    onChange={(e) => setInviteCustomMsg(e.target.value)}
                                    placeholder="Örn: Bu güzel kalıcı eserde sizi de aramızda görmekten mutluluk duyarız."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                                />
                            </div>

                            <div className="flex items-center justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setInviteModalOpen(false)} disabled={inviting}>
                                    Vazgeç
                                </Button>
                                <Button type="submit" disabled={inviting} className="bg-[#1E3A5F] hover:bg-[#162d4a] text-white font-bold">
                                    {inviting ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                            Kaydediliyor...
                                        </>
                                    ) : (
                                        "Kaydet"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 4: Gizlilik Tercihi Güncelleme */}
            {privacyEditPart && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <Shield className="w-4 h-4 text-blue-600" />
                                Görünürlük Tercihlerini Güncelle
                            </h3>
                            <button type="button" onClick={() => setPrivacyEditPart(null)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>

                        <div className="space-y-3 text-sm">
                            <div className="space-y-1.5">
                                <div className="text-xs font-bold text-gray-600">İsim Görünürlüğü</div>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={editNameVis === "full"}
                                        onChange={() => setEditNameVis("full")}
                                    />
                                    <span>Adım Soyadım Açık Görünsün</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={editNameVis === "initials"}
                                        onChange={() => setEditNameVis("initials")}
                                    />
                                    <span>Baş Harflerimle Görünsün</span>
                                </label>
                            </div>

                            <div className="space-y-1.5 pt-2 border-t">
                                <div className="text-xs font-bold text-gray-600">Yatırım / Lot Görünürlüğü</div>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={editAmountVis === "visible"}
                                        onChange={() => setEditAmountVis("visible")}
                                    />
                                    <span>Yatırımlarım Görünsün</span>
                                </label>
                                <label className="flex items-center gap-2 cursor-pointer">
                                    <input
                                        type="radio"
                                        checked={editAmountVis === "hidden"}
                                        onChange={() => setEditAmountVis("hidden")}
                                    />
                                    <span>Yatırımlarım Gizli Kalsın</span>
                                </label>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t">
                            <Button type="button" variant="outline" onClick={() => setPrivacyEditPart(null)} disabled={savingPrivacy}>
                                Vazgeç
                            </Button>
                            <Button type="button" onClick={handleSavePrivacy} disabled={savingPrivacy} className="bg-blue-600 hover:bg-blue-700 text-white">
                                {savingPrivacy ? "Kaydediliyor..." : "Kaydet ve Logla"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 5: Katılımcı Dekont Yükle */}
            {receiptModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-blue-700 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <Upload className="w-5 h-5" />
                                EFT / Havale Dekontu Yükle
                            </div>
                            <button type="button" onClick={() => setReceiptModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitReceipt} className="p-6 space-y-4">
                            <p className="text-xs text-blue-900 bg-blue-50 border border-blue-200 rounded-lg p-3">
                                Taahhüt tutarınızı tek seferde veya 2–3 taksitte gönderebilirsiniz. Yüklediğiniz dekont vakıf yöneticisi tarafından banka hesabıyla eşleştirilip onaylandığında durumunuz otomatik güncellenir.
                            </p>

                            {myParticipations.length > 1 && (
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">
                                        Hangi Katılımınız İçin?
                                    </label>
                                    <select
                                        value={receiptPartId}
                                        onChange={(e) => {
                                            const pid = e.target.value;
                                            setReceiptPartId(pid);
                                            const p = myParticipations.find((x) => x.id === pid);
                                            if (p && p.remainingAmount && p.remainingAmount > 0) {
                                                setReceiptAmount(String(p.remainingAmount));
                                            }
                                        }}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                    >
                                        {myParticipations.map((p) => (
                                            <option key={p.id} value={p.id}>
                                                {p.lotCount} Lot ({formatTL(p.committedAmount || 0)})
                                                {p.onBehalfOfName ? ` — ${p.onBehalfOfName} adına` : ""} • Kalan:{" "}
                                                {formatTL(p.remainingAmount || 0)}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">
                                        Gönderilen Tutar (TL) *
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={receiptAmount}
                                        onChange={(e) => setReceiptAmount(e.target.value)}
                                        placeholder="Örn: 150000"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">
                                        Ödeme Tarihi *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={receiptDate}
                                        onChange={(e) => setReceiptDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Dekont Dosyası (PDF / JPG / PNG, Maks. 10 MB)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                        disabled={uploadingReceiptFile}
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleUploadFile(f, "participant");
                                        }}
                                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                    />
                                    {uploadingReceiptFile && (
                                        <Loader2 className="w-4 h-4 animate-spin text-blue-600 shrink-0" />
                                    )}
                                </div>
                                {receiptUrl && (
                                    <div className="mt-1.5 flex items-center gap-2 text-xs text-emerald-700 font-medium">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        <span className="truncate">{receiptFileName || "Dekont yüklendi"}</span>
                                        <a
                                            href={receiptUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="underline text-blue-700 shrink-0"
                                        >
                                            Önizle
                                        </a>
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Açıklama / Taksit Notu (Opsiyonel)
                                </label>
                                <input
                                    type="text"
                                    value={receiptNotes}
                                    onChange={(e) => setReceiptNotes(e.target.value)}
                                    placeholder="Örn: 1. Taksit EFT"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setReceiptModalOpen(false)}
                                    disabled={submittingReceipt}
                                >
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={submittingReceipt || uploadingReceiptFile}
                                    className="bg-blue-700 hover:bg-blue-800 text-white font-bold"
                                >
                                    {submittingReceipt ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                            Gönderiliyor...
                                        </>
                                    ) : (
                                        "Dekontu Onaya Gönder"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 6: Admin Doğrudan Tahsilat Girişi */}
            {isAdmin && adminPayPart && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-lg overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-emerald-700 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <Banknote className="w-5 h-5" />
                                Banka Ekstresinden Doğrudan Tahsilat Gir
                            </div>
                            <button type="button" onClick={() => setAdminPayPart(null)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSubmitAdminPayment} className="p-6 space-y-4">
                            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs space-y-1">
                                <div className="font-bold text-emerald-950 text-sm">
                                    {adminPayPart.realFullName || adminPayPart.displayName} ({adminPayPart.lotCount} Lot)
                                </div>
                                <div className="text-emerald-800">
                                    Taahhüt: <strong>{formatTL(adminPayPart.committedAmount || 0)}</strong> • Ödenen:{" "}
                                    <strong>{formatTL(adminPayPart.approvedPaidAmount || 0)}</strong> • Kalan:{" "}
                                    <strong>{formatTL(adminPayPart.remainingAmount || 0)}</strong>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">
                                        Tahsil Edilen Tutar (TL) *
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={adminPayAmount}
                                        onChange={(e) => setAdminPayAmount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">
                                        Valör / Ödeme Tarihi *
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={adminPayDate}
                                        onChange={(e) => setAdminPayDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Dekont Dosyası (Opsiyonel)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png,.webp"
                                        disabled={uploadingAdminFile}
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleUploadFile(f, "admin");
                                        }}
                                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-50 file:text-emerald-700 hover:file:bg-emerald-100"
                                    />
                                    {uploadingAdminFile && (
                                        <Loader2 className="w-4 h-4 animate-spin text-emerald-600 shrink-0" />
                                    )}
                                </div>
                                {adminPayReceiptUrl && (
                                    <div className="mt-1 text-xs text-emerald-700 font-medium">
                                        Yüklendi: {adminPayFileName}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Banka Referans / Açıklama Notu
                                </label>
                                <input
                                    type="text"
                                    value={adminPayNotes}
                                    onChange={(e) => setAdminPayNotes(e.target.value)}
                                    placeholder="Örn: VakıfBank EFT hareketinden işlendi"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                            </div>

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button
                                    type="button"
                                    variant="outline"
                                    onClick={() => setAdminPayPart(null)}
                                    disabled={submittingAdminPay}
                                >
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={submittingAdminPay || uploadingAdminFile}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                    {submittingAdminPay ? (
                                        <>
                                            <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                            İşleniyor...
                                        </>
                                    ) : (
                                        "Onaylı Tahsilat Olarak Kaydet"
                                    )}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL 7: Dekont Ret Gerekçesi */}
            {isAdmin && rejectTargetPayment && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-red-900 flex items-center gap-2">
                                <XCircle className="w-5 h-5 text-red-600" />
                                Dekontu Reddet
                            </h3>
                            <button type="button" onClick={() => setRejectTargetPayment(null)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>
                        <p className="text-xs text-gray-600">
                            <strong>{rejectTargetPayment.userName}</strong> adlı katılımcının{" "}
                            <strong>{formatTL(rejectTargetPayment.amount)}</strong> tutarındaki dekont kaydını reddetmek üzeresiniz. Ret gerekçesi katılımcıya bildirim olarak iletilecektir.
                        </p>
                        <div>
                            <label className="block text-xs font-bold text-gray-700 mb-1">
                                Ret Gerekçesi
                            </label>
                            <textarea
                                rows={3}
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                placeholder="Örn: Dekont tutarı hesap ekstresinde görünmemektedir, lütfen kontrol ediniz."
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-red-400 resize-none"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setRejectTargetPayment(null)}
                                disabled={reviewingPaymentId === rejectTargetPayment.id}
                            >
                                Vazgeç
                            </Button>
                            <Button
                                type="button"
                                onClick={handleConfirmRejectReceipt}
                                disabled={reviewingPaymentId === rejectTargetPayment.id}
                                className="bg-red-600 hover:bg-red-700 text-white font-bold"
                            >
                                {reviewingPaymentId === rejectTargetPayment.id
                                    ? "İşleniyor..."
                                    : "Reddet ve Bildir"}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 8: E-Posta Hatırlatma Onayı */}
            {isAdmin && emailReminderPart && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl shadow-xl border border-gray-200 w-full max-w-md p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-gray-900 flex items-center gap-2">
                                <Mail className="w-5 h-5 text-indigo-600" />
                                Ödeme Hatırlatma E-Postası Gönder
                            </h3>
                            <button type="button" onClick={() => setEmailReminderPart(null)}>
                                <X className="w-5 h-5 text-gray-400" />
                            </button>
                        </div>
                        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs space-y-1.5">
                            <div>
                                <span className="text-gray-500">Alıcı:</span>{" "}
                                <strong className="text-gray-900">
                                    {emailReminderPart.realFullName || emailReminderPart.displayName}
                                </strong>
                            </div>
                            <div>
                                <span className="text-gray-500">E-Posta:</span>{" "}
                                <strong className="text-gray-900">
                                    {emailReminderPart.userEmail || "Kayıtlı e-posta yok"}
                                </strong>
                            </div>
                            <div>
                                <span className="text-gray-500">Kalan Bakiye:</span>{" "}
                                <strong className="text-amber-700">
                                    {formatTL(emailReminderPart.remainingAmount || 0)}
                                </strong>
                            </div>
                            {fund.bankAccount?.iban && (
                                <div className="pt-1 border-t border-slate-200 text-blue-800">
                                    E-posta içeriğine fonun IBAN bilgisi (<code>{fund.bankAccount.iban}</code>) ve dekont yükleme bağlantısı otomatik eklenecektir.
                                </div>
                            )}
                        </div>
                        <div className="flex justify-end gap-2 pt-2 border-t">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setEmailReminderPart(null)}
                                disabled={sendingReminderEmail}
                            >
                                Vazgeç
                            </Button>
                            <Button
                                type="button"
                                onClick={handleConfirmSendReminderEmail}
                                disabled={sendingReminderEmail || !emailReminderPart.userEmail}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                            >
                                {sendingReminderEmail ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                                        Gönderiliyor...
                                    </>
                                ) : (
                                    "Hatırlatma Gönder"
                                )}
                            </Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


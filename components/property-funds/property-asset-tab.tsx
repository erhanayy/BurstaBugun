"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
    Building2,
    MapPin,
    FileText,
    Image as ImageIcon,
    Upload,
    Trash2,
    Edit3,
    Plus,
    KeyRound,
    ShieldAlert,
    CheckCircle2,
    AlertCircle,
    ExternalLink,
    X,
    Loader2,
    Maximize2,
    Receipt,
    Calendar,
    Phone,
    Mail,
    User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/phone-input";
import { toast } from "sonner";
import {
    upsertPropertyAsset,
    updatePropertyOccupancyStatus,
    upsertPropertyLease,
    type getPropertyFundDetailData,
} from "@/lib/actions/property-funds";
import {
    LEDGER_CATEGORY_META,
    type PropertyMediaItem,
} from "@/components/property-funds/status-meta";

type DetailPayload = NonNullable<Awaited<ReturnType<typeof getPropertyFundDetailData>>>;

export function PropertyAssetTab({
    data,
    onGoToLedger,
}: {
    data: DetailPayload;
    onGoToLedger: () => void;
}) {
    const router = useRouter();
    const { fund, asset, leases, ledgerEntries, ledgerSummary, stats, isAdmin } = data;

    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
    const fmtDate = (iso: string | null) =>
        iso ? new Date(iso).toLocaleDateString("tr-TR") : "—";

    // Acquisition ledger rows (for transparent Alım Bilançosu)
    const acquisitionRows = ledgerEntries.filter(
        (e) => LEDGER_CATEGORY_META[e.category]?.group === "acquisition"
    );

    const activeLease = leases.find((l) => l.isCurrent) || null;
    const pastLeases = leases.filter((l) => !l.isCurrent);

    // Lightbox photo preview
    const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

    // Asset Edit Modal State
    const [assetModalOpen, setAssetModalOpen] = useState(false);
    const [city, setCity] = useState(asset?.city || "");
    const [district, setDistrict] = useState(asset?.district || "");
    const [neighborhood, setNeighborhood] = useState(asset?.neighborhood || "");
    const [fullAddress, setFullAddress] = useState(asset?.fullAddress || "");
    const [areaSqm, setAreaSqm] = useState(asset?.areaSqm ? String(asset.areaSqm) : "");
    const [roomCount, setRoomCount] = useState(asset?.roomCount || "");
    const [floorInfo, setFloorInfo] = useState(asset?.floorInfo || "");
    const [buildingAge, setBuildingAge] = useState(asset?.buildingAge || "");
    const [purchaseDate, setPurchaseDate] = useState(
        asset?.purchaseDate ? asset.purchaseDate.slice(0, 10) : ""
    );
    const [purchasePrice, setPurchasePrice] = useState(
        asset?.purchasePrice ? String(asset.purchasePrice) : ""
    );
    const [occupancyStatus, setOccupancyStatus] = useState<"vacant" | "rented">(
        asset?.occupancyStatus || "vacant"
    );
    const [photos, setPhotos] = useState<PropertyMediaItem[]>(asset?.photos || []);
    const [documents, setDocuments] = useState<PropertyMediaItem[]>(asset?.documents || []);
    const [assetNotes, setAssetNotes] = useState(asset?.notes || "");
    const [markAsPurchased, setMarkAsPurchased] = useState(
        fund.status === "planning" || fund.status === "searching"
    );
    const [uploadingMedia, setUploadingMedia] = useState<"photo" | "doc" | "lease" | null>(null);
    const [savingAsset, setSavingAsset] = useState(false);

    // Lease Modal State (Admin KVKK)
    const [leaseModalOpen, setLeaseModalOpen] = useState(false);
    const [editingLeaseId, setEditingLeaseId] = useState<string | null>(null);
    const [tenantFullName, setTenantFullName] = useState("");
    const [tenantTc, setTenantTc] = useState("");
    const [tenantPhone, setTenantPhone] = useState("");
    const [tenantEmail, setTenantEmail] = useState("");
    const [monthlyRent, setMonthlyRent] = useState("");
    const [depositAmount, setDepositAmount] = useState("0");
    const [leaseStartDate, setLeaseStartDate] = useState(() => new Date().toISOString().slice(0, 10));
    const [leaseEndDate, setLeaseEndDate] = useState("");
    const [contractFileUrl, setContractFileUrl] = useState("");
    const [contractFileName, setContractFileName] = useState("");
    const [leaseNotes, setLeaseNotes] = useState("");
    const [activateFundStatus, setActivateFundStatus] = useState(fund.status !== "active");
    const [savingLease, setSavingLease] = useState(false);
    const [updatingOccupancy, setUpdatingOccupancy] = useState(false);

    const openAssetModal = () => {
        setCity(asset?.city || "");
        setDistrict(asset?.district || "");
        setNeighborhood(asset?.neighborhood || "");
        setFullAddress(asset?.fullAddress || "");
        setAreaSqm(asset?.areaSqm ? String(asset.areaSqm) : "");
        setRoomCount(asset?.roomCount || "");
        setFloorInfo(asset?.floorInfo || "");
        setBuildingAge(asset?.buildingAge || "");
        setPurchaseDate(asset?.purchaseDate ? asset.purchaseDate.slice(0, 10) : "");
        setPurchasePrice(asset?.purchasePrice ? String(asset.purchasePrice) : "");
        setOccupancyStatus(asset?.occupancyStatus || "vacant");
        setPhotos(asset?.photos || []);
        setDocuments(asset?.documents || []);
        setAssetNotes(asset?.notes || "");
        setMarkAsPurchased(fund.status === "planning" || fund.status === "searching");
        setAssetModalOpen(true);
    };

    const openNewLeaseModal = () => {
        setEditingLeaseId(null);
        setTenantFullName("");
        setTenantTc("");
        setTenantPhone("00 90 ");
        setTenantEmail("");
        setMonthlyRent("");
        setDepositAmount("0");
        setLeaseStartDate(new Date().toISOString().slice(0, 10));
        setLeaseEndDate("");
        setContractFileUrl("");
        setContractFileName("");
        setLeaseNotes("");
        setActivateFundStatus(fund.status !== "active");
        setLeaseModalOpen(true);
    };

    const openEditLeaseModal = (lease: DetailPayload["leases"][number]) => {
        setEditingLeaseId(lease.id);
        setTenantFullName(lease.tenantFullName || "");
        setTenantTc(lease.tenantTc || "");
        setTenantPhone(lease.tenantPhone || "00 90 ");
        setTenantEmail(lease.tenantEmail || "");
        setMonthlyRent(String(lease.monthlyRent));
        setDepositAmount(String(lease.depositAmount || 0));
        setLeaseStartDate(lease.startDate ? lease.startDate.slice(0, 10) : "");
        setLeaseEndDate(lease.endDate ? lease.endDate.slice(0, 10) : "");
        setContractFileUrl(lease.contractFileUrl || "");
        setContractFileName(lease.contractFileUrl ? "Mevcut Kontrat PDF" : "");
        setLeaseNotes(lease.notes || "");
        setActivateFundStatus(fund.status !== "active");
        setLeaseModalOpen(true);
    };

    const handleFileUpload = async (file: File, target: "photo" | "doc" | "lease") => {
        if (file.size > 10 * 1024 * 1024) {
            toast.error("Dosya boyutu en fazla 10 MB olabilir.");
            return;
        }
        setUploadingMedia(target);
        try {
            const fd = new FormData();
            fd.append("file", file);
            const res = await fetch("/api/upload", { method: "POST", body: fd });
            const json = await res.json();
            if (!res.ok || !json.url) {
                toast.error(json.error || "Dosya yüklenemedi.");
                return;
            }
            const item: PropertyMediaItem = {
                url: json.url,
                name: file.name,
                uploadedAt: new Date().toISOString(),
            };
            if (target === "photo") {
                setPhotos((prev) => [...prev, item]);
                toast.success("Ev fotoğrafı yüklendi.");
            } else if (target === "doc") {
                setDocuments((prev) => [...prev, item]);
                toast.success("Belge yüklendi.");
            } else {
                setContractFileUrl(json.url);
                setContractFileName(file.name);
                toast.success("Kira kontratı yüklendi.");
            }
        } catch {
            toast.error("Yükleme sırasında bağlantı hatası oluştu.");
        } finally {
            setUploadingMedia(null);
        }
    };

    const handleSaveAsset = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingAsset(true);
        try {
            const res = await upsertPropertyAsset({
                propertyFundId: fund.id,
                city,
                district,
                neighborhood,
                fullAddress,
                areaSqm: areaSqm ? Number(areaSqm) : null,
                roomCount,
                floorInfo,
                buildingAge,
                purchaseDate: purchaseDate || null,
                purchasePrice: purchasePrice ? Number(purchasePrice) : 0,
                occupancyStatus,
                photos,
                documents,
                notes: assetNotes,
                markAsPurchased,
            });
            if (res.success) {
                toast.success("Ev bilgileri, fotoğraflar ve tapu belgeleri kaydedildi.");
                setAssetModalOpen(false);
                router.refresh();
            } else {
                toast.error(res.error || "Kaydedilemedi.");
            }
        } finally {
            setSavingAsset(false);
        }
    };

    const handleSaveLease = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingLease(true);
        try {
            const res = await upsertPropertyLease({
                propertyFundId: fund.id,
                leaseId: editingLeaseId,
                tenantFullName,
                tenantTc,
                tenantPhone: tenantPhone.replace(/\D/g, "").length >= 10 ? tenantPhone.trim() : null,
                tenantEmail,
                monthlyRent: Number(monthlyRent),
                depositAmount: Number(depositAmount) || 0,
                startDate: leaseStartDate,
                endDate: leaseEndDate || null,
                contractFileUrl: contractFileUrl || null,
                isCurrent: true,
                notes: leaseNotes,
                activateFundStatus,
            });
            if (res.success) {
                toast.success("Kira kontratı kaydedildi (KVKK korumalı).");
                setLeaseModalOpen(false);
                router.refresh();
            } else {
                toast.error(res.error || "Kontrat kaydedilemedi.");
            }
        } finally {
            setSavingLease(false);
        }
    };

    const handleMarkVacant = async () => {
        setUpdatingOccupancy(true);
        try {
            const res = await updatePropertyOccupancyStatus(fund.id, "vacant");
            if (res.success) {
                toast.success("Ev 'Kiracı Aranıyor / Boş' olarak işaretlendi. Fon statüsü Mavi kalmaya devam eder.");
                router.refresh();
            } else {
                toast.error(res.error || "Durum güncellenemedi.");
            }
        } finally {
            setUpdatingOccupancy(false);
        }
    };

    return (
        <div className="p-4 sm:p-6 space-y-6">
            {/* Üst Başlık ve Admin Aksiyonları */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                        <Building2 className="w-5 h-5 text-emerald-600" />
                        1:1 Ev Kaydı, Belgeler ve Alım Bilançosu
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Ev fotoğrafları, açık adres, tapu belgeleri ve satın alma bilançosu bu fona dahil tüm katılımcılara şeffafça sunulur.
                    </p>
                </div>
                {isAdmin && (
                    <div className="flex items-center gap-2 flex-wrap">
                        <Button
                            type="button"
                            size="sm"
                            onClick={openAssetModal}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                        >
                            {asset ? <Edit3 className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                            {asset ? "Ev Bilgilerini Düzenle" : "Ev Kaydı Oluştur"}
                        </Button>
                        {asset && (
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={openNewLeaseModal}
                                className="border-blue-300 text-blue-800 hover:bg-blue-50 gap-1.5"
                            >
                                <KeyRound className="w-4 h-4" />
                                + Kiracı / Kontrat Ekle
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {!asset ? (
                <div className="rounded-2xl border-2 border-dashed border-gray-300 bg-slate-50/70 p-10 text-center space-y-3">
                    <Building2 className="w-10 h-10 mx-auto text-gray-400" />
                    <h3 className="text-base font-bold text-gray-800">
                        Henüz Bu Fona Eşlenmiş Bir Ev Kaydı Bulunmuyor
                    </h3>
                    <p className="text-sm text-gray-500 max-w-md mx-auto">
                        Fon hedeflenen tutara ulaşıp gayrimenkul satın alındığında adres, fotoğraflar, tapu belgeleri ve alım bilançosu burada yayınlanacaktır.
                    </p>
                    {isAdmin && (
                        <Button
                            type="button"
                            onClick={openAssetModal}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 mt-2"
                        >
                            <Plus className="w-4 h-4" />
                            1:1 Ev Kaydı Oluştur
                        </Button>
                    )}
                </div>
            ) : (
                <div className="space-y-6">
                    {/* Ev Özellikleri & Fotoğraf Galerisi */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                        {/* Adres ve Fiziksel Bilgiler */}
                        <div className="lg:col-span-2 rounded-xl border border-gray-200 bg-white p-5 space-y-4 shadow-2xs">
                            <div className="flex items-start justify-between gap-3 flex-wrap">
                                <div className="flex items-start gap-2.5">
                                    <MapPin className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                                    <div>
                                        <div className="text-sm font-bold text-gray-900">
                                            {[asset.neighborhood, asset.district, asset.city]
                                                .filter(Boolean)
                                                .join(" / ") || "Konum Belirtilmemiş"}
                                        </div>
                                        {asset.fullAddress && (
                                            <p className="text-xs text-gray-600 mt-1 leading-relaxed">
                                                {asset.fullAddress}
                                            </p>
                                        )}
                                    </div>
                                </div>
                                <span
                                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${
                                        asset.occupancyStatus === "rented"
                                            ? "bg-blue-100 text-blue-800 border-blue-300"
                                            : "bg-orange-100 text-orange-800 border-orange-300"
                                    }`}
                                >
                                    {asset.occupancyStatus === "rented" ? (
                                        <>
                                            <CheckCircle2 className="w-3.5 h-3.5" />
                                            Kirada (Aktif)
                                        </>
                                    ) : (
                                        <>
                                            <AlertCircle className="w-3.5 h-3.5" />
                                            Kiracı Aranıyor / Boş
                                        </>
                                    )}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-100 text-xs">
                                <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                                    <div className="text-gray-500">Alan / Oda</div>
                                    <div className="font-bold text-gray-900 mt-0.5">
                                        {asset.areaSqm ? `${asset.areaSqm} m²` : "—"}
                                        {asset.roomCount ? ` • ${asset.roomCount}` : ""}
                                    </div>
                                </div>
                                <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                                    <div className="text-gray-500">Kat / Bina Yaşı</div>
                                    <div className="font-bold text-gray-900 mt-0.5">
                                        {asset.floorInfo || "—"}
                                        {asset.buildingAge ? ` • ${asset.buildingAge}` : ""}
                                    </div>
                                </div>
                                <div className="bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                                    <div className="text-gray-500">Alım Tarihi</div>
                                    <div className="font-bold text-gray-900 mt-0.5">
                                        {fmtDate(asset.purchaseDate)}
                                    </div>
                                </div>
                                <div className="bg-emerald-50 rounded-lg p-2.5 border border-emerald-200">
                                    <div className="text-emerald-800">Tapu / Alım Bedeli</div>
                                    <div className="font-bold text-emerald-950 mt-0.5">
                                        {formatTL(asset.purchasePrice)}
                                    </div>
                                </div>
                            </div>

                            {asset.notes && (
                                <p className="text-xs text-gray-600 bg-gray-50 rounded-lg p-3 border border-gray-100">
                                    {asset.notes}
                                </p>
                            )}

                            {/* Fotoğraf Galerisi */}
                            <div className="space-y-2 pt-2">
                                <div className="text-xs font-bold uppercase tracking-wide text-gray-600 flex items-center gap-1.5">
                                    <ImageIcon className="w-4 h-4 text-blue-600" />
                                    Ev Fotoğrafları ({asset.photos.length})
                                </div>
                                {asset.photos.length === 0 ? (
                                    <p className="text-xs text-gray-400 italic">
                                        Henüz ev fotoğrafı eklenmemiş.
                                    </p>
                                ) : (
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {asset.photos.map((photo, idx) => (
                                            <button
                                                key={`${photo.url}-${idx}`}
                                                type="button"
                                                onClick={() => setLightboxUrl(photo.url)}
                                                className="group relative aspect-4/3 rounded-xl overflow-hidden border border-gray-200 bg-gray-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                                            >
                                                <img
                                                    src={photo.url}
                                                    alt={photo.name}
                                                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                                                />
                                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                                    <Maximize2 className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Tapu & Resmi Belgeler Kartı */}
                        <div className="rounded-xl border border-gray-200 bg-white p-5 space-y-3 shadow-2xs flex flex-col justify-between">
                            <div className="space-y-3">
                                <div className="text-xs font-bold uppercase tracking-wide text-gray-700 flex items-center gap-1.5">
                                    <FileText className="w-4 h-4 text-indigo-600" />
                                    Tapu &amp; Ekspertiz Belgeleri ({asset.documents.length})
                                </div>
                                <p className="text-[11px] text-gray-500">
                                    Bu fona katkı sunan tüm bağışçılar tapu ve resmi alım belgelerini şeffaflık gereği inceleyebilir.
                                </p>
                                {asset.documents.length === 0 ? (
                                    <div className="text-xs text-gray-400 italic py-4 text-center bg-slate-50 rounded-lg border border-dashed border-gray-200">
                                        Henüz tapu veya resmi belge yüklenmemiş.
                                    </div>
                                ) : (
                                    <div className="space-y-2">
                                        {asset.documents.map((doc, idx) => (
                                            <a
                                                key={`${doc.url}-${idx}`}
                                                href={doc.url}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 text-xs font-semibold text-indigo-900 transition-colors"
                                            >
                                                <span className="flex items-center gap-2 truncate">
                                                    <FileText className="w-4 h-4 text-indigo-600 shrink-0" />
                                                    <span className="truncate">{doc.name}</span>
                                                </span>
                                                <ExternalLink className="w-3.5 h-3.5 shrink-0 text-indigo-600" />
                                            </a>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {isAdmin && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={openAssetModal}
                                    className="w-full text-xs gap-1.5 mt-3"
                                >
                                    <Upload className="w-3.5 h-3.5" />
                                    Fotoğraf / Tapu Belgesi Ekle
                                </Button>
                            )}
                        </div>
                    </div>

                    {/* Alım Bilançosu (Şeffaf Muhasebe Özeti) */}
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Receipt className="w-4 h-4 text-slate-700" />
                                Ev Alım Bilançosu (Fon Bağışları vs. Alım Maliyetleri)
                            </div>
                            <button
                                type="button"
                                onClick={onGoToLedger}
                                className="text-xs font-semibold text-blue-700 hover:underline"
                            >
                                Gelir-Gider Defterinde Tüm Kalemleri Gör →
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div className="bg-white rounded-lg p-3 border border-emerald-200">
                                <div className="text-xs text-gray-500">Onaylı Toplanan Fon</div>
                                <div className="text-lg font-extrabold text-emerald-700">
                                    {formatTL(stats.totalApprovedCollected)}
                                </div>
                            </div>
                            <div className="bg-white rounded-lg p-3 border border-rose-200">
                                <div className="text-xs text-gray-500">
                                    Alım Maliyetleri (Ev + Tapu + Komisyon + Tadilat)
                                </div>
                                <div className="text-lg font-extrabold text-rose-700">
                                    {formatTL(ledgerSummary.acquisitionExpenses)}
                                </div>
                            </div>
                            <div className="bg-white rounded-lg p-3 border border-blue-200">
                                <div className="text-xs text-gray-500">
                                    Alım Sonrası Kalan Nakit (Rezerv / Burs Havuzu)
                                </div>
                                <div
                                    className={`text-lg font-extrabold ${
                                        ledgerSummary.acquisitionRemainingCash >= 0
                                            ? "text-blue-800"
                                            : "text-red-700"
                                    }`}
                                >
                                    {formatTL(ledgerSummary.acquisitionRemainingCash)}
                                </div>
                            </div>
                        </div>

                        {acquisitionRows.length > 0 ? (
                            <div className="bg-white rounded-lg border border-slate-200 divide-y divide-slate-100 text-xs">
                                {acquisitionRows.map((row) => (
                                    <div
                                        key={row.id}
                                        className="px-3.5 py-2 flex items-center justify-between gap-2"
                                    >
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-semibold text-gray-800">{row.title}</span>
                                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                                                {LEDGER_CATEGORY_META[row.category]?.label || row.category}
                                            </span>
                                            <span className="text-gray-400">
                                                {fmtDate(row.transactionDate)}
                                            </span>
                                        </div>
                                        <div className="font-bold text-rose-700 whitespace-nowrap">
                                            -{formatTL(row.amount)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-gray-500">
                                Alım kalemleri (ev bedeli, tapu harcı, emlakçı komisyonu, tadilat) <strong>Gelir, Gider &amp; Kasa</strong> sekmesinden işlendiğinde burada bilanço olarak özetlenir.
                            </p>
                        )}
                    </div>

                    {/* KVKK Korumalı Kira & Kiracı Yönetimi */}
                    <div className="rounded-xl border border-blue-200 bg-blue-50/30 p-5 space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div>
                                <h3 className="text-sm font-bold text-blue-950 flex items-center gap-2">
                                    <KeyRound className="w-4 h-4 text-blue-700" />
                                    Kira Durumu &amp; Kontrat Bilgisi
                                </h3>
                                {!isAdmin && (
                                    <p className="text-[11px] text-blue-800/80 mt-0.5 flex items-center gap-1">
                                        <ShieldAlert className="w-3.5 h-3.5" />
                                        KVKK gereği kiracı kişisel bilgileri (ad-soyad, TC, telefon, kontrat PDF) gizlenmiştir; yalnızca aylık kira ve doluluk durumu paylaşılır.
                                    </p>
                                )}
                            </div>
                            {isAdmin && (
                                <div className="flex items-center gap-2">
                                    {asset.occupancyStatus === "rented" && (
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="outline"
                                            disabled={updatingOccupancy}
                                            onClick={handleMarkVacant}
                                            className="border-orange-300 bg-orange-50 text-orange-800 hover:bg-orange-100 text-xs"
                                        >
                                            {updatingOccupancy ? "Güncelleniyor..." : "Kiracı Ayrıldı (Boş İşaretle)"}
                                        </Button>
                                    )}
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={openNewLeaseModal}
                                        className="bg-blue-700 hover:bg-blue-800 text-white text-xs gap-1"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        Yeni Kontrat
                                    </Button>
                                </div>
                            )}
                        </div>

                        {activeLease ? (
                            <div className="bg-white rounded-xl border border-blue-200 p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                    <div className="flex items-center gap-3 flex-wrap">
                                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800">
                                            Aktif Kira Kontratı
                                        </span>
                                        <span className="text-base font-extrabold text-blue-950">
                                            Aylık Kira: {formatTL(activeLease.monthlyRent)}
                                        </span>
                                        {activeLease.depositAmount > 0 && (
                                            <span className="text-xs text-gray-600">
                                                Depozito: <strong>{formatTL(activeLease.depositAmount)}</strong>
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-gray-600 flex items-center gap-1.5">
                                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                                        {fmtDate(activeLease.startDate)} – {fmtDate(activeLease.endDate)}
                                    </div>
                                </div>

                                {/* Yalnızca Admin görür (KVKK) */}
                                {isAdmin && activeLease.tenantFullName && (
                                    <div className="pt-3 border-t border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 rounded-lg p-3 text-xs">
                                        <div className="space-y-1">
                                            <div className="text-[10px] uppercase font-bold text-amber-800 flex items-center gap-1">
                                                <ShieldAlert className="w-3 h-3" />
                                                KVKK Korumalı — Sadece Vakıf Yönetimi Görür
                                            </div>
                                            <div className="flex items-center gap-4 flex-wrap font-semibold text-gray-900">
                                                <span className="inline-flex items-center gap-1">
                                                    <User className="w-3.5 h-3.5 text-gray-500" />
                                                    {activeLease.tenantFullName}
                                                </span>
                                                {activeLease.tenantTc && (
                                                    <span className="text-gray-600">TC: {activeLease.tenantTc}</span>
                                                )}
                                                {activeLease.tenantPhone && (
                                                    <span className="inline-flex items-center gap-1 text-gray-600">
                                                        <Phone className="w-3 h-3" />
                                                        {activeLease.tenantPhone}
                                                    </span>
                                                )}
                                                {activeLease.tenantEmail && (
                                                    <span className="inline-flex items-center gap-1 text-gray-600">
                                                        <Mail className="w-3 h-3" />
                                                        {activeLease.tenantEmail}
                                                    </span>
                                                )}
                                            </div>
                                            {activeLease.notes && (
                                                <p className="text-gray-500">{activeLease.notes}</p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            {activeLease.contractFileUrl && (
                                                <a
                                                    href={activeLease.contractFileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-700 font-semibold hover:bg-blue-50"
                                                >
                                                    <ExternalLink className="w-3.5 h-3.5" />
                                                    Kontrat PDF
                                                </a>
                                            )}
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="outline"
                                                onClick={() => openEditLeaseModal(activeLease)}
                                                className="h-8 text-xs"
                                            >
                                                Düzenle
                                            </Button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="bg-white rounded-xl border border-orange-200 p-4 text-xs text-orange-900 flex items-center gap-2">
                                <AlertCircle className="w-4 h-4 text-orange-600 shrink-0" />
                                <span>
                                    Şu an aktif bir kira kontratı bulunmuyor (Ev durumu:{" "}
                                    <strong>{asset.occupancyStatus === "rented" ? "Kirada" : "Kiracı Aranıyor / Boş"}</strong>).
                                </span>
                            </div>
                        )}

                        {pastLeases.length > 0 && (
                            <div className="space-y-1.5">
                                <div className="text-[11px] font-bold uppercase text-gray-500">
                                    Geçmiş Kira Dönemleri ({pastLeases.length})
                                </div>
                                <div className="space-y-1">
                                    {pastLeases.map((pl) => (
                                        <div
                                            key={pl.id}
                                            className="bg-white/80 border border-gray-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs text-gray-600"
                                        >
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span>
                                                    {fmtDate(pl.startDate)} – {fmtDate(pl.endDate)}
                                                </span>
                                                <span className="font-bold text-gray-800">
                                                    {formatTL(pl.monthlyRent)} / ay
                                                </span>
                                                {isAdmin && pl.tenantFullName && (
                                                    <span className="text-gray-500">({pl.tenantFullName})</span>
                                                )}
                                            </div>
                                            {isAdmin && pl.contractFileUrl && (
                                                <a
                                                    href={pl.contractFileUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-blue-700 hover:underline font-semibold"
                                                >
                                                    Kontrat
                                                </a>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Fotoğraf Lightbox */}
            {lightboxUrl && (
                <div
                    className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setLightboxUrl(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
                        <button
                            type="button"
                            onClick={() => setLightboxUrl(null)}
                            className="absolute -top-10 right-0 text-white hover:text-gray-300 flex items-center gap-1 text-sm font-semibold"
                        >
                            <X className="w-5 h-5" />
                            Kapat
                        </button>
                        <img
                            src={lightboxUrl}
                            alt="Ev Fotoğrafı"
                            className="max-w-full max-h-[85vh] rounded-xl shadow-2xl object-contain"
                        />
                    </div>
                </div>
            )}

            {/* ADMIN MODAL: Ev Bilgileri & Fotoğraf / Tapu Yükleme */}
            {isAdmin && assetModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-emerald-700 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <Building2 className="w-5 h-5" />
                                {asset ? "Ev Bilgilerini & Belgeleri Güncelle" : "1:1 Ev Kaydı Oluştur"}
                            </div>
                            <button type="button" onClick={() => setAssetModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveAsset} className="flex-1 overflow-y-auto p-6 space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">İl</label>
                                    <input
                                        type="text"
                                        value={city}
                                        onChange={(e) => setCity(e.target.value)}
                                        placeholder="Örn: İstanbul"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">İlçe</label>
                                    <input
                                        type="text"
                                        value={district}
                                        onChange={(e) => setDistrict(e.target.value)}
                                        placeholder="Örn: Kadıköy"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Mahalle</label>
                                    <input
                                        type="text"
                                        value={neighborhood}
                                        onChange={(e) => setNeighborhood(e.target.value)}
                                        placeholder="Örn: Kozyatağı"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Açık Adres</label>
                                <textarea
                                    rows={2}
                                    value={fullAddress}
                                    onChange={(e) => setFullAddress(e.target.value)}
                                    placeholder="Cadde, sokak, bina ve daire bilgisi..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Alan (m²)</label>
                                    <input
                                        type="number"
                                        min={1}
                                        value={areaSqm}
                                        onChange={(e) => setAreaSqm(e.target.value)}
                                        placeholder="95"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Oda Sayısı</label>
                                    <input
                                        type="text"
                                        value={roomCount}
                                        onChange={(e) => setRoomCount(e.target.value)}
                                        placeholder="2+1"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Kat</label>
                                    <input
                                        type="text"
                                        value={floorInfo}
                                        onChange={(e) => setFloorInfo(e.target.value)}
                                        placeholder="3. Kat"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Bina Yaşı</label>
                                    <input
                                        type="text"
                                        value={buildingAge}
                                        onChange={(e) => setBuildingAge(e.target.value)}
                                        placeholder="5 Yaşında"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Alım Tarihi</label>
                                    <input
                                        type="date"
                                        value={purchaseDate}
                                        onChange={(e) => setPurchaseDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Tapu / Alım Bedeli (TL)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={purchasePrice}
                                        onChange={(e) => setPurchasePrice(e.target.value)}
                                        placeholder="4500000"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Doluluk Durumu</label>
                                    <select
                                        value={occupancyStatus}
                                        onChange={(e) => setOccupancyStatus(e.target.value as "vacant" | "rented")}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white outline-none focus:ring-2 focus:ring-emerald-500"
                                    >
                                        <option value="vacant">Kiracı Aranıyor / Boş</option>
                                        <option value="rented">Kirada</option>
                                    </select>
                                </div>
                            </div>

                            {/* Fotoğraf Yükleme */}
                            <div className="p-3.5 rounded-xl border border-gray-200 bg-slate-50 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-gray-700">Ev Fotoğrafları</span>
                                    {uploadingMedia === "photo" && (
                                        <span className="text-xs text-blue-600 flex items-center gap-1">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Yükleniyor...
                                        </span>
                                    )}
                                </div>
                                <input
                                    type="file"
                                    accept=".jpg,.jpeg,.png,.webp"
                                    disabled={uploadingMedia !== null}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleFileUpload(f, "photo");
                                        e.target.value = "";
                                    }}
                                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-emerald-100 file:text-emerald-800 hover:file:bg-emerald-200"
                                />
                                {photos.length > 0 && (
                                    <div className="flex flex-wrap gap-2 pt-1">
                                        {photos.map((p, idx) => (
                                            <div
                                                key={`${p.url}-${idx}`}
                                                className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-lg px-2 py-1 text-xs"
                                            >
                                                <img src={p.url} alt={p.name} className="w-7 h-7 rounded object-cover" />
                                                <span className="max-w-[120px] truncate">{p.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                                                    className="text-red-500 hover:text-red-700"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            {/* Tapu & Resmi Belge Yükleme */}
                            <div className="p-3.5 rounded-xl border border-gray-200 bg-slate-50 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-gray-700">
                                        Tapu &amp; Ekspertiz Belgeleri (PDF / Görsel)
                                    </span>
                                    {uploadingMedia === "doc" && (
                                        <span className="text-xs text-blue-600 flex items-center gap-1">
                                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Yükleniyor...
                                        </span>
                                    )}
                                </div>
                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp"
                                    disabled={uploadingMedia !== null}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) handleFileUpload(f, "doc");
                                        e.target.value = "";
                                    }}
                                    className="block w-full text-xs text-gray-600 file:mr-3 file:py-1 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-indigo-100 file:text-indigo-800 hover:file:bg-indigo-200"
                                />
                                {documents.length > 0 && (
                                    <div className="space-y-1 pt-1">
                                        {documents.map((d, idx) => (
                                            <div
                                                key={`${d.url}-${idx}`}
                                                className="flex items-center justify-between gap-2 bg-white border border-gray-200 rounded-lg px-2.5 py-1.5 text-xs"
                                            >
                                                <span className="truncate font-medium">{d.name}</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setDocuments((prev) => prev.filter((_, i) => i !== idx))}
                                                    className="text-red-500 hover:text-red-700"
                                                >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Notlar</label>
                                <textarea
                                    rows={2}
                                    value={assetNotes}
                                    onChange={(e) => setAssetNotes(e.target.value)}
                                    placeholder="Ev hakkında katılımcılara şeffaf bilgilendirme notu..."
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                                />
                            </div>

                            {(fund.status === "planning" || fund.status === "searching") && (
                                <label className="flex items-center gap-2 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg p-3 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={markAsPurchased}
                                        onChange={(e) => setMarkAsPurchased(e.target.checked)}
                                    />
                                    Kaydederken Ev Fonu statüsünü otomatik &ldquo;Yeşil — Ev Alındı&rdquo; yap
                                </label>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setAssetModalOpen(false)} disabled={savingAsset}>
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={savingAsset || uploadingMedia !== null}
                                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold"
                                >
                                    {savingAsset ? "Kaydediliyor..." : "Ev Bilgilerini Kaydet"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* ADMIN MODAL: Kiracı / Kira Kontratı (KVKK Korumalı) */}
            {isAdmin && leaseModalOpen && (
                <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
                    <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 bg-blue-800 text-white">
                            <div className="flex items-center gap-2 font-bold">
                                <KeyRound className="w-5 h-5" />
                                {editingLeaseId ? "Kira Kontratını Güncelle" : "Yeni Kiracı & Kira Kontratı Ekle"}
                            </div>
                            <button type="button" onClick={() => setLeaseModalOpen(false)} className="p-1 rounded-lg hover:bg-white/10">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSaveLease} className="flex-1 overflow-y-auto p-6 space-y-4">
                            <div className="text-xs bg-amber-50 border border-amber-200 text-amber-900 rounded-lg p-3 flex items-start gap-2">
                                <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                <span>
                                    Kiracı ad-soyad, TC, telefon, e-posta ve kontrat PDF bilgileri <strong>KVKK gereği yalnızca yöneticilere görünür</strong>; fon katılımcıları sadece aylık kira tutarını ve dönemi görür.
                                </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Kiracı Ad Soyad *</label>
                                    <input
                                        type="text"
                                        required
                                        value={tenantFullName}
                                        onChange={(e) => setTenantFullName(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">TC Kimlik No</label>
                                    <input
                                        type="text"
                                        value={tenantTc}
                                        onChange={(e) => setTenantTc(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Telefon</label>
                                    <PhoneInput
                                        value={tenantPhone}
                                        onChange={(val: string) => setTenantPhone(val)}
                                        placeholder="00 90 5XX XXX XX XX"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">E-Posta</label>
                                    <input
                                        type="email"
                                        value={tenantEmail}
                                        onChange={(e) => setTenantEmail(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Aylık Kira (TL) *</label>
                                    <input
                                        type="number"
                                        min={1}
                                        required
                                        value={monthlyRent}
                                        onChange={(e) => setMonthlyRent(e.target.value)}
                                        placeholder="35000"
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm font-bold outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Depozito (TL)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={depositAmount}
                                        onChange={(e) => setDepositAmount(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Başlangıç Tarihi *</label>
                                    <input
                                        type="date"
                                        required
                                        value={leaseStartDate}
                                        onChange={(e) => setLeaseStartDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-700 mb-1">Bitiş Tarihi (Opsiyonel)</label>
                                    <input
                                        type="date"
                                        value={leaseEndDate}
                                        onChange={(e) => setLeaseEndDate(e.target.value)}
                                        className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">
                                    Kira Kontratı PDF (Sadece Admin Görür)
                                </label>
                                <div className="flex items-center gap-2">
                                    <input
                                        type="file"
                                        accept=".pdf,.jpg,.jpeg,.png"
                                        disabled={uploadingMedia !== null}
                                        onChange={(e) => {
                                            const f = e.target.files?.[0];
                                            if (f) handleFileUpload(f, "lease");
                                        }}
                                        className="block w-full text-xs text-gray-600 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
                                    />
                                    {uploadingMedia === "lease" && (
                                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                                    )}
                                </div>
                                {contractFileUrl && (
                                    <div className="mt-1 text-xs text-emerald-700 font-medium">
                                        Yüklendi: {contractFileName}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-xs font-bold text-gray-700 mb-1">Yönetici Notu</label>
                                <input
                                    type="text"
                                    value={leaseNotes}
                                    onChange={(e) => setLeaseNotes(e.target.value)}
                                    placeholder="Örn: Her ayın 5'inde EFT, TÜFE artışlı"
                                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>

                            {fund.status !== "active" && (
                                <label className="flex items-center gap-2 text-xs font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-lg p-3 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={activateFundStatus}
                                        onChange={(e) => setActivateFundStatus(e.target.checked)}
                                    />
                                    Kaydederken Ev Fonu statüsünü otomatik &ldquo;Mavi — Kiraya Verildi &amp; Burs Vermeye Hazır&rdquo; yap
                                </label>
                            )}

                            <div className="flex justify-end gap-2 pt-3 border-t">
                                <Button type="button" variant="outline" onClick={() => setLeaseModalOpen(false)} disabled={savingLease}>
                                    Vazgeç
                                </Button>
                                <Button
                                    type="submit"
                                    disabled={savingLease || uploadingMedia !== null}
                                    className="bg-blue-700 hover:bg-blue-800 text-white font-bold"
                                >
                                    {savingLease ? "Kaydediliyor..." : "Kontratı Kaydet"}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}


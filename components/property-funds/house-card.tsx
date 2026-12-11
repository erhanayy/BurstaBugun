"use client";

import Link from "next/link";
import { GraduationCap, Users, ArrowRight, BellPlus, CheckCircle2, AlertCircle, Lock, Sparkles } from "lucide-react";
import type { PropertyFundSummaryCard } from "@/lib/actions/property-funds";
import { HOUSE_STATUS_META, PARTICIPANT_COLOR_META } from "./status-meta";

function ColorBubbleTooltip({
    dotClass,
    tooltip,
    count,
    label,
}: {
    dotClass: string;
    tooltip: string;
    count?: number;
    label?: string;
}) {
    return (
        <span className="relative inline-flex items-center gap-1.5 group cursor-help" title={tooltip}>
            <span className={`w-3.5 h-3.5 rounded-full inline-block shrink-0 shadow-xs ${dotClass}`} />
            {typeof count === "number" && <span className="text-xs font-bold text-gray-700">{count}</span>}
            {label && <span className="text-xs font-medium text-gray-700">{label}</span>}
            <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-30 w-52 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-[11px] leading-snug shadow-lg text-center">
                {tooltip}
            </span>
        </span>
    );
}

export function HouseCard({
    card,
    isAdmin,
    onRequestWaitlist,
    waitlistLoading,
}: {
    card: PropertyFundSummaryCard;
    isAdmin: boolean;
    onRequestWaitlist?: (fundId: string) => void;
    waitlistLoading?: boolean;
}) {
    const meta = HOUSE_STATUS_META[card.status];
    const progressPct =
        card.targetAmount > 0
            ? Math.min(100, Math.round((card.totalApprovedCollected / card.targetAmount) * 100))
            : 0;
    const committedPct =
        card.targetAmount > 0
            ? Math.min(100, Math.round((card.totalCommittedAmount / card.targetAmount) * 100))
            : 0;

    const showVacantBadge = card.status === "active" && card.occupancyStatus === "vacant";
    const formatTL = (v: number) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";

    const navColor = "var(--nav-bg, #1E3A5F)";
    const roofFillColor = card.status === "planning" ? "#FFFFFF" : meta.roofFill;

    return (
        <div className="flex flex-col group/card transition-transform duration-200 hover:-translate-y-0.5 drop-shadow-sm">
            {/* SVG Üçgen Çatı (Sol menü lacivert + birebir eşit 3px çizgi kalınlığı) */}
            <div className="relative w-full h-[92px] select-none z-10">
                <svg
                    viewBox="0 0 360 92"
                    preserveAspectRatio="none"
                    className="w-full h-full block overflow-visible"
                    aria-hidden="true"
                >
                    {/* Baca (çatı eğiminin arkasında, kapaklı) */}
                    <path
                        d="M 264 46 L 264 16 L 292 16 L 292 58 Z"
                        fill={roofFillColor}
                        stroke={navColor}
                        strokeWidth={3}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                    />
                    <rect
                        x="259"
                        y="12"
                        width="38"
                        height="6"
                        rx="1.5"
                        fill={navColor}
                    />
                    {/* Çatı Üçgeni (duvar kenarlarıyla birebir hizalı, 3px eşit kalınlık) */}
                    <polygon
                        points="1.5,90.5 180,4 358.5,90.5"
                        fill={roofFillColor}
                        stroke={navColor}
                        strokeWidth={3}
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                    />
                </svg>

                {/* Çatı İçi: 1 Kadın + 1 Erkek Kepli Üniversiteli Öğrenci Vektör Avatarları */}
                <div
                    className="absolute inset-x-0 bottom-2 flex items-end justify-center pointer-events-none"
                    title="Bugünkü Bağışınız ile Hayat Boyu Yardım — Bu evin çatısı altında yetişen bursiyerler"
                >
                    <svg
                        width="118"
                        height="54"
                        viewBox="0 0 118 54"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        aria-label="Kadın ve erkek üniversiteli öğrenci avatarları"
                    >
                        <defs>
                            <clipPath id={`female-clip-${card.id}`}>
                                <circle cx="38" cy="32" r="19" />
                            </clipPath>
                            <clipPath id={`male-clip-${card.id}`}>
                                <circle cx="80" cy="32" r="19" />
                            </clipPath>
                        </defs>

                        {/* Ortadaki ince altın yıldız ışıltısı */}
                        <path
                            d="M59 10L60.2 13.3L63.5 14.5L60.2 15.7L59 19L57.8 15.7L54.5 14.5L57.8 13.3L59 10Z"
                            fill="#D9A74A"
                        />

                        {/* ── SOL: KADIN ÜNİVERSİTELİ ÖĞRENCİ ── */}
                        <circle cx="38" cy="32" r="19.5" fill="#EEF2FF" stroke={navColor} strokeWidth="1.6" />
                        <g clipPath={`url(#female-clip-${card.id})`}>
                            {/* Omuz & Cübbe */}
                            <path d="M21 53C22.5 43.5 29.5 40 38 40C46.5 40 53.5 43.5 55 53H21Z" fill={navColor} />
                            {/* Beyaz Yaka */}
                            <path d="M33.5 40.5L38 46.5L42.5 40.5H33.5Z" fill="#FFFFFF" />
                            {/* Omuza inen saç (arka katman) */}
                            <path
                                d="M27.5 28C27.5 21 32 18 38 18C44 18 48.5 21 48.5 28L49.5 39C49.5 40.5 47.8 41.5 46.2 41L44 39.5V31H32V39.5L29.8 41C28.2 41.5 26.5 40.5 26.5 39L27.5 28Z"
                                fill="#3B2F2F"
                            />
                            {/* Boyun */}
                            <rect x="35.2" y="36" width="5.6" height="5.5" rx="2.5" fill="#F6CEB2" />
                            {/* Yüz */}
                            <ellipse cx="38" cy="29.5" rx="7.6" ry="8.4" fill="#FDE1CB" />
                            {/* Ön saç perçemi */}
                            <path
                                d="M30.4 27.5C31.5 22.8 35.5 21.8 39 22C42.2 22.2 44.5 24 45.6 27C44.5 24.5 41.8 23.6 38.5 23.8C35.2 24 32.2 25.2 30.4 27.5Z"
                                fill="#3B2F2F"
                            />
                            {/* Gözler & Gülümseme */}
                            <circle cx="35.2" cy="29.6" r="1.05" fill="#1E293B" />
                            <circle cx="40.8" cy="29.6" r="1.05" fill="#1E293B" />
                            <path d="M35.6 33.2C36.8 34.4 39.2 34.4 40.4 33.2" stroke="#9A5B47" strokeWidth="1.2" strokeLinecap="round" />
                        </g>
                        {/* Kadın Öğrenci Kepi (çember üstünde taşan şık kep) */}
                        <path d="M31.5 18.2V21.5C33.5 22.8 42.5 22.8 44.5 21.5V18.2H31.5Z" fill={navColor} />
                        <polygon points="38,11 26.5,16.5 38,21.5 49.5,16.5" fill={navColor} stroke="#FFFFFF" strokeWidth="0.7" strokeLinejoin="round" />
                        {/* Altın Püskül */}
                        <path d="M47.8 17.2V23.2" stroke="#D9A74A" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="47.8" cy="24.2" r="1.6" fill="#D9A74A" />

                        {/* ── SAĞ: ERKEK ÜNİVERSİTELİ ÖĞRENCİ ── */}
                        <circle cx="80" cy="32" r="19.5" fill="#EFF6FF" stroke={navColor} strokeWidth="1.6" />
                        <g clipPath={`url(#male-clip-${card.id})`}>
                            {/* Omuz & Cübbe */}
                            <path d="M62 53C63.8 43 71 39.5 80 39.5C89 39.5 96.2 43 98 53H62Z" fill={navColor} />
                            {/* Gömlek Yaka & Altın Kravat */}
                            <path d="M75.2 40L80 46.8L84.8 40H75.2Z" fill="#FFFFFF" />
                            <path d="M79 42.5L80 47.5L81 42.5L80 41L79 42.5Z" fill="#D9A74A" />
                            {/* Boyun */}
                            <rect x="77" y="35.8" width="6" height="5.5" rx="2.5" fill="#EEC3A3" />
                            {/* Yüz */}
                            <ellipse cx="80" cy="29.3" rx="7.8" ry="8.5" fill="#FAD7BD" />
                            {/* Kısa Saç */}
                            <path
                                d="M72.2 28C72.2 22.2 75.5 19.5 80 19.5C84.5 19.5 87.8 22.2 87.8 28C86.8 24.8 84 23.2 80 23.2C76 23.2 73.2 24.8 72.2 28Z"
                                fill="#1E293B"
                            />
                            {/* Gözler & Gülümseme */}
                            <circle cx="77.1" cy="29.5" r="1.05" fill="#1E293B" />
                            <circle cx="82.9" cy="29.5" r="1.05" fill="#1E293B" />
                            <path d="M77.5 33.2C78.8 34.4 81.2 34.4 82.5 33.2" stroke="#9A5B47" strokeWidth="1.2" strokeLinecap="round" />
                        </g>
                        {/* Erkek Öğrenci Kepi */}
                        <path d="M73.5 18.2V21.5C75.5 22.8 84.5 22.8 86.5 21.5V18.2H73.5Z" fill={navColor} />
                        <polygon points="80,11 68.5,16.5 80,21.5 91.5,16.5" fill={navColor} stroke="#FFFFFF" strokeWidth="0.7" strokeLinejoin="round" />
                        {/* Altın Püskül */}
                        <path d="M89.8 17.2V23.2" stroke="#D9A74A" strokeWidth="1.4" strokeLinecap="round" />
                        <circle cx="89.8" cy="24.2" r="1.6" fill="#D9A74A" />
                    </svg>
                </div>
            </div>

            {/* Ev Gövdesi (Çatı ile birebir aynı 3px lacivert çerçeve) */}
            <div
                style={{ borderColor: navColor }}
                className={`flex-1 flex flex-col rounded-b-2xl border-[3px] border-t-0 ${
                    card.status === "planning" ? "bg-white" : meta.bodyBg
                } overflow-visible p-4 gap-3.5 -mt-[1.5px]`}
            >
                {/* Kod, Başlık ve Rozetler */}
                <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900/5 text-slate-700 border border-slate-200">
                            {card.code}
                        </span>
                        <div className="flex items-center gap-1.5 flex-wrap">
                            {/* Ev Durum Rozeti (Tooltip ile — Katılıma Açık rozetinin hemen yanında) */}
                            <span
                                className={`relative inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border cursor-help group ${meta.badgeBg}`}
                                title={meta.tooltip}
                            >
                                <span className={`w-2 h-2 rounded-full ${meta.dotClass}`} />
                                {meta.shortLabel}
                                <span className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-40 w-60 px-3 py-2 rounded-lg bg-slate-900 text-white text-[11px] font-normal leading-snug shadow-xl text-center">
                                    {meta.tooltip}
                                </span>
                            </span>
                            {showVacantBadge && (
                                <span
                                    className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 border border-orange-300"
                                    title="Ev kiraya verilmeye hazır, şu an yeni kiracı aranıyor."
                                >
                                    <AlertCircle className="w-3 h-3" />
                                    Kiracı Aranıyor
                                </span>
                            )}
                            {card.isOpenForParticipation ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100/80 text-emerald-800 border border-emerald-200">
                                    Katılıma Açık
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-gray-200/80 text-gray-700 border border-gray-300">
                                    <Lock className="w-2.5 h-2.5" />
                                    Katılıma Kapalı
                                </span>
                            )}
                            {card.hasCurrentUserPendingInvite && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-300">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    Davetlisiniz
                                </span>
                            )}
                        </div>
                    </div>

                    <h3 className="text-base font-bold text-gray-900 leading-snug line-clamp-2">
                        {card.title}
                    </h3>

                    <div className="text-xs text-gray-600 flex items-center justify-between">
                        <span>
                            1 Lot: <strong className="text-gray-900">{formatTL(card.lotAmount)}</strong>
                        </span>
                        <span>
                            Hedef: <strong className="text-gray-900">{card.targetLotCount} Lot</strong> ({formatTL(card.targetAmount)})
                        </span>
                    </div>
                </div>

                {/* İlerleme Çubuğu (Toplanan / Taahhüt) */}
                <div className="bg-white/80 rounded-xl p-2.5 border border-gray-200/80 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="text-gray-600 font-medium">Toplanan / Hedef</span>
                        <span className="font-bold text-gray-900">
                            {formatTL(card.totalApprovedCollected)}{" "}
                            <span className="text-gray-400 font-normal">({progressPct}%)</span>
                        </span>
                    </div>
                    <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden relative">
                        {/* Taahhüt gölgesi */}
                        <div
                            className="absolute inset-y-0 left-0 bg-amber-300/60 transition-all"
                            style={{ width: `${committedPct}%` }}
                        />
                        {/* Onaylı ödenen */}
                        <div
                            className="absolute inset-y-0 left-0 bg-emerald-500 transition-all"
                            style={{ width: `${progressPct}%` }}
                        />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-gray-500">
                        <span>Taahhüt: {card.totalCommittedLots} Lot ({formatTL(card.totalCommittedAmount)})</span>
                        {isAdmin && card.pendingReceiptCount > 0 && (
                            <span className="text-amber-700 font-semibold">
                                {card.pendingReceiptCount} dekont onay bekliyor
                            </span>
                        )}
                    </div>
                </div>

                {/* Evin İçinde: Katılımcı Listesi & Renk Skalası */}
                <div className="bg-white/90 rounded-xl p-3 border border-gray-200/80 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-gray-800">
                            <Users className="w-3.5 h-3.5 text-blue-600" />
                            <span>Katılımcılar ({card.uniqueParticipantCount})</span>
                        </div>

                        {/* Renk Balonları (Tooltip ile) */}
                        <div className="flex items-center gap-2.5">
                            <ColorBubbleTooltip
                                dotClass={PARTICIPANT_COLOR_META.green.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.green.tooltip}
                                count={card.participantColorCounts.greenPaid}
                            />
                            <ColorBubbleTooltip
                                dotClass={PARTICIPANT_COLOR_META.yellow.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.yellow.tooltip}
                                count={card.participantColorCounts.yellowCommitted}
                            />
                            <ColorBubbleTooltip
                                dotClass={PARTICIPANT_COLOR_META.white.dotClass}
                                tooltip={PARTICIPANT_COLOR_META.white.tooltip}
                                count={card.participantColorCounts.whiteInvited}
                            />
                        </div>
                    </div>

                    {/* Katılımcı önizleme listesi (sadece katılımcı veya admin görür) */}
                    {card.isCurrentUserParticipant || isAdmin ? (
                        card.participantPreviews.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto pt-0.5">
                                {card.participantPreviews.slice(0, 6).map((p) => {
                                    const pMeta = PARTICIPANT_COLOR_META[p.colorStatus];
                                    return (
                                        <span
                                            key={p.id}
                                            title={pMeta.tooltip}
                                            className={`inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-full border ${pMeta.badgeClass}`}
                                        >
                                            <span className={`w-2 h-2 rounded-full ${pMeta.dotClass}`} />
                                            <span className="truncate max-w-[130px] font-medium">
                                                {p.onBehalfOfName ? `${p.onBehalfOfName} (Anısına)` : p.displayName}
                                            </span>
                                            {p.lotCount !== null && (
                                                <span className="opacity-75 text-[10px]">({p.lotCount})</span>
                                            )}
                                        </span>
                                    );
                                })}
                                {card.participantPreviews.length > 6 && (
                                    <span className="text-[11px] text-gray-500 font-medium px-1.5 py-0.5">
                                        +{card.participantPreviews.length - 6} kişi daha
                                    </span>
                                )}
                            </div>
                        ) : (
                            <p className="text-[11px] text-gray-400 italic">Henüz katılımcı veya davet bulunmuyor.</p>
                        )
                    ) : (
                        <p className="text-[11px] text-gray-500">
                            Katılımcı detayları ve ev belgeleri yalnızca bu fona dahil olan bursverenlere açıktır.
                        </p>
                    )}
                </div>

                {/* Evin İçinde: Bu Evden Burs Alan Öğrenci Sayısı (Kapı/Alt Şerit) */}
                <div className="flex items-center justify-between bg-indigo-50/80 border border-indigo-200/80 rounded-xl px-3 py-2">
                    <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0">
                            <GraduationCap className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="text-[11px] text-indigo-700 font-medium leading-tight">
                                Bu Evden Burs Alan Öğrenci
                            </div>
                            <div className="text-sm font-bold text-indigo-950 leading-tight">
                                {card.totalFundedStudentsCount} Bursiyer
                                {card.fundedPeriodsLabel && (
                                    <span className="text-[11px] font-normal text-indigo-700 ml-1">
                                        ({card.fundedPeriodsLabel})
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* Alt Aksiyon Butonu */}
                <div className="mt-auto pt-1 flex items-center gap-2">
                    <Link
                        href={`/dashboard/property-funds/${card.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#1E3A5F] hover:bg-[#162d4a] text-white transition-colors shadow-xs"
                    >
                        {card.isCurrentUserParticipant || isAdmin
                            ? "Detayları İncele"
                            : card.isOpenForParticipation
                            ? "İncele ve Katıl"
                            : "Özeti Görüntüle"}
                        <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    {!card.isOpenForParticipation && !card.isCurrentUserParticipant && !isAdmin && onRequestWaitlist && (
                        <button
                            type="button"
                            disabled={card.isCurrentUserOnWaitlist || waitlistLoading}
                            onClick={() => onRequestWaitlist(card.id)}
                            className={`inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                                card.isCurrentUserOnWaitlist
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default"
                                    : "bg-white hover:bg-amber-50 text-amber-800 border-amber-300"
                            }`}
                            title="Bir sonraki açılacak Ev Fonuna katılmak istediğinizi vakıf yönetimine bildirin"
                        >
                            {card.isCurrentUserOnWaitlist ? (
                                <>
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Talep Alındı
                                </>
                            ) : (
                                <>
                                    <BellPlus className="w-3.5 h-3.5" />
                                    Sonrakine Katıl
                                </>
                            )}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}


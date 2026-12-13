import React from "react";
import { render, screen } from "@testing-library/react";

// --- Mocks ---
const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();
const mockInsertValues = jest.fn();
const mockInsertReturning = jest.fn();
const mockUpdateSet = jest.fn();
const mockUpdateWhere = jest.fn();
const mockDeleteWhere = jest.fn();

jest.mock("@/lib/db", () => ({
    db: {
        query: {
            systemParameters: { findFirst: (...a: any[]) => mockFindFirst("systemParameters", ...a) },
            contracts: { findMany: (...a: any[]) => mockFindMany("contracts", ...a), findFirst: (...a: any[]) => mockFindFirst("contracts", ...a) },
            userContracts: { findMany: (...a: any[]) => mockFindMany("userContracts", ...a) },
            propertyFunds: { findFirst: (...a: any[]) => mockFindFirst("propertyFunds", ...a) },
            propertyFundInvitations: { findFirst: (...a: any[]) => mockFindFirst("propertyFundInvitations", ...a) },
            propertyFundParticipations: { findFirst: (...a: any[]) => mockFindFirst("propertyFundParticipations", ...a) },
            propertyFundWaitlist: { findFirst: (...a: any[]) => mockFindFirst("propertyFundWaitlist", ...a) },
            users: { findFirst: (...a: any[]) => mockFindFirst("users", ...a) },
        },
        insert: () => ({
            values: (...a: any[]) => {
                mockInsertValues(...a);
                return { returning: (...r: any[]) => mockInsertReturning(...r) };
            },
        }),
        update: () => ({
            set: (...a: any[]) => {
                mockUpdateSet(...a);
                return { where: (...w: any[]) => mockUpdateWhere(...w) };
            },
        }),
        delete: () => ({
            where: (...w: any[]) => mockDeleteWhere(...w),
        }),
    },
}));

const mockGetCurrentTenant = jest.fn();
jest.mock("@/lib/data/tenant", () => ({
    getCurrentTenant: () => mockGetCurrentTenant(),
}));

const mockSendEmail = jest.fn();
jest.mock("@/lib/email", () => ({
    sendEmail: (...a: any[]) => mockSendEmail(...a),
    EMAIL_CODES: { SIFRE_GONDERIMI: "sifre_gonderimi", DAVET: "uye_davet", BILDIRIM: "bildirim" },
}));

jest.mock("next/cache", () => ({
    revalidatePath: jest.fn(),
}));

import { isPropertyFundsEnabled } from "@/lib/data/property-fund-feature";
import {
    getMissingContracts,
    getActivePropertyFundContract,
    createContractVersion,
} from "@/lib/actions/agreements";
import {
    createPropertyFund,
    joinPropertyFund,
    inviteToPropertyFund,
    sendPropertyFundInvitationEmail,
    submitPropertyFundWaitlist,
    type PropertyFundSummaryCard,
} from "@/lib/actions/property-funds";
import { HouseCard } from "@/components/property-funds/house-card";
import { HOUSE_STATUS_META, PARTICIPANT_COLOR_META } from "@/components/property-funds/status-meta";

describe("Faz A — Sürdürülebilir Ev Fonları Unit Testleri", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockInsertReturning.mockResolvedValue([{ id: "new-id-1" }]);
        mockUpdateWhere.mockResolvedValue(undefined);
        mockDeleteWhere.mockResolvedValue(undefined);
        mockSendEmail.mockResolvedValue({ success: true });
    });

    // 1. Multi-Tenant Feature Flag
    describe("isPropertyFundsEnabled (Multi-Tenant Modül Anahtarı)", () => {
        it("tenantId boşsa false döner", async () => {
            expect(await isPropertyFundsEnabled(null)).toBe(false);
            expect(await isPropertyFundsEnabled("")).toBe(false);
        });

        it("parametre true ise true, false veya yoksa false döner", async () => {
            mockFindFirst.mockResolvedValueOnce({ value: "true" });
            expect(await isPropertyFundsEnabled("tenant-1")).toBe(true);

            mockFindFirst.mockResolvedValueOnce({ value: "false" });
            expect(await isPropertyFundsEnabled("tenant-1")).toBe(false);

            mockFindFirst.mockResolvedValueOnce(null);
            expect(await isPropertyFundsEnabled("tenant-1")).toBe(false);
        });
    });

    // 2. Contract Enforcer Exemption & Multi-Tenant Contract Resolution
    describe("Sözleşmeler — Multi-Tenant Öncelik, Genel Şablon Yedeği ve İlk Login Muafiyeti", () => {
        it("PROPERTY_FUND_AGREEMENT ilk portal girişinde asla gelmez; tenant'a özel KVKK genel şablonu ezer", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "tenant-fbiad",
                userId: "user-1",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindMany.mockImplementation((table: string) => {
                if (table === "contracts") {
                    return Promise.resolve([
                        { id: "c-kvkk-global", tenantId: null, type: "KVKK", isActive: true },
                        { id: "c-kvkk-fbiad", tenantId: "tenant-fbiad", type: "KVKK", isActive: true },
                        { id: "c-user-global", tenantId: null, type: "USER_AGREEMENT", isActive: true },
                        { id: "c-prop-fbiad", tenantId: "tenant-fbiad", type: "PROPERTY_FUND_AGREEMENT", isActive: true },
                        { id: "c-prop-global", tenantId: null, type: "PROPERTY_FUND_AGREEMENT", isActive: true },
                        { id: "c-web", tenantId: "tenant-fbiad", type: "WEB_KVKK", isActive: true },
                    ]);
                }
                if (table === "userContracts") {
                    return Promise.resolve([]);
                }
                return Promise.resolve([]);
            });

            const missing = await getMissingContracts("user-1");
            // FBİAD KVKK genel KVKK'yı ezer; USER_AGREEMENT için tenant kaydı olmadığından genel şablon gelir;
            // PROPERTY_FUND_AGREEMENT ve WEB_KVKK ilk girişte KESİNLİKLE gelmez!
            expect(missing.map((c: any) => c.id)).toEqual(["c-kvkk-fbiad", "c-user-global"]);
        });

        it("getActivePropertyFundContract önce tenant'a özel v2.0 sözleşmeyi, yoksa tenantId=null genel v1.0 şablonu döner", async () => {
            mockFindMany.mockResolvedValueOnce([
                { id: "ctr-global-v1", tenantId: null, type: "PROPERTY_FUND_AGREEMENT", version: "1.0", isActive: true },
                { id: "ctr-fbiad-v2", tenantId: "tenant-fbiad", type: "PROPERTY_FUND_AGREEMENT", version: "2.0", isActive: true },
            ]);
            const fbiadContract = await getActivePropertyFundContract("tenant-fbiad");
            expect(fbiadContract?.id).toBe("ctr-fbiad-v2");

            mockFindMany.mockResolvedValueOnce([
                { id: "ctr-global-v1", tenantId: null, type: "PROPERTY_FUND_AGREEMENT", version: "1.0", isActive: true },
            ]);
            const otherTenantContract = await getActivePropertyFundContract("tenant-other");
            expect(otherTenantContract?.id).toBe("ctr-global-v1");
        });

        it("createContractVersion yeni sözleşmeyi yalnızca aktif tenantId ile kaydeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "tenant-fbiad",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });

            await createContractVersion({
                type: "PROPERTY_FUND_AGREEMENT",
                title: "FBİAD Ev Fonu Sözleşmesi",
                version: "2.1",
                content: "Güncel metin",
            });

            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    tenantId: "tenant-fbiad",
                    type: "PROPERTY_FUND_AGREEMENT",
                    version: "2.1",
                    isActive: true,
                })
            );
        });
    });

    // 3. createPropertyFund
    describe("createPropertyFund", () => {
        it("admin olmayan kullanıcı Ev Fonu oluşturamaz", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-sponsor",
                userRole: "sponsor",
                isSuperAdmin: false,
            });

            const res = await createPropertyFund({
                code: "EV-001",
                title: "FBİAD 1. Ev",
                status: "planning",
                isOpenForParticipation: true,
                lotAmount: 250000,
                targetLotCount: 20,
                allocationRules: [],
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/yönetici yetkisi/i);
        });

        it("admin + modül aktif iken hedef tutarı (lot x adet) hesaplar ve satır satır kesinti kurallarını kaydeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockResolvedValueOnce({ value: "true" }); // ENABLE_PROPERTY_FUNDS

            const res = await createPropertyFund({
                code: "ev-001",
                title: "FBİAD 1. Kalıcı Burs Evi",
                status: "planning",
                isOpenForParticipation: true,
                lotAmount: 250000,
                targetLotCount: 20,
                bankAccountId: "bank-1",
                allocationRules: [
                    { label: "Vakıf Giderleri", percentage: "5" },
                    { label: "Ev Amortisman", percentage: "10" },
                ],
            });

            expect(res.success).toBe(true);
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({
                    code: "EV-001",
                    targetAmount: 5000000,
                    bankAccountId: "bank-1",
                })
            );
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                2,
                expect.arrayContaining([
                    expect.objectContaining({ label: "Vakıf Giderleri", percentage: "5", displayOrder: 0 }),
                    expect.objectContaining({ label: "Ev Amortisman", percentage: "10", displayOrder: 1 }),
                ])
            );
        });
    });

    // 4. joinPropertyFund
    describe("joinPropertyFund (Lot Alımı, İthaf, Sözleşme & Gizlilik Logu)", () => {
        const sponsorTenant = {
            tenantId: "t-1",
            userId: "u-1",
            userRole: "sponsor",
            userEmail: "sponsor@test.com",
            isSuperAdmin: false,
        };

        it("sözleşme onaylanmazsa katılımı reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue(sponsorTenant);
            mockFindFirst.mockResolvedValueOnce({ value: "true" });

            const res = await joinPropertyFund({
                propertyFundId: "pf-1",
                lotCount: 1,
                onBehalfOf: false,
                nameVisibility: "full",
                amountVisibility: "visible",
                acceptedContract: false,
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/sözleşmesini onaylamanız/i);
        });

        it("başkasının adına seçiliyken ad-soyad boşsa reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue(sponsorTenant);
            mockFindFirst.mockResolvedValueOnce({ value: "true" });

            const res = await joinPropertyFund({
                propertyFundId: "pf-1",
                lotCount: 2,
                onBehalfOf: true,
                onBehalfOfName: "   ",
                nameVisibility: "full",
                amountVisibility: "visible",
                acceptedContract: true,
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/Ad Soyad/i);
        });

        it("kapalı fona katılımı engeller", async () => {
            mockGetCurrentTenant.mockResolvedValue(sponsorTenant);
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", isOpenForParticipation: false, lotAmount: 250000 });
                return Promise.resolve(null);
            });

            const res = await joinPropertyFund({
                propertyFundId: "pf-1",
                lotCount: 1,
                onBehalfOf: false,
                nameVisibility: "full",
                amountVisibility: "visible",
                acceptedContract: true,
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/kapalı/i);
        });

        it("geçerli çoklu lot + anısına ithaf + sözleşme onayı ile katılımı ve gizlilik logunu kaydeder", async () => {
            mockGetCurrentTenant.mockResolvedValue(sponsorTenant);
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", isOpenForParticipation: true, lotAmount: 250000 });
                return Promise.resolve(null);
            });
            mockFindMany.mockImplementation((table: string) => {
                if (table === "contracts") {
                    return Promise.resolve([
                        { id: "ctr-1", tenantId: "t-1", type: "PROPERTY_FUND_AGREEMENT", version: "2.0", title: "FBİAD Vakfı Ev Fonu Katılım Sözleşmesi", isActive: true },
                    ]);
                }
                return Promise.resolve([]);
            });

            const res = await joinPropertyFund({
                propertyFundId: "pf-1",
                lotCount: 2,
                onBehalfOf: true,
                onBehalfOfName: "Merhum Ahmet Bey",
                onBehalfOfNote: "Babam Anısına",
                nameVisibility: "initials",
                amountVisibility: "hidden",
                acceptedContract: true,
            });

            expect(res.success).toBe(true);
            // 1. insert: property_fund_participations
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({
                    lotCount: 2,
                    committedAmount: 500000,
                    onBehalfOfName: "Merhum Ahmet Bey",
                    nameVisibility: "initials",
                    amountVisibility: "hidden",
                    contractId: "ctr-1",
                    status: "committed",
                })
            );
            // 2. insert: property_fund_privacy_logs
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({
                    nameVisibility: "initials",
                    amountVisibility: "hidden",
                })
            );
        });
    });

    // 5. inviteToPropertyFund & submitPropertyFundWaitlist
    describe("inviteToPropertyFund & Waitlist", () => {
        it("davet e-postasında 'Bugünkü Bağışınız ile Hayat Boyu Yardım' ibaresi yer alır", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") {
                    return Promise.resolve({
                        id: "pf-1",
                        code: "EV-001",
                        title: "FBİAD 1. Burs Evi",
                        lotAmount: 250000,
                        targetLotCount: 20,
                        targetAmount: 5000000,
                        targetCollectionDate: null,
                        estimatedPurchaseDate: null,
                    });
                }
                if (table === "users") return Promise.resolve({ id: "u-invited" });
                return Promise.resolve(null);
            });

            const res = await inviteToPropertyFund({
                propertyFundId: "pf-1",
                inviteeName: "Kemal Şenel",
                inviteeEmail: "kemal@test.com",
            });

            expect(res.success).toBe(true);
            expect(mockSendEmail).toHaveBeenCalledWith(
                expect.objectContaining({
                    sentTo: "kemal@test.com",
                    body: expect.stringContaining("Bugünkü Bağışınız ile Hayat Boyu Yardım"),
                })
            );
        });

        it("iki aşamalı akışta sendEmailNow=false ile önce kaydeder, ardından sendPropertyFundInvitationEmail ile gönderir", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") {
                    return Promise.resolve({
                        id: "pf-1",
                        code: "EV-001",
                        title: "FBİAD 1. Burs Evi",
                        lotAmount: 200000,
                        targetLotCount: 25,
                        targetAmount: 5000000,
                        targetCollectionDate: null,
                        estimatedPurchaseDate: null,
                    });
                }
                if (table === "propertyFundInvitations") {
                    return Promise.resolve({
                        id: "inv-saved-1",
                        propertyFundId: "pf-1",
                        inviteeName: "Test Ev 1",
                        inviteeEmail: "testev1@fbiad.com",
                        customMessage: "Bekleriz",
                        propertyFund: {
                            id: "pf-1",
                            code: "EV-001",
                            title: "FBİAD 1. Burs Evi",
                            lotAmount: 200000,
                            targetLotCount: 25,
                            targetAmount: 5000000,
                            targetCollectionDate: null,
                            estimatedPurchaseDate: null,
                        },
                    });
                }
                return Promise.resolve(null);
            });
            mockInsertReturning.mockResolvedValueOnce([{ id: "inv-saved-1" }]);

            const saveRes = await inviteToPropertyFund({
                propertyFundId: "pf-1",
                inviteeName: "Test Ev 1",
                inviteeEmail: "testev1@fbiad.com",
                inviteePhone: "05700000000",
                customMessage: "Bekleriz",
                sendEmailNow: false,
            });
            expect(saveRes.success).toBe(true);
            expect(saveRes.invitationId).toBe("inv-saved-1");
            expect(mockSendEmail).not.toHaveBeenCalled();

            const emailRes = await sendPropertyFundInvitationEmail("inv-saved-1");
            expect(emailRes.success).toBe(true);
            expect(mockSendEmail).toHaveBeenCalledTimes(1);
            expect(mockSendEmail.mock.calls[0][0].sentTo).toBe("testev1@fbiad.com");
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ sentAt: expect.any(Date) }));
        });

        it("kapalı fon için waitlist talebi mükerrer kaydı önler", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-2",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundWaitlist") return Promise.resolve({ id: "w-1" });
                return Promise.resolve(null);
            });

            const res = await submitPropertyFundWaitlist("pf-closed");
            expect(res.success).toBe(true);
            expect(res.alreadyExists).toBe(true);
            expect(mockInsertValues).not.toHaveBeenCalled();
        });
    });

    // 6. HouseCard UI Component
    describe("HouseCard UI Bileşeni (Ev Silueti, Renk Skalası & Hover Tooltip)", () => {
        const baseCard: PropertyFundSummaryCard = {
            id: "pf-1",
            code: "EV-001",
            title: "FBİAD 1. Kalıcı Burs Evi",
            description: "Açıklama",
            status: "active",
            occupancyStatus: "vacant",
            isOpenForParticipation: false,
            lotAmount: 250000,
            targetLotCount: 20,
            targetAmount: 5000000,
            targetCollectionDate: null,
            estimatedPurchaseDate: null,
            bankAccount: null,
            ibanNote: null,
            allocationRules: [],
            totalCommittedLots: 20,
            totalCommittedAmount: 5000000,
            totalApprovedCollected: 5000000,
            uniqueParticipantCount: 15,
            participantColorCounts: { whiteInvited: 1, yellowCommitted: 2, greenPaid: 12 },
            participantPreviews: [
                { id: "p-1", displayName: "Ahmet Yılmaz", onBehalfOfName: null, colorStatus: "green", lotCount: 2 },
            ],
            totalFundedStudentsCount: 8,
            fundedPeriodsLabel: "2026-2027",
            isCurrentUserParticipant: false,
            hasCurrentUserPendingInvite: false,
            isCurrentUserOnWaitlist: false,
            waitlistCount: 3,
            pendingReceiptCount: 0,
        };

        it("katılımcı olmayan kullanıcıya özet bilgi, Kiracı Aranıyor rozeti, Sonrakine Katıl butonu ve tüm renk balonlarında hover tooltip gösterir", () => {
            render(<HouseCard card={baseCard} isAdmin={false} onRequestWaitlist={jest.fn()} />);

            expect(screen.getByText("FBİAD 1. Kalıcı Burs Evi")).toBeInTheDocument();
            expect(screen.getByText("Kiracı Aranıyor")).toBeInTheDocument();
            expect(screen.getByText(/8 Bursiyer/i)).toBeInTheDocument();
            expect(screen.getByText("Sonrakine Katıl")).toBeInTheDocument();

            // Katılımcı ismi katılmamış kullanıcıya gizli olmalı
            expect(screen.queryByText("Ahmet Yılmaz")).not.toBeInTheDocument();

            // Renk balonlarında tooltip (title) kontrolü
            expect(screen.getByTitle(HOUSE_STATUS_META.active.tooltip)).toBeInTheDocument();
            expect(screen.getByTitle(PARTICIPANT_COLOR_META.green.tooltip)).toBeInTheDocument();
            expect(screen.getByTitle(PARTICIPANT_COLOR_META.yellow.tooltip)).toBeInTheDocument();
            expect(screen.getByTitle(PARTICIPANT_COLOR_META.white.tooltip)).toBeInTheDocument();
        });

        it("katılımcı veya admin için evin içinde katılımcı önizlemesini gösterir", () => {
            render(<HouseCard card={{ ...baseCard, isCurrentUserParticipant: true }} isAdmin={false} />);
            expect(screen.getByText("Ahmet Yılmaz")).toBeInTheDocument();
            expect(screen.getByText("Detayları İncele")).toBeInTheDocument();
        });
    });
});


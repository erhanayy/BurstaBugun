// --- Mocks ---
const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();
const mockInsertValues = jest.fn();
const mockInsertReturning = jest.fn();
const mockUpdateSet = jest.fn();
const mockUpdateWhere = jest.fn();
const mockDeleteWhere = jest.fn();
const mockTxInsertValues = jest.fn();

jest.mock("@/lib/db", () => ({
    db: {
        query: {
            systemParameters: { findFirst: (...a: any[]) => mockFindFirst("systemParameters", ...a) },
            propertyFunds: {
                findFirst: (...a: any[]) => mockFindFirst("propertyFunds", ...a),
                findMany: (...a: any[]) => mockFindMany("propertyFunds", ...a),
            },
            propertyAssets: { findFirst: (...a: any[]) => mockFindFirst("propertyAssets", ...a) },
            propertyFundLedger: { findFirst: (...a: any[]) => mockFindFirst("propertyFundLedger", ...a) },
            contracts: {
                findFirst: (...a: any[]) => mockFindFirst("contracts", ...a),
                findMany: (...a: any[]) => mockFindMany("contracts", ...a),
            },
            fundSelections: { findMany: (...a: any[]) => mockFindMany("fundSelections", ...a) },
            tenantBankAccounts: { findMany: (...a: any[]) => mockFindMany("tenantBankAccounts", ...a) },
            tenantUsers: { findMany: (...a: any[]) => mockFindMany("tenantUsers", ...a) },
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
        transaction: async (cb: (tx: any) => Promise<any>) => {
            const tx = {
                insert: () => ({
                    values: (...a: any[]) => {
                        mockTxInsertValues(...a);
                        return Promise.resolve();
                    },
                }),
            };
            return cb(tx);
        },
    },
}));

const mockGetCurrentTenant = jest.fn();
jest.mock("@/lib/data/tenant", () => ({
    getCurrentTenant: () => mockGetCurrentTenant(),
}));

jest.mock("@/lib/email", () => ({
    sendEmail: jest.fn().mockResolvedValue({ success: true }),
    EMAIL_CODES: { SIFRE_GONDERIMI: "sifre_gonderimi", DAVET: "uye_davet", BILDIRIM: "bildirim" },
}));

jest.mock("next/cache", () => ({
    revalidatePath: jest.fn(),
}));

import {
    sanitizeLeaseForViewer,
    computeLedgerSummary,
} from "@/components/property-funds/status-meta";
import {
    getPropertyFundDetailData,
    upsertPropertyAsset,
    updatePropertyOccupancyStatus,
    upsertPropertyLease,
    addPropertyFundLedgerEntry,
    transferBetweenPropertyFunds,
} from "@/lib/actions/property-funds";

describe("Faz C — Ev Kaydı, Alım Bilançosu, KVKK Kira ve Gelir-Gider Defteri Unit Testleri", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockInsertReturning.mockResolvedValue([{ id: "created-id-1" }]);
        mockUpdateWhere.mockResolvedValue(undefined);
        mockDeleteWhere.mockResolvedValue(undefined);
    });

    // 1. KVKK Sanitization (Unit & Detail Payload)
    describe("KVKK Kiracı Verisi İzolasyonu", () => {
        const rawLease = {
            id: "lease-1",
            tenantFullName: "Gizli Kiracı Mehmet",
            tenantTc: "12345678901",
            tenantPhone: "0532 999 88 77",
            tenantEmail: "kiraci@example.com",
            monthlyRent: 35000,
            depositAmount: 70000,
            startDate: new Date("2026-09-01"),
            endDate: new Date("2027-09-01"),
            contractFileUrl: "https://storage.googleapis.com/fbiad-burs-documents/kontrat.pdf",
            isCurrent: true,
            notes: "Her ayın 5'inde EFT",
        };

        it("katılımcı (non-admin) için tüm kiracı kişisel verilerini ve kontrat PDF'ini null yapar", () => {
            const sanitized = sanitizeLeaseForViewer(rawLease, false);
            expect(sanitized.monthlyRent).toBe(35000);
            expect(sanitized.isCurrent).toBe(true);
            expect(sanitized.tenantFullName).toBeNull();
            expect(sanitized.tenantTc).toBeNull();
            expect(sanitized.tenantPhone).toBeNull();
            expect(sanitized.tenantEmail).toBeNull();
            expect(sanitized.contractFileUrl).toBeNull();
            expect(sanitized.notes).toBeNull();
        });

        it("admin için tüm kiracı bilgilerini ve kontrat PDF linkini döndürür", () => {
            const full = sanitizeLeaseForViewer(rawLease, true);
            expect(full.tenantFullName).toBe("Gizli Kiracı Mehmet");
            expect(full.tenantTc).toBe("12345678901");
            expect(full.contractFileUrl).toContain("kontrat.pdf");
        });

        it("getPropertyFundDetailData içinde katılımcıya kiracı PII sızmaz", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-participant",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "contracts") return Promise.resolve(null);
                if (table === "propertyFunds") {
                    return Promise.resolve({
                        id: "pf-1",
                        code: "EV-001",
                        title: "1. Kalıcı Burs Evi",
                        description: null,
                        status: "active",
                        isOpenForParticipation: false,
                        lotAmount: 500000,
                        targetLotCount: 10,
                        targetAmount: 5000000,
                        targetCollectionDate: null,
                        estimatedPurchaseDate: null,
                        bankAccountId: null,
                        bankAccount: null,
                        ibanNote: null,
                        allocationRules: [],
                        invitations: [],
                        waitlistEntries: [],
                        periodAllocations: [],
                        participations: [
                            {
                                id: "part-1",
                                userId: "u-participant",
                                lotCount: 1,
                                unitLotAmount: 500000,
                                committedAmount: 500000,
                                onBehalfOfName: null,
                                onBehalfOfNote: null,
                                nameVisibility: "full",
                                amountVisibility: "visible",
                                contractVersion: "1.0",
                                contractAcceptedAt: new Date(),
                                status: "paid",
                                createdAt: new Date(),
                                user: { id: "u-participant", fullName: "Katılımcı Ali", email: "a@a.com", phoneNumber: "0555" },
                                payments: [{ id: "p-1", amount: 500000, paymentDate: new Date(), receiptUrl: null, notes: null, status: "approved", rejectionReason: null, createdAt: new Date() }],
                                privacyLogs: [],
                            },
                        ],
                        asset: {
                            id: "asset-1",
                            city: "İstanbul",
                            district: "Kadıköy",
                            neighborhood: "Kozyatağı",
                            fullAddress: "Örnek Cad. No:1",
                            areaSqm: 95,
                            roomCount: "2+1",
                            floorInfo: "3. Kat",
                            buildingAge: "5",
                            purchaseDate: new Date("2026-08-01"),
                            purchasePrice: 4500000,
                            occupancyStatus: "rented",
                            photosJson: [{ url: "https://gcs/ev1.jpg", name: "Salon" }],
                            documentsJson: [{ url: "https://gcs/tapu.pdf", name: "Tapu" }],
                            notes: null,
                            leases: [rawLease],
                        },
                        ledgerEntries: [],
                    });
                }
                return Promise.resolve(null);
            });
            mockFindMany.mockResolvedValue([]);

            const detail = await getPropertyFundDetailData("pf-1");
            expect(detail).not.toBeNull();
            expect(detail!.asset?.city).toBe("İstanbul");
            expect(detail!.asset?.documents).toHaveLength(1);
            expect(detail!.leases).toHaveLength(1);
            expect(detail!.leases[0].monthlyRent).toBe(35000);
            expect(detail!.leases[0].tenantFullName).toBeNull();
            expect(detail!.leases[0].tenantTc).toBeNull();
            expect(detail!.leases[0].contractFileUrl).toBeNull();
        });
    });

    // 2. Ledger & Acquisition Balance Calculations
    describe("computeLedgerSummary (Alım Bilançosu & Yıllık Kasa Hesabı)", () => {
        it("alım giderleri, kira geliri, işletme gideri, burs ve transferleri doğru hesaplar", () => {
            const summary = computeLedgerSummary(
                [
                    { direction: "expense", category: "purchase_price", amount: 4500000 },
                    { direction: "expense", category: "title_deed_fee", amount: 180000 },
                    { direction: "expense", category: "broker_fee", amount: 90000 },
                    { direction: "income", category: "rent_income", amount: 35000 },
                    { direction: "income", category: "rent_income", amount: 35000 },
                    { direction: "expense", category: "property_tax", amount: 8000 },
                    { direction: "expense", category: "scholarship_payout", amount: 25000 },
                    { direction: "expense", category: "fund_transfer_out", amount: 100000 },
                ],
                5000000 // onaylı bağış toplamı
            );

            expect(summary.acquisitionExpenses).toBe(4770000);
            expect(summary.acquisitionRemainingCash).toBe(230000); // 5.000.000 - 4.770.000
            expect(summary.rentIncome).toBe(70000);
            expect(summary.operatingExpenses).toBe(8000);
            expect(summary.scholarshipPayouts).toBe(25000);
            expect(summary.transferOut).toBe(100000);
            expect(summary.totalIncome).toBe(70000);
            expect(summary.totalExpense).toBe(4903000);
            expect(summary.overallCashBalance).toBe(167000); // 5.000.000 + 70.000 - 4.903.000
        });
    });

    // 3. upsertPropertyAsset & updatePropertyOccupancyStatus
    describe("upsertPropertyAsset ve updatePropertyOccupancyStatus", () => {
        it("admin olmayan kullanıcı ev kaydı oluşturamaz", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-sponsor",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            const res = await upsertPropertyAsset({ propertyFundId: "pf-1", city: "İstanbul" });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/yönetici yetkisi/i);
        });

        it("ev kaydı oluşturur ve markAsPurchased=true ise fonu Yeşil (purchased) yapar", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") {
                    return Promise.resolve({ id: "pf-1", status: "searching", asset: null });
                }
                return Promise.resolve(null);
            });

            const res = await upsertPropertyAsset({
                propertyFundId: "pf-1",
                city: "İstanbul",
                district: "Kadıköy",
                purchasePrice: 4500000,
                photos: [{ url: "https://gcs/ev.jpg", name: "Salon" }],
                documents: [{ url: "https://gcs/tapu.pdf", name: "Tapu" }],
                markAsPurchased: true,
            });

            expect(res.success).toBe(true);
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    propertyFundId: "pf-1",
                    city: "İstanbul",
                    purchasePrice: 4500000,
                })
            );
            expect(mockUpdateSet).toHaveBeenCalledWith(
                expect.objectContaining({ status: "purchased" })
            );
        });

        it("kiracı ayrıldığında evi vacant yapar ve aktif kontratı pasifler, fonun Mavi statüsünü bozmaz", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyAssets") {
                    return Promise.resolve({ id: "asset-1", propertyFundId: "pf-1" });
                }
                return Promise.resolve(null);
            });

            const res = await updatePropertyOccupancyStatus("pf-1", "vacant");
            expect(res.success).toBe(true);
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ occupancyStatus: "vacant" }));
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ isCurrent: false }));
            // propertyFunds.status asla değiştirilmemeli
            expect(mockUpdateSet).not.toHaveBeenCalledWith(expect.objectContaining({ status: "purchased" }));
            expect(mockUpdateSet).not.toHaveBeenCalledWith(expect.objectContaining({ status: "planning" }));
        });
    });

    // 4. upsertPropertyLease
    describe("upsertPropertyLease (Kira Kontratı)", () => {
        it("ev kaydı yoksa uyarı ile reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", status: "purchased", asset: null });
                return Promise.resolve(null);
            });

            const res = await upsertPropertyLease({
                propertyFundId: "pf-1",
                tenantFullName: "Ahmet Kiracı",
                monthlyRent: 35000,
                startDate: "2026-10-01",
            });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/Ev Bilgilerini/i);
        });

        it("yeni kontratta evi rented, fonu da Mavi (active) yapar", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") {
                    return Promise.resolve({
                        id: "pf-1",
                        status: "purchased",
                        asset: { id: "asset-1" },
                    });
                }
                return Promise.resolve(null);
            });

            const res = await upsertPropertyLease({
                propertyFundId: "pf-1",
                tenantFullName: "Ahmet Kiracı",
                monthlyRent: 35000,
                startDate: "2026-10-01",
                activateFundStatus: true,
            });

            expect(res.success).toBe(true);
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    propertyAssetId: "asset-1",
                    tenantFullName: "Ahmet Kiracı",
                    monthlyRent: 35000,
                    isCurrent: true,
                })
            );
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ occupancyStatus: "rented" }));
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ status: "active" }));
        });
    });

    // 5. addPropertyFundLedgerEntry
    describe("addPropertyFundLedgerEntry", () => {
        it("tarihten fiscalYear türeterek gelir/gider satırı kaydeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", bankAccountId: "bank-1" });
                return Promise.resolve(null);
            });

            const res = await addPropertyFundLedgerEntry({
                propertyFundId: "pf-1",
                direction: "expense",
                category: "property_tax",
                title: "2027 Emlak Vergisi 1. Taksit",
                amount: 6500,
                transactionDate: "2027-05-15",
            });

            expect(res.success).toBe(true);
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    propertyFundId: "pf-1",
                    direction: "expense",
                    category: "property_tax",
                    amount: 6500,
                    fiscalYear: 2027,
                })
            );
        });
    });

    // 6. transferBetweenPropertyFunds (Atomic Double-Entry)
    describe("transferBetweenPropertyFunds (Atomik Fonlar Arası Nakit Transferi)", () => {
        it("aynı fona kendi kendine transferi engeller", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockResolvedValueOnce({ value: "true" });

            const res = await transferBetweenPropertyFunds({
                sourcePropertyFundId: "pf-1",
                targetPropertyFundId: "pf-1",
                amount: 100000,
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/aynı olamaz/i);
            expect(mockTxInsertValues).not.toHaveBeenCalled();
        });

        it("tek transaction içinde karşılıklı fund_transfer_out ve fund_transfer_in satırlarını oluşturur", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            let pfCalls = 0;
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") {
                    pfCalls++;
                    if (pfCalls === 1) {
                        return Promise.resolve({ id: "pf-1", code: "EV-001", title: "1. Ev", bankAccountId: "b-1" });
                    }
                    return Promise.resolve({ id: "pf-2", code: "EV-002", title: "2. Ev", bankAccountId: "b-2" });
                }
                return Promise.resolve(null);
            });

            const res = await transferBetweenPropertyFunds({
                sourcePropertyFundId: "pf-1",
                targetPropertyFundId: "pf-2",
                amount: 250000,
                transactionDate: "2026-12-11",
                notes: "Fazla tutar aktarımı",
            });

            expect(res.success).toBe(true);
            expect(mockTxInsertValues).toHaveBeenCalledTimes(2);
            expect(mockTxInsertValues).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({
                    propertyFundId: "pf-1",
                    direction: "expense",
                    category: "fund_transfer_out",
                    amount: 250000,
                    relatedPropertyFundId: "pf-2",
                })
            );
            expect(mockTxInsertValues).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({
                    propertyFundId: "pf-2",
                    direction: "income",
                    category: "fund_transfer_in",
                    amount: 250000,
                    relatedPropertyFundId: "pf-1",
                })
            );
        });
    });
});


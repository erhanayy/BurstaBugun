// --- Mocks ---
const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();
const mockInsertValues = jest.fn();
const mockInsertReturning = jest.fn();
const mockUpdateSet = jest.fn();
const mockUpdateWhere = jest.fn();
const mockSelectResult = jest.fn();

jest.mock("@/lib/db", () => ({
    db: {
        query: {
            systemParameters: { findFirst: (...a: any[]) => mockFindFirst("systemParameters", ...a) },
            propertyFunds: {
                findFirst: (...a: any[]) => mockFindFirst("propertyFunds", ...a),
                findMany: (...a: any[]) => mockFindMany("propertyFunds", ...a),
            },
            parametersTenantSeasons: {
                findFirst: (...a: any[]) => mockFindFirst("parametersTenantSeasons", ...a),
                findMany: (...a: any[]) => mockFindMany("parametersTenantSeasons", ...a),
            },
            propertyFundPeriodAllocations: {
                findFirst: (...a: any[]) => mockFindFirst("propertyFundPeriodAllocations", ...a),
            },
            fundSelections: { findMany: (...a: any[]) => mockFindMany("fundSelections", ...a) },
            studentPaymentLogs: { findMany: (...a: any[]) => mockFindMany("studentPaymentLogs", ...a) },
            contracts: {
                findFirst: (...a: any[]) => mockFindFirst("contracts", ...a),
                findMany: (...a: any[]) => mockFindMany("contracts", ...a),
            },
            tenantBankAccounts: { findMany: (...a: any[]) => mockFindMany("tenantBankAccounts", ...a) },
            tenantUsers: { findMany: (...a: any[]) => mockFindMany("tenantUsers", ...a) },
            budgetOpeningBalances: { findMany: (...a: any[]) => mockFindMany("budgetOpeningBalances", ...a) },
            budgetTransactions: { findMany: (...a: any[]) => mockFindMany("budgetTransactions", ...a) },
        },
        select: () => ({
            from: () => ({
                innerJoin: () => ({
                    where: () => mockSelectResult(),
                }),
                leftJoin: () => ({
                    where: () => ({
                        groupBy: () => mockSelectResult(),
                    }),
                }),
            }),
        }),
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
    buildBridgedFundPayload,
    extractStudentAcademicInfo,
} from "@/components/property-funds/status-meta";
import {
    createPropertyFundPeriodAllocation,
    updatePropertyFundPeriodAllocation,
    getPropertyFundDetailData,
} from "@/lib/actions/property-funds";
import { getBudgetDashboardData } from "@/lib/actions/budget";

describe("Faz D — Çok Yıllı Bursiyer Entegrasyonu & Bütçe Ev Fonları Kasası Unit Testleri", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockInsertReturning.mockResolvedValue([{ id: "bridged-id-1" }]);
        mockUpdateWhere.mockResolvedValue(undefined);
        mockSelectResult.mockResolvedValue([]);
    });

    // 1. Non-Null Bridged Fund Payload Guard
    describe("buildBridgedFundPayload (Non-Null funds Köprü Güvenliği)", () => {
        it("diğer ekranların patlamaması için tüm standart funds kolonlarını non-null doldurur", () => {
            const payload = buildBridgedFundPayload({
                tenantId: "t-1",
                ownerId: "u-admin",
                propertyFundId: "pf-1",
                propertyFundCode: "EV-001",
                propertyFundTitle: "FBİAD 1. Kalıcı Burs Evi",
                periodId: "season-2026",
                periodName: "2026-2027",
                monthlyAmount: 5000,
                durationMonths: 10,
                targetStudentCount: 4,
            });

            expect(payload.tenantId).toBe("t-1");
            expect(payload.ownerId).toBe("u-admin");
            expect(payload.propertyFundId).toBe("pf-1");
            expect(payload.title).toBe("FBİAD 1. Kalıcı Burs Evi (2026-2027)");
            expect(payload.period).toBe("season-2026");
            expect(payload.monthlyLimit).toBe(5000);
            expect(payload.durationMonths).toBe(10);
            expect(payload.yearlyLimit).toBe(200000); // 5000 * 10 * 4
            expect(payload.targetStudentCount).toBe(4);
            expect(payload.startDate).toBeInstanceOf(Date);
            expect(payload.endDate).toBeInstanceOf(Date);
            expect(payload.paymentMethod).toBe("wire_transfer");
            expect(payload.collectedAmount).toBe(0);
            expect(payload.distributedAmount).toBe(0);
            expect(payload.isActive).toBe(true);
            expect(payload.publishOnWebsite).toBe(false);
            expect(payload.showOwnerName).toBe(false);
        });
    });

    // 2. Academic Info Extractor
    describe("extractStudentAcademicInfo", () => {
        it("başvuru JSON içinden üniversite ve bölüm bilgisini çıkarır, bozuk JSON'da patlamaz", () => {
            const ok = extractStudentAcademicInfo(
                JSON.stringify({ "Üniversite Adı": "İTÜ", "Bölümünüz": "Bilgisayar Mühendisliği" })
            );
            expect(ok).toEqual({ university: "İTÜ", department: "Bilgisayar Mühendisliği" });

            expect(extractStudentAcademicInfo("bozuk-json{")).toEqual({
                university: null,
                department: null,
            });
            expect(extractStudentAcademicInfo(null)).toEqual({
                university: null,
                department: null,
            });
        });
    });

    // 3. createPropertyFundPeriodAllocation
    describe("createPropertyFundPeriodAllocation", () => {
        it("aynı Ev Fonu + aynı dönem için mükerrer kota açılmasını reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", code: "EV-001", title: "1. Ev" });
                if (table === "parametersTenantSeasons") return Promise.resolve({ id: "s-1", period: "2026-2027" });
                if (table === "propertyFundPeriodAllocations") return Promise.resolve({ id: "existing-alloc" });
                return Promise.resolve(null);
            });

            const res = await createPropertyFundPeriodAllocation({
                propertyFundId: "pf-1",
                periodId: "s-1",
                monthlyAmount: 5000,
                durationMonths: 10,
                targetStudentCount: 3,
            });

            expect(res.success).toBe(false);
            expect(res.error).toMatch(/zaten bir burs kotası tanımlı/i);
            expect(mockInsertValues).not.toHaveBeenCalled();
        });

        it("hem non-null bridged funds satırını hem property_fund_period_allocations kaydını oluşturur", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFunds") return Promise.resolve({ id: "pf-1", code: "EV-001", title: "1. Ev" });
                if (table === "parametersTenantSeasons") {
                    return Promise.resolve({
                        id: "s-1",
                        period: "2026-2027",
                        seasonStartDate: new Date("2026-09-01"),
                        seasonEndDate: new Date("2027-06-30"),
                    });
                }
                if (table === "propertyFundPeriodAllocations") return Promise.resolve(null);
                return Promise.resolve(null);
            });

            mockInsertReturning
                .mockResolvedValueOnce([{ id: "bridged-fund-99" }])
                .mockResolvedValueOnce([{ id: "alloc-99" }]);

            const res = await createPropertyFundPeriodAllocation({
                propertyFundId: "pf-1",
                periodId: "s-1",
                monthlyAmount: 6000,
                durationMonths: 9,
                targetStudentCount: 5,
            });

            expect(res.success).toBe(true);
            expect(res.fundId).toBe("bridged-fund-99");
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                1,
                expect.objectContaining({
                    propertyFundId: "pf-1",
                    ownerId: "u-admin",
                    period: "s-1",
                    monthlyLimit: 6000,
                    durationMonths: 9,
                    targetStudentCount: 5,
                    yearlyLimit: 270000,
                    isActive: true,
                    publishOnWebsite: false,
                })
            );
            expect(mockInsertValues).toHaveBeenNthCalledWith(
                2,
                expect.objectContaining({
                    propertyFundId: "pf-1",
                    periodId: "s-1",
                    fundId: "bridged-fund-99",
                    monthlyAmount: 6000,
                    durationMonths: 9,
                    targetStudentCount: 5,
                })
            );
        });
    });

    // 4. updatePropertyFundPeriodAllocation
    describe("updatePropertyFundPeriodAllocation", () => {
        it("kota değişikliklerini bağlı funds satırına da senkron yansıtır", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundPeriodAllocations") {
                    return Promise.resolve({ id: "alloc-1", propertyFundId: "pf-1", fundId: "bridged-fund-1" });
                }
                return Promise.resolve(null);
            });

            const res = await updatePropertyFundPeriodAllocation("alloc-1", {
                monthlyAmount: 7000,
                durationMonths: 10,
                targetStudentCount: 4,
            });

            expect(res.success).toBe(true);
            expect(mockUpdateSet).toHaveBeenCalledWith(
                expect.objectContaining({
                    monthlyAmount: 7000,
                    durationMonths: 10,
                    targetStudentCount: 4,
                })
            );
            expect(mockUpdateSet).toHaveBeenCalledWith(
                expect.objectContaining({
                    monthlyLimit: 7000,
                    durationMonths: 10,
                    targetStudentCount: 4,
                    yearlyLimit: 280000,
                })
            );
        });
    });

    // 5. Student Name Masking (Participant vs Admin)
    describe("Fonlanan Öğrenciler İsim Maskeleme (KVKK)", () => {
        const setupFundWithStudent = () => {
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "contracts") return Promise.resolve(null);
                if (table === "propertyFunds") {
                    return Promise.resolve({
                        id: "pf-1",
                        code: "EV-001",
                        title: "1. Ev",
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
                        asset: null,
                        ledgerEntries: [],
                        periodAllocations: [
                            {
                                id: "pa-1",
                                periodId: "s-1",
                                fundId: "bridged-f-1",
                                monthlyAmount: 5000,
                                durationMonths: 10,
                                targetStudentCount: 2,
                                period: { id: "s-1", period: "2026-2027" },
                            },
                        ],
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
                                user: { id: "u-participant", fullName: "Katılımcı", email: "k@k.com", phoneNumber: "0555" },
                                payments: [],
                                privacyLogs: [],
                            },
                        ],
                    });
                }
                return Promise.resolve(null);
            });

            mockFindMany.mockImplementation((table: string) => {
                if (table === "fundSelections") {
                    return Promise.resolve([
                        {
                            id: "sel-1",
                            fundId: "bridged-f-1",
                            applicationId: "app-1",
                            amount: 5000,
                            createdAt: new Date("2026-10-01"),
                            application: {
                                answersJson: JSON.stringify({ Üniversite: "ODTÜ", Bölüm: "Elektrik-Elektronik" }),
                                user: { id: "stu-1", fullName: "Zeynep Kaya" },
                            },
                        },
                    ]);
                }
                if (table === "studentPaymentLogs") {
                    return Promise.resolve([
                        { fundId: "bridged-f-1", applicationId: "app-1", amount: 5000 },
                        { fundId: "bridged-f-1", applicationId: "app-1", amount: 5000 },
                    ]);
                }
                return Promise.resolve([]);
            });
        };

        it("katılımcı bursiyer adını maskeli görür, ödenen toplam doğru gelir", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-participant",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            setupFundWithStudent();

            const detail = await getPropertyFundDetailData("pf-1");
            const st = detail!.periodAllocations[0].students[0];
            expect(st.displayName).toBe("Z.K.");
            expect(st.totalPaid).toBe(10000);
            expect(st.university).toBe("ODTÜ");
        });

        it("admin bursiyer adını açık görür", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            setupFundWithStudent();

            const detail = await getPropertyFundDetailData("pf-1");
            const st = detail!.periodAllocations[0].students[0];
            expect(st.displayName).toBe("Zeynep Kaya");
        });
    });

    // 6. Budget Integration ("Ev Fonları Kasası")
    describe("getBudgetDashboardData (Ev Fonları Kasası & Multi-Tenant Kapısı)", () => {
        const setupBaseBudgetMocks = (propertyEnabled: boolean) => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") {
                    return Promise.resolve({ value: propertyEnabled ? "true" : "false" });
                }
                return Promise.resolve(null);
            });
            mockFindMany.mockImplementation((table: string) => {
                if (table === "parametersTenantSeasons") {
                    return Promise.resolve([
                        {
                            id: "s-1",
                            period: "2026-2027",
                            isDefault: true,
                            isActive: true,
                            defaultFundAmount: 5000,
                            defaultFundDuration: 10,
                            seasonStartDate: new Date("2026-09-01"),
                            seasonEndDate: new Date("2027-06-30"),
                        },
                    ]);
                }
                if (table === "propertyFunds") {
                    return Promise.resolve([
                        {
                            id: "pf-1",
                            code: "EV-001",
                            title: "1. Kalıcı Burs Evi",
                            status: "active",
                            bankAccount: { bankName: "VakıfBank", accountName: "Ev Hesabı", iban: "TR01" },
                            payments: [
                                { amount: 5000000, status: "approved" },
                                { amount: 500000, status: "pending_approval" }, // dahil edilmemeli
                            ],
                            ledgerEntries: [
                                { direction: "expense", category: "purchase_price", amount: 4600000 },
                                { direction: "income", category: "rent_income", amount: 120000 },
                                { direction: "expense", category: "property_tax", amount: 10000 },
                            ],
                            periodAllocations: [{ fundId: "bridged-f-1" }],
                        },
                    ]);
                }
                if (table === "studentPaymentLogs") {
                    return Promise.resolve([{ fundId: "bridged-f-1", amount: 50000 }]);
                }
                return Promise.resolve([]);
            });
        };

        it("ENABLE_PROPERTY_FUNDS kapalıysa bütçede Ev Fonları Kasası boş ve pasif döner", async () => {
            setupBaseBudgetMocks(false);
            const res: any = await getBudgetDashboardData("s-1");
            expect(res.success).toBe(true);
            expect(res.propertyFundsEnabled).toBe(false);
            expect(res.propertyFundsCashSummary).toEqual([]);
        });

        it("ENABLE_PROPERTY_FUNDS açıksa her Ev Fonunun net kasasını ayrı satırda doğru hesaplar", async () => {
            setupBaseBudgetMocks(true);
            const res: any = await getBudgetDashboardData("s-1");
            expect(res.success).toBe(true);
            expect(res.propertyFundsEnabled).toBe(true);
            expect(res.propertyFundsCashSummary).toHaveLength(1);

            const row = res.propertyFundsCashSummary[0];
            expect(row.code).toBe("EV-001");
            expect(row.approvedDonations).toBe(5000000);
            expect(row.acquisitionExpenses).toBe(4600000);
            expect(row.rentIncome).toBe(120000);
            expect(row.operatingExpenses).toBe(10000);
            expect(row.scholarshipPayouts).toBe(50000);
            // Net kasa = 5.000.000 + 120.000 - 4.600.000 - 10.000 - 50.000 = 460.000
            expect(row.netCashBalance).toBe(460000);
        });
    });
});

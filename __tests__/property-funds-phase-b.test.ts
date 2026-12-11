// --- Mocks ---
const mockFindFirst = jest.fn();
const mockFindMany = jest.fn();
const mockInsertValues = jest.fn();
const mockInsertReturning = jest.fn();
const mockUpdateSet = jest.fn();
const mockUpdateWhere = jest.fn();

jest.mock("@/lib/db", () => ({
    db: {
        query: {
            systemParameters: { findFirst: (...a: any[]) => mockFindFirst("systemParameters", ...a) },
            propertyFundParticipations: { findFirst: (...a: any[]) => mockFindFirst("propertyFundParticipations", ...a) },
            propertyFundPayments: {
                findFirst: (...a: any[]) => mockFindFirst("propertyFundPayments", ...a),
                findMany: (...a: any[]) => mockFindMany("propertyFundPayments", ...a),
            },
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

import {
    computeParticipationStatus,
    formatPhoneForWhatsapp,
    buildPropertyFundWhatsappMessage,
    buildPropertyFundInviteWhatsappMessage,
} from "@/components/property-funds/status-meta";
import {
    submitPropertyFundReceipt,
    recordPropertyFundPaymentByAdmin,
    reviewPropertyFundPayment,
    sendPropertyFundReminderEmail,
} from "@/lib/actions/property-funds";

describe("Faz B — 1-to-N Dekont, Admin Onay/Ret, Tahsilat ve Hatırlatma Unit Testleri", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockInsertReturning.mockResolvedValue([{ id: "pay-new-1" }]);
        mockUpdateWhere.mockResolvedValue(undefined);
        mockSendEmail.mockResolvedValue({ success: true });
    });

    // 1. Pure status calculation helper
    describe("computeParticipationStatus (Sarı -> Yeşil Otomatik Statü Hesabı)", () => {
        it("0 TL onaylı ödemede committed döner", () => {
            expect(computeParticipationStatus(0, 500000)).toBe("committed");
        });

        it("kısmi taksitlerde (0 < ödenen < taahhüt) partial döner", () => {
            expect(computeParticipationStatus(150000, 500000)).toBe("partial");
            expect(computeParticipationStatus(499999, 500000)).toBe("partial");
        });

        it("taahhüt tutarına ulaşıldığında veya aşıldığında paid (Yeşil) döner", () => {
            expect(computeParticipationStatus(500000, 500000)).toBe("paid");
            expect(computeParticipationStatus(550000, 500000)).toBe("paid");
        });
    });

    // 2. WhatsApp formatting & message generator
    describe("WhatsApp Telefon Formatı ve Mesaj Oluşturucu", () => {
        it("Türkiye GSM numaralarını 905XXXXXXXXX formatına dönüştürür", () => {
            expect(formatPhoneForWhatsapp("0532 111 22 33")).toBe("905321112233");
            expect(formatPhoneForWhatsapp("5321112233")).toBe("905321112233");
            expect(formatPhoneForWhatsapp("+90 532 111 22 33")).toBe("905321112233");
            expect(formatPhoneForWhatsapp("0090 532 111 22 33")).toBe("905321112233");
            expect(formatPhoneForWhatsapp("123")).toBeNull();
            expect(formatPhoneForWhatsapp(null)).toBeNull();
        });

        it("WhatsApp hatırlatma mesajı IBAN, kalan bakiye ve mottoları içerir", () => {
            const msg = buildPropertyFundWhatsappMessage({
                fullName: "Ahmet Yılmaz",
                fundTitle: "FBİAD 1. Kalıcı Burs Evi",
                fundCode: "EV-001",
                lotCount: 2,
                committedAmount: 1000000,
                approvedPaidAmount: 400000,
                remainingAmount: 600000,
                bankName: "VakıfBank",
                accountName: "FBİAD Vakfı Ev Fonu",
                iban: "TR120001500158007300000001",
                ibanNote: "Açıklamaya EV-001 yazınız",
                tenantName: "FBİAD Vakfı",
            });

            expect(msg).toContain("Ahmet Yılmaz");
            expect(msg).toContain("EV-001");
            expect(msg).toContain("600.000 ₺");
            expect(msg).toContain("TR120001500158007300000001");
            expect(msg).toContain("Bugünkü Bağışınız ile Hayat Boyu Yardım");
        });

        it("WhatsApp davet mesajı isim, kişisel not, lot bilgisi, /login + /register linki ve mottoyu içerir", () => {
            const msg = buildPropertyFundInviteWhatsappMessage({
                inviteeName: "Adem Yaşar",
                fundTitle: "TEST EV FON 1",
                fundCode: "EV-001",
                lotAmount: 200000,
                targetLotCount: 25,
                targetAmount: 5000000,
                customMessage: "Sizi de aramızda görmek isteriz.",
                tenantName: "FBİAD Vakfı",
                baseUrl: "https://burs.fbiadvakfi.org",
            });

            expect(msg).toContain("Sayın Adem Yaşar,");
            expect(msg).toContain("TEST EV FON 1");
            expect(msg).toContain("200.000 ₺");
            expect(msg).toContain("5.000.000 ₺");
            expect(msg).toContain("Sizi de aramızda görmek isteriz.");
            expect(msg).toContain("https://burs.fbiadvakfi.org/login");
            expect(msg).toContain("https://burs.fbiadvakfi.org/register");
            expect(msg).not.toContain("/dashboard/property-funds/");
            expect(msg).toContain("Bugünkü Bağışınız ile Hayat Boyu Yardım");
        });
    });

    // 3. submitPropertyFundReceipt
    describe("submitPropertyFundReceipt (Katılımcı Dekont Yükleme)", () => {
        it("tutar 0 veya negatifse reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-sponsor",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindFirst.mockResolvedValueOnce({ value: "true" }); // feature flag

            const res = await submitPropertyFundReceipt({
                participationId: "part-1",
                amount: 0,
            });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/sıfırdan büyük/i);
        });

        it("başka katılımcının kaydına dekont yüklemeyi engeller (ownership guard)", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-other",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundParticipations") {
                    return Promise.resolve({
                        id: "part-1",
                        userId: "u-owner",
                        propertyFundId: "pf-1",
                        committedAmount: 500000,
                    });
                }
                return Promise.resolve(null);
            });

            const res = await submitPropertyFundReceipt({
                participationId: "part-1",
                amount: 200000,
                receiptUrl: "https://storage.googleapis.com/fbiad-burs-documents/dekont.pdf",
            });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/kendi katılım/i);
            expect(mockInsertValues).not.toHaveBeenCalled();
        });

        it("katılımcı kendi katılımı için pending_approval durumunda dekont oluşturur", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-owner",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundParticipations") {
                    return Promise.resolve({
                        id: "part-1",
                        userId: "u-owner",
                        propertyFundId: "pf-1",
                        committedAmount: 500000,
                    });
                }
                return Promise.resolve(null);
            });

            const res = await submitPropertyFundReceipt({
                participationId: "part-1",
                amount: 250000,
                paymentDate: "2026-12-10",
                receiptUrl: "https://storage.googleapis.com/fbiad-burs-documents/taksit1.pdf",
                notes: "1. Taksit",
            });

            expect(res.success).toBe(true);
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    participationId: "part-1",
                    userId: "u-owner",
                    amount: 250000,
                    status: "pending_approval",
                    submittedBy: "u-owner",
                    receiptUrl: "https://storage.googleapis.com/fbiad-burs-documents/taksit1.pdf",
                })
            );
        });
    });

    // 4. recordPropertyFundPaymentByAdmin
    describe("recordPropertyFundPaymentByAdmin (Admin Doğrudan Tahsilat + 1-to-N Statü)", () => {
        it("admin olmayan kullanıcıyı reddeder", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-sponsor",
                userRole: "sponsor",
                isSuperAdmin: false,
            });
            const res = await recordPropertyFundPaymentByAdmin({
                participationId: "part-1",
                amount: 250000,
            });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/yönetici yetkisi/i);
        });

        it("1. kısmi taksitte partial (Sarı), 2. tamamlayıcı taksitte paid (Yeşil) yapar ve bildirim oluşturur", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundParticipations") {
                    return Promise.resolve({
                        id: "part-1",
                        userId: "u-owner",
                        propertyFundId: "pf-1",
                        committedAmount: 500000,
                        propertyFund: { id: "pf-1", title: "1. Kalıcı Burs Evi", code: "EV-001" },
                    });
                }
                return Promise.resolve(null);
            });

            // 1. Taksit: 200.000 TL -> partial
            mockFindMany.mockResolvedValueOnce([{ amount: 200000 }]);
            const res1 = await recordPropertyFundPaymentByAdmin({
                participationId: "part-1",
                amount: 200000,
            });
            expect(res1.success).toBe(true);
            expect(res1.newStatus).toBe("partial");
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ status: "partial" }));

            // 2. Taksit: 300.000 TL (toplam 500.000) -> paid
            mockFindMany.mockResolvedValueOnce([{ amount: 200000 }, { amount: 300000 }]);
            const res2 = await recordPropertyFundPaymentByAdmin({
                participationId: "part-1",
                amount: 300000,
            });
            expect(res2.success).toBe(true);
            expect(res2.newStatus).toBe("paid");
            expect(res2.approvedSum).toBe(500000);
            expect(mockUpdateSet).toHaveBeenLastCalledWith(expect.objectContaining({ status: "paid" }));

            // Bildirim atılmış olmalı
            const notifCalls = mockInsertValues.mock.calls.filter(
                (c) => c[0]?.type === "system" && c[0]?.userId === "u-owner"
            );
            expect(notifCalls.length).toBe(2);
            expect(notifCalls[1][0].title).toMatch(/Tamamlandı/i);
        });
    });

    // 5. reviewPropertyFundPayment
    describe("reviewPropertyFundPayment (Admin Dekont Onay / Ret)", () => {
        it("daha önce onaylanmış veya reddedilmiş dekontu tekrar işleme almaz", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundPayments") {
                    return Promise.resolve({
                        id: "pay-1",
                        status: "approved",
                        participation: { committedAmount: 500000 },
                    });
                }
                return Promise.resolve(null);
            });

            const res = await reviewPropertyFundPayment({
                paymentId: "pay-1",
                decision: "approve",
            });
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/daha önce işleme/i);
        });

        it("onaylandığında statüyü yeniden hesaplar (Sarı -> Yeşil) ve bildirim gönderir", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundPayments") {
                    return Promise.resolve({
                        id: "pay-1",
                        participationId: "part-1",
                        propertyFundId: "pf-1",
                        userId: "u-owner",
                        amount: 500000,
                        status: "pending_approval",
                        participation: { id: "part-1", committedAmount: 500000 },
                        propertyFund: { id: "pf-1", title: "1. Kalıcı Burs Evi", code: "EV-001" },
                    });
                }
                return Promise.resolve(null);
            });
            mockFindMany.mockResolvedValueOnce([{ amount: 500000 }]);

            const res = await reviewPropertyFundPayment({
                paymentId: "pay-1",
                decision: "approve",
            });

            expect(res.success).toBe(true);
            expect(res.status).toBe("approved");
            expect(res.newStatus).toBe("paid");
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ status: "approved" }));
            expect(mockUpdateSet).toHaveBeenCalledWith(expect.objectContaining({ status: "paid" }));
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: "u-owner",
                    type: "system",
                })
            );
        });

        it("reddedildiğinde rejectionReason kaydeder, onaylı toplamı artırmaz ve gerekçeli bildirim atar", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundPayments") {
                    return Promise.resolve({
                        id: "pay-2",
                        participationId: "part-1",
                        propertyFundId: "pf-1",
                        userId: "u-owner",
                        amount: 100000,
                        status: "pending_approval",
                        participation: { id: "part-1", committedAmount: 500000 },
                        propertyFund: { id: "pf-1", title: "1. Kalıcı Burs Evi", code: "EV-001" },
                    });
                }
                return Promise.resolve(null);
            });

            const res = await reviewPropertyFundPayment({
                paymentId: "pay-2",
                decision: "reject",
                rejectionReason: "Ekstrede eşleşen EFT kaydı bulunamadı.",
            });

            expect(res.success).toBe(true);
            expect(res.status).toBe("rejected");
            expect(mockFindMany).not.toHaveBeenCalled(); // onaylı toplam yeniden hesaplanmamalı
            expect(mockUpdateSet).toHaveBeenCalledWith(
                expect.objectContaining({
                    status: "rejected",
                    rejectionReason: "Ekstrede eşleşen EFT kaydı bulunamadı.",
                })
            );
            expect(mockInsertValues).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: "u-owner",
                    body: expect.stringContaining("Ekstrede eşleşen EFT kaydı bulunamadı."),
                })
            );
        });
    });

    // 6. sendPropertyFundReminderEmail
    describe("sendPropertyFundReminderEmail (E-Posta Hatırlatma)", () => {
        it("kalan bakiyesi 0 olan katılımcıya hatırlatma e-postası göndermez", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundParticipations") {
                    return Promise.resolve({
                        id: "part-1",
                        lotCount: 1,
                        committedAmount: 500000,
                        user: { id: "u-1", fullName: "Ali Kaya", email: "ali@example.com" },
                        payments: [{ amount: 500000, status: "approved" }],
                        propertyFund: { id: "pf-1", code: "EV-001", title: "1. Ev", bankAccount: null },
                    });
                }
                return Promise.resolve(null);
            });

            const res = await sendPropertyFundReminderEmail("part-1");
            expect(res.success).toBe(false);
            expect(res.error).toMatch(/kalan ödeme bakiyesi bulunmamaktadır/i);
            expect(mockSendEmail).not.toHaveBeenCalled();
        });

        it("kalan bakiyesi olan katılımcıya fon IBAN'ı, bakiye ve motto içeren e-posta gönderir", async () => {
            mockGetCurrentTenant.mockResolvedValue({
                tenantId: "t-1",
                tenantName: "FBİAD Vakfı",
                userId: "u-admin",
                userRole: "admin",
                isSuperAdmin: false,
            });
            mockFindFirst.mockImplementation((table: string) => {
                if (table === "systemParameters") return Promise.resolve({ value: "true" });
                if (table === "propertyFundParticipations") {
                    return Promise.resolve({
                        id: "part-1",
                        lotCount: 2,
                        committedAmount: 1000000,
                        user: { id: "u-1", fullName: "Ali Kaya", email: "ali@example.com" },
                        payments: [
                            { amount: 300000, status: "approved" },
                            { amount: 200000, status: "pending_approval" }, // onaylı olmadığı için düşülmez
                        ],
                        propertyFund: {
                            id: "pf-1",
                            code: "EV-001",
                            title: "FBİAD 1. Kalıcı Burs Evi",
                            ibanNote: "Açıklamaya EV-001 yazınız",
                            bankAccount: {
                                bankName: "VakıfBank",
                                accountName: "FBİAD Ev Fonu",
                                iban: "TR120001500158007300000001",
                            },
                        },
                    });
                }
                return Promise.resolve(null);
            });

            const res = await sendPropertyFundReminderEmail("part-1");
            expect(res.success).toBe(true);
            expect(mockSendEmail).toHaveBeenCalledTimes(1);

            const emailArg = mockSendEmail.mock.calls[0][0];
            expect(emailArg.sentTo).toBe("ali@example.com");
            expect(emailArg.screen).toBe("property-funds/reminder");
            expect(emailArg.body).toContain("700.000 ₺"); // 1.000.000 - 300.000 onaylı
            expect(emailArg.body).toContain("TR120001500158007300000001");
            expect(emailArg.body).toContain("Bugünkü Bağışınız ile Hayat Boyu Yardım");
        });
    });
});


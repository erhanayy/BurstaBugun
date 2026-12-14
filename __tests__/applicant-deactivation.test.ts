const mockFindFirst = jest.fn();
const mockUpdateCalls: { table: any; setArg: any }[] = [];
const mockDelete = jest.fn();
const mockRevalidatePath = jest.fn();
const mockGetCurrentTenant = jest.fn();

jest.mock("@/lib/db", () => ({
    db: {
        query: {
            applications: {
                findFirst: (...args: any[]) => mockFindFirst(...args),
            },
        },
        update: (table: any) => ({
            set: (setArg: any) => ({
                where: () => {
                    mockUpdateCalls.push({ table, setArg });
                    return Promise.resolve();
                },
            }),
        }),
        delete: (...args: any[]) => {
            mockDelete(...args);
            return { where: () => Promise.resolve() };
        },
    },
}));

jest.mock("@/lib/data/tenant", () => ({
    getCurrentTenant: () => mockGetCurrentTenant(),
}));

jest.mock("next/cache", () => ({
    revalidatePath: (path: string) => mockRevalidatePath(path),
}));

jest.mock("@/lib/email", () => ({
    sendEmail: jest.fn(),
    EMAIL_CODES: { BILDIRIM: "BILDIRIM" },
}));

import { toggleApplicationActiveStatus } from "@/lib/actions/admin";
import { applications, fundSelections, users, studentPaymentLogs } from "@/lib/db/schema";

describe("toggleApplicationActiveStatus — Bursiyer Başvurusu Pasife/Aktife Çekme", () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockUpdateCalls.length = 0;
        mockGetCurrentTenant.mockResolvedValue({
            tenantId: "tenant-fbiad",
            userId: "admin-1",
            userRole: "admin",
            isSuperAdmin: false,
        });
    });

    it("pasife çekerken başvuruyu ve aktif fon eşleşmesini logical olarak pasifleştirir, kullanıcı hesabına ve geçmiş ödemelere dokunmaz", async () => {
        mockFindFirst.mockResolvedValueOnce({
            id: "app-cumali",
            tenantId: "tenant-fbiad",
            isActive: true,
        });

        const res = await toggleApplicationActiveStatus("app-cumali", true);

        expect(res).toEqual({ success: true, isActive: false });
        expect(mockDelete).not.toHaveBeenCalled();

        // 1. applications.isActive = false
        // 2. fundSelections.isActive = false
        expect(mockUpdateCalls).toHaveLength(2);
        expect(mockUpdateCalls[0]).toEqual({
            table: applications,
            setArg: { isActive: false },
        });
        expect(mockUpdateCalls[1]).toEqual({
            table: fundSelections,
            setArg: { isActive: false },
        });

        // users veya studentPaymentLogs asla güncellenmez
        const touchedTables = mockUpdateCalls.map(c => c.table);
        expect(touchedTables).not.toContain(users);
        expect(touchedTables).not.toContain(studentPaymentLogs);

        // İlgili tüm ekranlar revalidate edilir
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/admin/applicants");
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/payments/upcoming");
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/admin/funds");
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/admin/ibans");
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/admin/iban-list");
        expect(mockRevalidatePath).toHaveBeenCalledWith("/dashboard/pool");
    });

    it("aktife çekerken sadece başvuruyu aktife alır, önceki fon eşleşmelerini otomatik açmaz", async () => {
        mockFindFirst.mockResolvedValueOnce({
            id: "app-cumali",
            tenantId: "tenant-fbiad",
            isActive: false,
        });

        const res = await toggleApplicationActiveStatus("app-cumali", false);

        expect(res).toEqual({ success: true, isActive: true });
        expect(mockUpdateCalls).toHaveLength(1);
        expect(mockUpdateCalls[0]).toEqual({
            table: applications,
            setArg: { isActive: true },
        });
    });

    it("admin olmayan kullanıcıların işlem yapmasını engeller", async () => {
        mockGetCurrentTenant.mockResolvedValueOnce({
            tenantId: "tenant-fbiad",
            userId: "sponsor-1",
            userRole: "sponsor",
            isSuperAdmin: false,
        });

        await expect(toggleApplicationActiveStatus("app-cumali", true))
            .rejects.toThrow("Bu işleme yetkiniz yok.");
        expect(mockUpdateCalls).toHaveLength(0);
    });

    it("farklı kuruma ait veya bulunamayan başvuruda hata fırlatır ve hiçbir kayıt güncellemez", async () => {
        mockFindFirst.mockResolvedValueOnce(null);

        await expect(toggleApplicationActiveStatus("app-other-tenant", true))
            .rejects.toThrow("Başvuru bulunamadı.");
        expect(mockUpdateCalls).toHaveLength(0);
    });
});


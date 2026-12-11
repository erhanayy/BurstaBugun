"use server";

import { db } from "@/lib/db";
import {
    propertyFunds,
    propertyFundAllocationRules,
    propertyFundInvitations,
    propertyFundParticipations,
    propertyFundPrivacyLogs,
    propertyFundPayments,
    propertyAssets,
    propertyLeases,
    propertyFundLedger,
    propertyFundWaitlist,
    propertyFundPeriodAllocations,
    funds,
    fundSelections,
    studentPaymentLogs,
    parametersTenantSeasons,
    tenantBankAccounts,
    contracts,
    users,
    tenantUsers,
    notifications,
} from "@/lib/db/schema";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getCurrentTenant } from "@/lib/data/tenant";
import { isPropertyFundsEnabled } from "@/lib/data/property-fund-feature";
import { maskFullName } from "@/lib/utils";
import { sendEmail, EMAIL_CODES } from "@/lib/email";
import {
    computeParticipationStatus,
    computeLedgerSummary,
    sanitizeLeaseForViewer,
    buildBridgedFundPayload,
    extractStudentAcademicInfo,
    type PropertyMediaItem,
} from "@/components/property-funds/status-meta";

export type PropertyFundStatus = "planning" | "searching" | "purchased" | "active";

export interface AllocationRuleInput {
    label: string;
    percentage: string;
    description?: string;
}

export interface PropertyFundFormInput {
    code: string;
    title: string;
    description?: string;
    status: PropertyFundStatus;
    isOpenForParticipation: boolean;
    lotAmount: number;
    targetLotCount: number;
    targetCollectionDate?: string | null;
    estimatedPurchaseDate?: string | null;
    bankAccountId?: string | null;
    ibanNote?: string | null;
    allocationRules: AllocationRuleInput[];
}

export interface PropertyFundSummaryCard {
    id: string;
    code: string;
    title: string;
    description: string | null;
    status: PropertyFundStatus;
    occupancyStatus: "vacant" | "rented" | null;
    isOpenForParticipation: boolean;
    lotAmount: number;
    targetLotCount: number;
    targetAmount: number;
    targetCollectionDate: string | null;
    estimatedPurchaseDate: string | null;
    bankAccount: {
        id: string;
        bankName: string;
        accountName: string;
        iban: string | null;
    } | null;
    ibanNote: string | null;
    allocationRules: {
        id: string;
        label: string;
        percentage: string;
        description: string | null;
    }[];
    // Totals & Counts
    totalCommittedLots: number;
    totalCommittedAmount: number;
    totalApprovedCollected: number;
    uniqueParticipantCount: number;
    // Color bubble counts for participants
    participantColorCounts: {
        whiteInvited: number;
        yellowCommitted: number;
        greenPaid: number;
    };
    // Preview names inside house silhouette (only for Admin or Participant)
    participantPreviews: {
        id: string;
        displayName: string;
        onBehalfOfName: string | null;
        colorStatus: "white" | "yellow" | "green";
        lotCount: number | null;
    }[];
    totalFundedStudentsCount: number;
    fundedPeriodsLabel: string | null;
    // Current user flags
    isCurrentUserParticipant: boolean;
    hasCurrentUserPendingInvite: boolean;
    isCurrentUserOnWaitlist: boolean;
    waitlistCount: number;
    pendingReceiptCount: number;
}

function isAdminUser(tenantData: Awaited<ReturnType<typeof getCurrentTenant>>): boolean {
    return !!tenantData && (tenantData.userRole === "admin" || tenantData.isSuperAdmin);
}

function formatParticipantName(
    fullName: string | null | undefined,
    visibility: "full" | "initials",
    viewerIsAdmin: boolean,
    viewerIsOwner: boolean
): string {
    const raw = fullName?.trim() || "Katılımcı";
    if (viewerIsAdmin || viewerIsOwner || visibility === "full") {
        return raw;
    }
    return maskFullName(raw);
}

export async function getPropertyFundsPageData() {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return { enabled: false, authorized: false, funds: [], bankAccounts: [], isAdmin: false, allUsers: [] };

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    const admin = isAdminUser(tenantData);

    if (!enabled) {
        return { enabled: false, authorized: true, funds: [], bankAccounts: [], isAdmin: admin, allUsers: [] };
    }

    const currentUserRow = await db.query.users.findFirst({
        where: eq(users.id, tenantData.userId),
        columns: { email: true },
    });
    const currentUserEmail = currentUserRow?.email?.toLowerCase() || null;

    // Fetch active property funds with relations
    const rawFunds = await db.query.propertyFunds.findMany({
        where: and(
            eq(propertyFunds.tenantId, tenantData.tenantId),
            eq(propertyFunds.isActive, true)
        ),
        with: {
            bankAccount: true,
            allocationRules: {
                orderBy: [asc(propertyFundAllocationRules.displayOrder), asc(propertyFundAllocationRules.createdAt)],
            },
            invitations: true,
            participations: {
                with: {
                    user: true,
                    payments: true,
                },
                orderBy: [asc(propertyFundParticipations.createdAt)],
            },
            asset: true,
            waitlistEntries: true,
            periodAllocations: {
                with: {
                    period: true,
                },
            },
        },
        orderBy: [desc(propertyFunds.createdAt)],
    });

    // Fetch student selection counts per linked period fund (for "Bu Evden Burs Alan Öğrenci Sayısı")
    const linkedFundIds: string[] = [];
    for (const f of rawFunds) {
        for (const pa of f.periodAllocations) {
            linkedFundIds.push(pa.fundId);
        }
    }

    const selectionsByFundId = new Map<string, number>();
    if (linkedFundIds.length > 0) {
        const sels = await db.query.fundSelections.findMany({
            where: and(
                inArray(fundSelections.fundId, linkedFundIds),
                eq(fundSelections.isActive, true)
            ),
            columns: { fundId: true, applicationId: true },
        });
        for (const s of sels) {
            selectionsByFundId.set(s.fundId, (selectionsByFundId.get(s.fundId) || 0) + 1);
        }
    }

    const cards: PropertyFundSummaryCard[] = rawFunds.map((f) => {
        let totalCommittedLots = 0;
        let totalCommittedAmount = 0;
        let totalApprovedCollected = 0;
        let yellowCommitted = 0;
        let greenPaid = 0;
        let pendingReceiptCount = 0;

        const participantUserIds = new Set<string>();
        const isCurrentUserParticipant = f.participations.some((p) => p.userId === tenantData.userId);
        const canSeeParticipants = admin || isCurrentUserParticipant;

        const participantPreviews: PropertyFundSummaryCard["participantPreviews"] = [];

        for (const part of f.participations) {
            participantUserIds.add(part.userId);
            totalCommittedLots += part.lotCount;
            totalCommittedAmount += part.committedAmount;

            let approvedForPart = 0;
            for (const pay of part.payments) {
                if (pay.status === "approved") {
                    approvedForPart += pay.amount;
                    totalApprovedCollected += pay.amount;
                } else if (pay.status === "pending_approval") {
                    pendingReceiptCount++;
                }
            }

            const isPaid = part.status === "paid" || approvedForPart >= part.committedAmount;
            if (isPaid) greenPaid++;
            else yellowCommitted++;

            if (canSeeParticipants) {
                const viewerIsOwner = part.userId === tenantData.userId;
                const displayName = formatParticipantName(
                    part.user?.fullName,
                    part.nameVisibility,
                    admin,
                    viewerIsOwner
                );
                const showAmount = admin || viewerIsOwner || part.amountVisibility === "visible";

                participantPreviews.push({
                    id: part.id,
                    displayName,
                    onBehalfOfName: part.onBehalfOfName || null,
                    colorStatus: isPaid ? "green" : "yellow",
                    lotCount: showAmount ? part.lotCount : null,
                });
            }
        }

        const pendingInvitations = f.invitations.filter((inv) => inv.status === "pending");
        const whiteInvited = pendingInvitations.length;

        if (canSeeParticipants) {
            for (const inv of pendingInvitations) {
                participantPreviews.push({
                    id: `inv-${inv.id}`,
                    displayName: admin ? inv.inviteeName : maskFullName(inv.inviteeName),
                    onBehalfOfName: null,
                    colorStatus: "white",
                    lotCount: null,
                });
            }
        }

        const hasCurrentUserPendingInvite = pendingInvitations.some(
            (inv) =>
                inv.invitedUserId === tenantData.userId ||
                (currentUserEmail && inv.inviteeEmail.toLowerCase() === currentUserEmail)
        );

        const isCurrentUserOnWaitlist = f.waitlistEntries.some((w) => w.userId === tenantData.userId);

        let totalFundedStudentsCount = 0;
        const periodNames: string[] = [];
        for (const pa of f.periodAllocations) {
            totalFundedStudentsCount += selectionsByFundId.get(pa.fundId) || 0;
            if (pa.period?.period) periodNames.push(pa.period.period);
        }
        periodNames.sort();
        const fundedPeriodsLabel =
            periodNames.length === 0
                ? null
                : periodNames.length === 1
                ? periodNames[0]
                : `${periodNames[0]} – ${periodNames[periodNames.length - 1]}`;

        return {
            id: f.id,
            code: f.code,
            title: f.title,
            description: f.description,
            status: f.status,
            occupancyStatus: f.asset?.occupancyStatus || null,
            isOpenForParticipation: f.isOpenForParticipation,
            lotAmount: f.lotAmount,
            targetLotCount: f.targetLotCount,
            targetAmount: f.targetAmount,
            targetCollectionDate: f.targetCollectionDate ? f.targetCollectionDate.toISOString() : null,
            estimatedPurchaseDate: f.estimatedPurchaseDate ? f.estimatedPurchaseDate.toISOString() : null,
            bankAccount: f.bankAccount
                ? {
                      id: f.bankAccount.id,
                      bankName: f.bankAccount.bankName,
                      accountName: f.bankAccount.accountName,
                      iban: f.bankAccount.iban,
                  }
                : null,
            ibanNote: f.ibanNote,
            allocationRules: f.allocationRules.map((r) => ({
                id: r.id,
                label: r.label,
                percentage: r.percentage,
                description: r.description,
            })),
            totalCommittedLots,
            totalCommittedAmount,
            totalApprovedCollected,
            uniqueParticipantCount: participantUserIds.size,
            participantColorCounts: {
                whiteInvited,
                yellowCommitted,
                greenPaid,
            },
            participantPreviews,
            totalFundedStudentsCount,
            fundedPeriodsLabel,
            isCurrentUserParticipant,
            hasCurrentUserPendingInvite,
            isCurrentUserOnWaitlist,
            waitlistCount: f.waitlistEntries.length,
            pendingReceiptCount,
        };
    });

    // Bank accounts for Admin modal
    const bankAccounts = admin
        ? await db.query.tenantBankAccounts.findMany({
              where: and(
                  eq(tenantBankAccounts.tenantId, tenantData.tenantId),
                  eq(tenantBankAccounts.isActive, true)
              ),
              orderBy: [asc(tenantBankAccounts.displayOrder), asc(tenantBankAccounts.accountName)],
          })
        : [];

    // Waitlist entries for Admin overview
    const waitlistSummary = admin
        ? await db.query.propertyFundWaitlist.findMany({
              where: eq(propertyFundWaitlist.tenantId, tenantData.tenantId),
              with: {
                  user: { columns: { id: true, fullName: true, email: true, phoneNumber: true } },
                  sourcePropertyFund: { columns: { id: true, code: true, title: true } },
              },
              orderBy: [desc(propertyFundWaitlist.createdAt)],
          })
        : [];

    return {
        enabled: true,
        authorized: true,
        isAdmin: admin,
        funds: cards,
        bankAccounts: bankAccounts.map((b) => ({
            id: b.id,
            bankName: b.bankName,
            accountName: b.accountName,
            iban: b.iban,
            currency: b.currency,
        })),
        waitlist: waitlistSummary.map((w) => ({
            id: w.id,
            userName: w.user?.fullName || "-",
            userEmail: w.user?.email || "-",
            userPhone: w.user?.phoneNumber || "-",
            sourceFundTitle: w.sourcePropertyFund?.title || "-",
            sourceFundCode: w.sourcePropertyFund?.code || "-",
            note: w.note,
            status: w.status,
            createdAt: w.createdAt.toISOString(),
        })),
    };
}

export async function getPropertyFundDetailData(fundId: string) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return null;

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return null;

    const admin = isAdminUser(tenantData);

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, fundId),
            eq(propertyFunds.tenantId, tenantData.tenantId),
            eq(propertyFunds.isActive, true)
        ),
        with: {
            bankAccount: true,
            allocationRules: {
                orderBy: [asc(propertyFundAllocationRules.displayOrder), asc(propertyFundAllocationRules.createdAt)],
            },
            invitations: {
                with: {
                    invitedUser: { columns: { id: true, fullName: true, email: true, phoneNumber: true } },
                },
                orderBy: [desc(propertyFundInvitations.sentAt)],
            },
            participations: {
                with: {
                    user: { columns: { id: true, fullName: true, email: true, phoneNumber: true } },
                    payments: {
                        orderBy: [desc(propertyFundPayments.paymentDate)],
                    },
                    privacyLogs: {
                        orderBy: [desc(propertyFundPrivacyLogs.changedAt)],
                    },
                },
                orderBy: [asc(propertyFundParticipations.createdAt)],
            },
            asset: {
                with: {
                    leases: {
                        orderBy: [desc(propertyLeases.isCurrent), desc(propertyLeases.startDate)],
                    },
                },
            },
            ledgerEntries: {
                with: {
                    bankAccount: true,
                },
                orderBy: [desc(propertyFundLedger.transactionDate), desc(propertyFundLedger.createdAt)],
            },
            waitlistEntries: {
                with: {
                    user: { columns: { id: true, fullName: true, email: true, phoneNumber: true } },
                },
                orderBy: [desc(propertyFundWaitlist.createdAt)],
            },
            periodAllocations: {
                with: {
                    period: true,
                },
            },
        },
    });

    if (!fund) return null;

    const isCurrentUserParticipant = fund.participations.some((p) => p.userId === tenantData.userId);
    const canSeeFullDetails = admin || isCurrentUserParticipant;

    // Fetch active property fund agreement
    const activeContract = await db.query.contracts.findFirst({
        where: and(
            eq(contracts.type, "PROPERTY_FUND_AGREEMENT"),
            eq(contracts.isActive, true)
        ),
        orderBy: [desc(contracts.createdAt)],
    });

    // Totals
    let totalCommittedLots = 0;
    let totalCommittedAmount = 0;
    let totalApprovedCollected = 0;
    let yellowCommitted = 0;
    let greenPaid = 0;
    const uniqueParticipantIds = new Set<string>();
    const pendingReceipts: {
        id: string;
        participationId: string;
        userId: string;
        userName: string;
        userEmail: string | null;
        lotCount: number;
        committedAmount: number;
        amount: number;
        paymentDate: string;
        receiptUrl: string | null;
        notes: string | null;
        createdAt: string;
    }[] = [];

    const participationsView = fund.participations.map((part) => {
        uniqueParticipantIds.add(part.userId);
        totalCommittedLots += part.lotCount;
        totalCommittedAmount += part.committedAmount;

        let approvedPaid = 0;
        let pendingPaid = 0;
        for (const pay of part.payments) {
            if (pay.status === "approved") {
                approvedPaid += pay.amount;
                totalApprovedCollected += pay.amount;
            } else if (pay.status === "pending_approval") {
                pendingPaid += pay.amount;
                if (admin) {
                    pendingReceipts.push({
                        id: pay.id,
                        participationId: part.id,
                        userId: part.userId,
                        userName: part.user?.fullName || "Katılımcı",
                        userEmail: part.user?.email || null,
                        lotCount: part.lotCount,
                        committedAmount: part.committedAmount,
                        amount: pay.amount,
                        paymentDate: pay.paymentDate.toISOString(),
                        receiptUrl: pay.receiptUrl,
                        notes: pay.notes,
                        createdAt: pay.createdAt.toISOString(),
                    });
                }
            }
        }

        const computedStatus = computeParticipationStatus(approvedPaid, part.committedAmount);
        const isPaid = part.status === "paid" || computedStatus === "paid";
        if (isPaid) greenPaid++;
        else yellowCommitted++;

        const isOwner = part.userId === tenantData.userId;
        const displayName = formatParticipantName(
            part.user?.fullName,
            part.nameVisibility,
            admin,
            isOwner
        );
        const showAmount = admin || isOwner || part.amountVisibility === "visible";

        const paymentsView = showAmount
            ? part.payments.map((pay) => ({
                  id: pay.id,
                  amount: pay.amount,
                  paymentDate: pay.paymentDate.toISOString(),
                  receiptUrl: pay.receiptUrl,
                  notes: pay.notes,
                  status: pay.status,
                  rejectionReason: pay.rejectionReason,
                  createdAt: pay.createdAt.toISOString(),
              }))
            : [];

        return {
            id: part.id,
            userId: part.userId,
            isOwner,
            displayName,
            realFullName: admin || isOwner ? part.user?.fullName || "-" : null,
            userEmail: admin ? part.user?.email || null : null,
            userPhone: admin ? part.user?.phoneNumber || null : null,
            onBehalfOfName: part.onBehalfOfName,
            onBehalfOfNote: part.onBehalfOfNote,
            nameVisibility: part.nameVisibility,
            amountVisibility: part.amountVisibility,
            lotCount: showAmount ? part.lotCount : null,
            unitLotAmount: part.unitLotAmount,
            committedAmount: showAmount ? part.committedAmount : null,
            approvedPaidAmount: showAmount ? approvedPaid : null,
            pendingApprovalAmount: showAmount ? pendingPaid : null,
            remainingAmount: showAmount ? Math.max(0, part.committedAmount - approvedPaid) : null,
            paymentStatus: computedStatus,
            colorStatus: (isPaid ? "green" : "yellow") as "yellow" | "green",
            contractVersion: part.contractVersion,
            contractAcceptedAt: part.contractAcceptedAt.toISOString(),
            createdAt: part.createdAt.toISOString(),
            privacyLogCount: part.privacyLogs.length,
            payments: paymentsView,
        };
    });

    pendingReceipts.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const pendingInvitations = fund.invitations.filter((i) => i.status === "pending");
    const invitationsView = canSeeFullDetails
        ? pendingInvitations.map((inv) => ({
              id: inv.id,
              displayName: admin ? inv.inviteeName : maskFullName(inv.inviteeName),
              email: admin ? inv.inviteeEmail : null,
              phone: admin ? inv.inviteePhone : null,
              customMessage: admin ? inv.customMessage : null,
              sentAt: inv.sentAt.toISOString(),
              status: inv.status,
          }))
        : [];

    // Funded students & multi-year period allocations (FAZ D)
    const linkedFundIds = fund.periodAllocations.map((pa) => pa.fundId);
    let totalFundedStudentsCount = 0;

    const selectionsByFundId = new Map<
        string,
        {
            selectionId: string;
            applicationId: string;
            displayName: string;
            university: string | null;
            department: string | null;
            monthlyAmount: number;
            totalPaid: number;
            paymentCount: number;
            selectedAt: string;
        }[]
    >();

    if (linkedFundIds.length > 0) {
        const sels = await db.query.fundSelections.findMany({
            where: and(
                inArray(fundSelections.fundId, linkedFundIds),
                eq(fundSelections.isActive, true)
            ),
            with: {
                application: {
                    with: {
                        user: { columns: { id: true, fullName: true } },
                    },
                },
            },
            orderBy: [asc(fundSelections.createdAt)],
        });

        totalFundedStudentsCount = sels.length;

        if (canSeeFullDetails) {
            const payLogs = await db.query.studentPaymentLogs.findMany({
                where: and(
                    eq(studentPaymentLogs.tenantId, tenantData.tenantId),
                    inArray(studentPaymentLogs.fundId, linkedFundIds)
                ),
            });

            const paidMap = new Map<string, { total: number; count: number }>();
            for (const pl of payLogs) {
                const key = `${pl.fundId}:${pl.applicationId}`;
                const prev = paidMap.get(key) || { total: 0, count: 0 };
                prev.total += pl.amount || 0;
                prev.count += 1;
                paidMap.set(key, prev);
            }

            for (const sel of sels) {
                const rawName = sel.application?.user?.fullName?.trim() || "Bursiyer";
                // KVKK / Gizlilik: Bursveren katılımcılar maskeli görür, Admin açık görür
                const displayName = admin ? rawName : maskFullName(rawName);
                const academic = extractStudentAcademicInfo(sel.application?.answersJson);
                const payStats = paidMap.get(`${sel.fundId}:${sel.applicationId}`) || {
                    total: 0,
                    count: 0,
                };

                const list = selectionsByFundId.get(sel.fundId) || [];
                list.push({
                    selectionId: sel.id,
                    applicationId: sel.applicationId,
                    displayName,
                    university: academic.university,
                    department: academic.department,
                    monthlyAmount: sel.amount,
                    totalPaid: payStats.total,
                    paymentCount: payStats.count,
                    selectedAt: sel.createdAt.toISOString(),
                });
                selectionsByFundId.set(sel.fundId, list);
            }
        }
    }

    const periodAllocationsView = canSeeFullDetails
        ? fund.periodAllocations
              .map((pa) => {
                  const students = selectionsByFundId.get(pa.fundId) || [];
                  const totalPaidToStudents = students.reduce((acc, s) => acc + s.totalPaid, 0);
                  return {
                      id: pa.id,
                      periodId: pa.periodId,
                      periodName: pa.period?.period || "Dönem",
                      fundId: pa.fundId,
                      monthlyAmount: pa.monthlyAmount,
                      durationMonths: pa.durationMonths,
                      targetStudentCount: pa.targetStudentCount,
                      selectedStudentCount: students.length,
                      totalPaidToStudents,
                      students,
                  };
              })
              .sort((a, b) => b.periodName.localeCompare(a.periodName, "tr-TR"))
        : [];

    const availableSeasons = admin
        ? await db.query.parametersTenantSeasons.findMany({
              where: eq(parametersTenantSeasons.tenantId, tenantData.tenantId),
              orderBy: [desc(parametersTenantSeasons.createdAt)],
          })
        : [];

    // Bank accounts & sponsor users for Admin modals
    const bankAccounts = admin
        ? await db.query.tenantBankAccounts.findMany({
              where: and(
                  eq(tenantBankAccounts.tenantId, tenantData.tenantId),
                  eq(tenantBankAccounts.isActive, true)
              ),
              orderBy: [asc(tenantBankAccounts.displayOrder), asc(tenantBankAccounts.accountName)],
          })
        : [];

    let inviteCandidateUsers: { id: string; fullName: string; email: string | null; phone: string }[] = [];
    if (admin) {
        const tus = await db.query.tenantUsers.findMany({
            where: and(
                eq(tenantUsers.tenantId, tenantData.tenantId),
                inArray(tenantUsers.role, ["sponsor", "contributor", "admin"])
            ),
            with: { user: true },
        });
        const map = new Map<string, { id: string; fullName: string; email: string | null; phone: string }>();
        for (const tu of tus) {
            if (tu.user && !map.has(tu.user.id)) {
                map.set(tu.user.id, {
                    id: tu.user.id,
                    fullName: tu.user.fullName,
                    email: tu.user.email,
                    phone: tu.user.phoneNumber,
                });
            }
        }
        inviteCandidateUsers = Array.from(map.values()).sort((a, b) =>
            a.fullName.localeCompare(b.fullName, "tr-TR")
        );
    }

    const isCurrentUserOnWaitlist = fund.waitlistEntries.some((w) => w.userId === tenantData.userId);

    // FAZ C: Other property funds (for transfer dropdown & related fund label resolution)
    const tenantOtherFunds = canSeeFullDetails
        ? await db.query.propertyFunds.findMany({
              where: and(
                  eq(propertyFunds.tenantId, tenantData.tenantId),
                  eq(propertyFunds.isActive, true),
                  ne(propertyFunds.id, fund.id)
              ),
              columns: { id: true, code: true, title: true },
              orderBy: [asc(propertyFunds.code)],
          })
        : [];

    const relatedFundMap = new Map<string, string>();
    for (const ofund of tenantOtherFunds) {
        relatedFundMap.set(ofund.id, `${ofund.code} — ${ofund.title}`);
    }

    const rawAsset = fund.asset;
    const assetView =
        canSeeFullDetails && rawAsset
            ? {
                  id: rawAsset.id,
                  city: rawAsset.city,
                  district: rawAsset.district,
                  neighborhood: rawAsset.neighborhood,
                  fullAddress: rawAsset.fullAddress,
                  areaSqm: rawAsset.areaSqm,
                  roomCount: rawAsset.roomCount,
                  floorInfo: rawAsset.floorInfo,
                  buildingAge: rawAsset.buildingAge,
                  purchaseDate: rawAsset.purchaseDate ? rawAsset.purchaseDate.toISOString() : null,
                  purchasePrice: rawAsset.purchasePrice,
                  occupancyStatus: rawAsset.occupancyStatus,
                  photos: Array.isArray(rawAsset.photosJson)
                      ? (rawAsset.photosJson as PropertyMediaItem[])
                      : [],
                  documents: Array.isArray(rawAsset.documentsJson)
                      ? (rawAsset.documentsJson as PropertyMediaItem[])
                      : [],
                  notes: rawAsset.notes,
              }
            : null;

    // KVKK: Sanitize leases — participants see ONLY rent amount / dates / active status; Admin sees tenant PII & contract PDF
    const leasesView =
        canSeeFullDetails && rawAsset?.leases
            ? rawAsset.leases.map((l) => sanitizeLeaseForViewer(l, admin))
            : [];

    const ledgerView = canSeeFullDetails
        ? (fund.ledgerEntries || []).map((entry) => ({
              id: entry.id,
              direction: entry.direction,
              category: entry.category,
              title: entry.title,
              amount: entry.amount,
              transactionDate: entry.transactionDate.toISOString(),
              fiscalYear: entry.fiscalYear,
              documentUrl: entry.documentUrl,
              relatedPropertyFundId: entry.relatedPropertyFundId,
              relatedPropertyFundLabel: entry.relatedPropertyFundId
                  ? relatedFundMap.get(entry.relatedPropertyFundId) || null
                  : null,
              bankAccountLabel: entry.bankAccount
                  ? `${entry.bankAccount.bankName} — ${entry.bankAccount.accountName}`
                  : null,
              notes: entry.notes,
              createdAt: entry.createdAt.toISOString(),
          }))
        : [];

    const ledgerSummary = computeLedgerSummary(ledgerView, totalApprovedCollected);
    const ledgerYears = Array.from(new Set(ledgerView.map((l) => l.fiscalYear))).sort((a, b) => b - a);

    return {
        isAdmin: admin,
        currentUserId: tenantData.userId,
        tenantName: tenantData.tenantName,
        isCurrentUserParticipant,
        canSeeFullDetails,
        isCurrentUserOnWaitlist,
        fund: {
            id: fund.id,
            code: fund.code,
            title: fund.title,
            description: fund.description,
            status: fund.status,
            occupancyStatus: fund.asset?.occupancyStatus || null,
            isOpenForParticipation: fund.isOpenForParticipation,
            lotAmount: fund.lotAmount,
            targetLotCount: fund.targetLotCount,
            targetAmount: fund.targetAmount,
            targetCollectionDate: fund.targetCollectionDate ? fund.targetCollectionDate.toISOString() : null,
            estimatedPurchaseDate: fund.estimatedPurchaseDate ? fund.estimatedPurchaseDate.toISOString() : null,
            bankAccountId: fund.bankAccountId,
            bankAccount: fund.bankAccount
                ? {
                      id: fund.bankAccount.id,
                      bankName: fund.bankAccount.bankName,
                      accountName: fund.bankAccount.accountName,
                      iban: fund.bankAccount.iban,
                  }
                : null,
            ibanNote: fund.ibanNote,
            allocationRules: fund.allocationRules.map((r) => ({
                id: r.id,
                label: r.label,
                percentage: r.percentage,
                description: r.description,
            })),
        },
        stats: {
            totalCommittedLots,
            totalCommittedAmount,
            totalApprovedCollected,
            uniqueParticipantCount: uniqueParticipantIds.size,
            totalFundedStudentsCount,
            participantColorCounts: {
                whiteInvited: pendingInvitations.length,
                yellowCommitted,
                greenPaid,
            },
            waitlistCount: fund.waitlistEntries.length,
            pendingReceiptCount: pendingReceipts.length,
        },
        participations: canSeeFullDetails ? participationsView : [],
        pendingReceipts: admin ? pendingReceipts : [],
        invitations: invitationsView,
        waitlist: admin
            ? fund.waitlistEntries.map((w) => ({
                  id: w.id,
                  userName: w.user?.fullName || "-",
                  userEmail: w.user?.email || "-",
                  userPhone: w.user?.phoneNumber || "-",
                  note: w.note,
                  status: w.status,
                  createdAt: w.createdAt.toISOString(),
              }))
            : [],
        activeContract: activeContract
            ? {
                  id: activeContract.id,
                  title: activeContract.title,
                  version: activeContract.version,
                  content: activeContract.content,
              }
            : null,
        bankAccounts: bankAccounts.map((b) => ({
            id: b.id,
            bankName: b.bankName,
            accountName: b.accountName,
            iban: b.iban,
        })),
        inviteCandidateUsers,
        // FAZ C payload
        asset: assetView,
        leases: leasesView,
        ledgerEntries: ledgerView,
        ledgerSummary,
        ledgerYears,
        otherPropertyFunds: admin ? tenantOtherFunds : [],
        // FAZ D payload
        periodAllocations: periodAllocationsView,
        availableSeasons: availableSeasons.map((s) => ({
            id: s.id,
            period: s.period,
            defaultFundAmount: s.defaultFundAmount || 5000,
            defaultFundDuration: s.defaultFundDuration || 10,
            isDefault: s.isDefault,
        })),
    };
}

export async function createPropertyFund(input: PropertyFundFormInput) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) {
        return { success: false, error: "Ev Fonları modülü bu kurum için aktif değil." };
    }

    const code = input.code.trim().toUpperCase();
    const title = input.title.trim();
    if (!code || !title) {
        return { success: false, error: "Fon kodu ve fon adı zorunludur." };
    }
    if (!input.lotAmount || input.lotAmount <= 0 || !input.targetLotCount || input.targetLotCount <= 0) {
        return { success: false, error: "Lot tutarı ve hedef lot sayısı sıfırdan büyük olmalıdır." };
    }

    const targetAmount = input.lotAmount * input.targetLotCount;

    try {
        const [created] = await db
            .insert(propertyFunds)
            .values({
                tenantId: tenantData.tenantId,
                code,
                title,
                description: input.description?.trim() || null,
                status: input.status || "planning",
                isOpenForParticipation: input.isOpenForParticipation ?? true,
                lotAmount: input.lotAmount,
                targetLotCount: input.targetLotCount,
                targetAmount,
                targetCollectionDate: input.targetCollectionDate ? new Date(input.targetCollectionDate) : null,
                estimatedPurchaseDate: input.estimatedPurchaseDate ? new Date(input.estimatedPurchaseDate) : null,
                bankAccountId: input.bankAccountId || null,
                ibanNote: input.ibanNote?.trim() || null,
                createdBy: tenantData.userId,
            })
            .returning({ id: propertyFunds.id });

        const validRules = (input.allocationRules || []).filter(
            (r) => r.label.trim() && r.percentage.toString().trim()
        );
        if (validRules.length > 0) {
            await db.insert(propertyFundAllocationRules).values(
                validRules.map((r, idx) => ({
                    propertyFundId: created.id,
                    label: r.label.trim(),
                    percentage: r.percentage.toString().trim(),
                    description: r.description?.trim() || null,
                    displayOrder: idx,
                }))
            );
        }

        revalidatePath("/dashboard/property-funds");
        return { success: true, id: created.id };
    } catch (err: any) {
        console.error("[createPropertyFund] error:", err);
        if (err?.code === "23505") {
            return { success: false, error: `"${code}" kodlu bir Ev Fonu zaten mevcut.` };
        }
        return { success: false, error: "Ev Fonu oluşturulurken bir hata oluştu." };
    }
}

export async function updatePropertyFund(fundId: string, input: PropertyFundFormInput) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) {
        return { success: false, error: "Ev Fonları modülü aktif değil." };
    }

    const code = input.code.trim().toUpperCase();
    const title = input.title.trim();
    if (!code || !title) {
        return { success: false, error: "Fon kodu ve fon adı zorunludur." };
    }

    const targetAmount = input.lotAmount * input.targetLotCount;

    try {
        await db
            .update(propertyFunds)
            .set({
                code,
                title,
                description: input.description?.trim() || null,
                status: input.status,
                isOpenForParticipation: input.isOpenForParticipation,
                lotAmount: input.lotAmount,
                targetLotCount: input.targetLotCount,
                targetAmount,
                targetCollectionDate: input.targetCollectionDate ? new Date(input.targetCollectionDate) : null,
                estimatedPurchaseDate: input.estimatedPurchaseDate ? new Date(input.estimatedPurchaseDate) : null,
                bankAccountId: input.bankAccountId || null,
                ibanNote: input.ibanNote?.trim() || null,
                updatedAt: new Date(),
            })
            .where(
                and(
                    eq(propertyFunds.id, fundId),
                    eq(propertyFunds.tenantId, tenantData.tenantId)
                )
            );

        // Replace allocation rules atomically
        await db
            .delete(propertyFundAllocationRules)
            .where(eq(propertyFundAllocationRules.propertyFundId, fundId));

        const validRules = (input.allocationRules || []).filter(
            (r) => r.label.trim() && r.percentage.toString().trim()
        );
        if (validRules.length > 0) {
            await db.insert(propertyFundAllocationRules).values(
                validRules.map((r, idx) => ({
                    propertyFundId: fundId,
                    label: r.label.trim(),
                    percentage: r.percentage.toString().trim(),
                    description: r.description?.trim() || null,
                    displayOrder: idx,
                }))
            );
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fundId}`);
        return { success: true };
    } catch (err: any) {
        console.error("[updatePropertyFund] error:", err);
        if (err?.code === "23505") {
            return { success: false, error: `"${code}" kodlu başka bir Ev Fonu zaten mevcut.` };
        }
        return { success: false, error: "Ev Fonu güncellenirken bir hata oluştu." };
    }
}

function buildInvitationEmailContent(params: {
    tenantLabel: string;
    inviteeName: string;
    customMessage?: string | null;
    fund: {
        id: string;
        code: string;
        title: string;
        targetAmount: number;
        targetLotCount: number;
        lotAmount: number;
        targetCollectionDate: Date | null;
        estimatedPurchaseDate: Date | null;
    };
}) {
    const { tenantLabel, inviteeName, customMessage, fund } = params;
    const baseUrl = (
        process.env.LIVE_ENV === "true"
            ? "https://burs.fbiadvakfi.org"
            : process.env.NEXT_PUBLIC_APP_URL || "https://burs.fbiadvakfi.org"
    ).replace(/\/+$/, "");
    const loginUrl = `${baseUrl}/login`;
    const registerUrl = `${baseUrl}/register`;
    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
    const fmtDate = (d: Date | null) =>
        d ? new Date(d).toLocaleDateString("tr-TR") : "Belirlenecek";

    const subject = `${tenantLabel} Kalıcı Burs Evi Programına Özel Davet — ${fund.title}`;
    const body = `
        <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 2px solid #1E3A8A;">
                <h2 style="color: #1E3A8A; margin: 0;">${tenantLabel.toUpperCase()}</h2>
                <p style="color: #B45309; font-weight: bold; font-size: 14px; margin: 6px 0 0 0;">
                    Bugünkü Bağışınız ile Hayat Boyu Yardım
                </p>
            </div>

            <p style="color: #1F2937; font-size: 15px;">Sayın <strong>${inviteeName}</strong>,</p>

            <p style="color: #374151; font-size: 14px; line-height: 1.65;">
                ${tenantLabel} olarak öğrencilerimizin eğitim yolculuğunu tek bir dönemle sınırlı kalmayan, yıllar boyu kendi gelirini üreten kalıcı bir yapıya kavuşturmak için
                <strong>Sürdürülebilir Burs Evi Programı</strong>&apos;nı başlatıyoruz.
            </p>

            <p style="color: #374151; font-size: 14px; line-height: 1.65;">
                Vakfımız adına satın alınacak gayrimenkulün kira gelirleriyle her yıl yeni gençlerimizin eğitimine destek olacağımız
                <strong>${fund.title} (${fund.code})</strong> projesinde sizleri de kurucu katılımcılarımız arasında görmekten büyük onur duyarız.
            </p>

            ${
                customMessage?.trim()
                    ? `<div style="background: #EFF6FF; border-left: 4px solid #2563EB; padding: 12px 16px; border-radius: 6px; margin: 16px 0; color: #1E3A8A; font-size: 14px;">${customMessage.trim()}</div>`
                    : ""
            }

            <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; padding: 16px; border-radius: 8px; margin: 20px 0;">
                <table style="width: 100%; font-size: 14px; color: #334155;">
                    <tr>
                        <td style="padding: 6px 0;">Hedef Fon Tutarı:</td>
                        <td style="text-align: right; font-weight: bold;">${formatTL(fund.targetAmount)} (${fund.targetLotCount} Lot)</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0;">1 Lot Katılım Tutarı:</td>
                        <td style="text-align: right; font-weight: bold;">${formatTL(fund.lotAmount)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0;">Hedeflenen Para Toplama Tarihi:</td>
                        <td style="text-align: right; font-weight: bold;">${fmtDate(fund.targetCollectionDate)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0;">Tahmini Ev Alım Tarihi:</td>
                        <td style="text-align: right; font-weight: bold;">${fmtDate(fund.estimatedPurchaseDate)}</td>
                    </tr>
                </table>
            </div>

            <p style="color: #374151; font-size: 14px; line-height: 1.65;">
                Dilerseniz kendi adınıza, dilerseniz bir sevdiğinizin anısına 1 veya daha fazla lot ile bu kalıcı esere ortak olabilirsiniz.
                Katılım detaylarını incelemek, görünürlük tercihlerinizi belirlemek ve katılım sözleşmesini onaylamak için aşağıdaki bağlantılardan portala erişebilirsiniz:
            </p>

            <div style="text-align: center; margin: 24px 0;">
                <a href="${loginUrl}" style="display: inline-block; background-color: #1E3A8A; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 22px; border-radius: 8px; font-size: 14px; margin: 6px;">
                    Daha Önce Girdiyseniz: Giriş Yap
                </a>
                <a href="${registerUrl}" style="display: inline-block; background-color: #059669; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 22px; border-radius: 8px; font-size: 14px; margin: 6px;">
                    İlk Defa Giriyorsanız: Kayıt Ol
                </a>
            </div>

            <p style="color: #64748B; font-size: 12px; text-align: center; margin-top: -8px;">
                Giriş yaptıktan sonra sol menüdeki <strong>Burs Fonları → Ev Fonları</strong> ekranından projeye katılabilirsiniz.
            </p>

            <p style="color: #374151; font-size: 14px; margin-top: 24px; line-height: 1.6;">
                <strong>&ldquo;Bugünkü Bağışınız ile Hayat Boyu Yardım&rdquo;</strong> — Geleceğimiz olan gençler adına kıymetli destekleriniz için sonsuz teşekkür ederiz.
                <br /><br />
                <strong>${tenantLabel} Yönetimi</strong>
            </p>
        </div>
    `;
    return { subject, body };
}

export async function inviteToPropertyFund(input: {
    propertyFundId: string;
    invitationId?: string | null;
    invitedUserId?: string | null;
    inviteeName: string;
    inviteeEmail: string;
    inviteePhone?: string | null;
    customMessage?: string | null;
    sendEmailNow?: boolean;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) {
        return { success: false, error: "Ev Fonları modülü aktif değil." };
    }

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, input.propertyFundId),
            eq(propertyFunds.tenantId, tenantData.tenantId)
        ),
    });
    if (!fund) {
        return { success: false, error: "Ev Fonu bulunamadı." };
    }

    const email = input.inviteeEmail.trim().toLowerCase();
    const name = input.inviteeName.trim();
    if (!name || !email) {
        return { success: false, error: "Davet edilen kişinin adı ve e-posta adresi zorunludur." };
    }

    // Match existing user if invitedUserId not explicitly provided
    let resolvedUserId = input.invitedUserId || null;
    if (!resolvedUserId) {
        const existingUser = await db.query.users.findFirst({
            where: eq(users.email, email),
        });
        if (existingUser) resolvedUserId = existingUser.id;
    }

    const sendEmailNow = input.sendEmailNow ?? true;

    try {
        let savedInvitationId = input.invitationId || "";

        if (input.invitationId) {
            await db
                .update(propertyFundInvitations)
                .set({
                    invitedUserId: resolvedUserId,
                    inviteeName: name,
                    inviteeEmail: email,
                    inviteePhone: input.inviteePhone?.trim() || null,
                    customMessage: input.customMessage?.trim() || null,
                })
                .where(
                    and(
                        eq(propertyFundInvitations.id, input.invitationId),
                        eq(propertyFundInvitations.tenantId, tenantData.tenantId)
                    )
                );
            savedInvitationId = input.invitationId;
        } else {
            const [created] = await db
                .insert(propertyFundInvitations)
                .values({
                    tenantId: tenantData.tenantId,
                    propertyFundId: fund.id,
                    invitedUserId: resolvedUserId,
                    inviteeName: name,
                    inviteeEmail: email,
                    inviteePhone: input.inviteePhone?.trim() || null,
                    invitedBy: tenantData.userId,
                    status: "pending",
                    customMessage: input.customMessage?.trim() || null,
                })
                .returning({ id: propertyFundInvitations.id });
            savedInvitationId = created?.id || "";

            // In-app notification if user is registered (only on new invite creation)
            if (resolvedUserId) {
                await db.insert(notifications).values({
                    tenantId: tenantData.tenantId,
                    userId: resolvedUserId,
                    type: "system",
                    title: `Ev Fonu Daveti: ${fund.title}`,
                    body: `Bugünkü Bağışınız ile Hayat Boyu Yardım — ${fund.title} (${fund.code}) projesine davet edildiniz. Detayları inceleyip sözleşme onaylayarak katılabilirsiniz.`,
                    actionUrl: `/dashboard/property-funds/${fund.id}`,
                });
            }
        }

        if (sendEmailNow) {
            const tenantLabel = tenantData.tenantName || "FBİAD Vakfı";
            const { subject, body } = buildInvitationEmailContent({
                tenantLabel,
                inviteeName: name,
                customMessage: input.customMessage,
                fund,
            });
            await sendEmail({
                code: EMAIL_CODES.DAVET,
                sentTo: email,
                subject,
                body,
                screen: "property-funds/invite",
            });
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fund.id}`);
        return { success: true, invitationId: savedInvitationId };
    } catch (err: any) {
        console.error("[inviteToPropertyFund] error:", err);
        return { success: false, error: "Davet kaydedilirken bir hata oluştu." };
    }
}

export async function sendPropertyFundInvitationEmail(invitationId: string) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) {
        return { success: false, error: "Ev Fonları modülü aktif değil." };
    }

    const invitation = await db.query.propertyFundInvitations.findFirst({
        where: and(
            eq(propertyFundInvitations.id, invitationId),
            eq(propertyFundInvitations.tenantId, tenantData.tenantId)
        ),
        with: {
            propertyFund: true,
        },
    });

    if (!invitation || !invitation.propertyFund) {
        return { success: false, error: "Kayıtlı davet bulunamadı." };
    }

    const email = invitation.inviteeEmail?.trim().toLowerCase();
    if (!email) {
        return { success: false, error: "Davet kaydında geçerli bir e-posta adresi bulunamadı." };
    }

    const tenantLabel = tenantData.tenantName || "FBİAD Vakfı";
    const { subject, body } = buildInvitationEmailContent({
        tenantLabel,
        inviteeName: invitation.inviteeName,
        customMessage: invitation.customMessage,
        fund: invitation.propertyFund,
    });

    const res = await sendEmail({
        code: EMAIL_CODES.DAVET,
        sentTo: email,
        subject,
        body,
        screen: "property-funds/invite",
    });

    if (!res.success) {
        return { success: false, error: res.error || "Davet e-postası gönderilemedi." };
    }

    await db
        .update(propertyFundInvitations)
        .set({ sentAt: new Date() })
        .where(eq(propertyFundInvitations.id, invitation.id));

    revalidatePath(`/dashboard/property-funds/${invitation.propertyFundId}`);
    return { success: true };
}

export async function joinPropertyFund(input: {
    propertyFundId: string;
    lotCount: number;
    onBehalfOf: boolean;
    onBehalfOfName?: string | null;
    onBehalfOfNote?: string | null;
    nameVisibility: "full" | "initials";
    amountVisibility: "visible" | "hidden";
    acceptedContract: boolean;
}) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) {
        return { success: false, error: "Oturum bulunamadı." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) {
        return { success: false, error: "Ev Fonları modülü aktif değil." };
    }

    if (!input.acceptedContract) {
        return { success: false, error: "Katılım için Ev Fonu Katılım Sözleşmesini onaylamanız zorunludur." };
    }

    const lotCount = Math.floor(Number(input.lotCount));
    if (!lotCount || lotCount < 1) {
        return { success: false, error: "En az 1 lot seçmelisiniz." };
    }

    if (input.onBehalfOf && !input.onBehalfOfName?.trim()) {
        return { success: false, error: "Başkasının adına katılım için Ad Soyad girmelisiniz." };
    }

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, input.propertyFundId),
            eq(propertyFunds.tenantId, tenantData.tenantId),
            eq(propertyFunds.isActive, true)
        ),
    });

    if (!fund) {
        return { success: false, error: "Ev Fonu bulunamadı." };
    }

    if (!fund.isOpenForParticipation) {
        return { success: false, error: "Bu Ev Fonu şu an yeni katılıma kapalıdır." };
    }

    const activeContract = await db.query.contracts.findFirst({
        where: and(
            eq(contracts.type, "PROPERTY_FUND_AGREEMENT"),
            eq(contracts.isActive, true)
        ),
        orderBy: [desc(contracts.createdAt)],
    });

    if (!activeContract) {
        return {
            success: false,
            error: "Sistemde aktif bir Ev Fonu Katılım Sözleşmesi tanımlı değil. Lütfen yönetici ile iletişime geçiniz.",
        };
    }

    const committedAmount = lotCount * fund.lotAmount;

    try {
        const [participation] = await db
            .insert(propertyFundParticipations)
            .values({
                tenantId: tenantData.tenantId,
                propertyFundId: fund.id,
                userId: tenantData.userId,
                lotCount,
                unitLotAmount: fund.lotAmount,
                committedAmount,
                onBehalfOfName: input.onBehalfOf ? input.onBehalfOfName!.trim() : null,
                onBehalfOfNote: input.onBehalfOf ? input.onBehalfOfNote?.trim() || null : null,
                nameVisibility: input.nameVisibility,
                amountVisibility: input.amountVisibility,
                contractId: activeContract.id,
                contractVersion: activeContract.version,
                contractAcceptedAt: new Date(),
                status: "committed",
            })
            .returning({ id: propertyFundParticipations.id });

        // Log initial privacy choices
        await db.insert(propertyFundPrivacyLogs).values({
            participationId: participation.id,
            userId: tenantData.userId,
            nameVisibility: input.nameVisibility,
            amountVisibility: input.amountVisibility,
            note: `İlk lot katılımı (${lotCount} Lot, Sözleşme v${activeContract.version})`,
        });

        // Mark any pending invitation for this user as accepted
        await db
            .update(propertyFundInvitations)
            .set({ status: "accepted", acceptedAt: new Date(), invitedUserId: tenantData.userId })
            .where(
                and(
                    eq(propertyFundInvitations.propertyFundId, fund.id),
                    eq(propertyFundInvitations.status, "pending"),
                    eq(propertyFundInvitations.invitedUserId, tenantData.userId)
                )
            );

        const currentUserRow = await db.query.users.findFirst({
            where: eq(users.id, tenantData.userId),
            columns: { email: true },
        });
        const currentUserEmail = currentUserRow?.email?.toLowerCase() || null;
        if (currentUserEmail) {
            await db
                .update(propertyFundInvitations)
                .set({ status: "accepted", acceptedAt: new Date(), invitedUserId: tenantData.userId })
                .where(
                    and(
                        eq(propertyFundInvitations.propertyFundId, fund.id),
                        eq(propertyFundInvitations.status, "pending"),
                        eq(propertyFundInvitations.inviteeEmail, currentUserEmail)
                    )
                );
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fund.id}`);
        return { success: true, participationId: participation.id };
    } catch (err: any) {
        console.error("[joinPropertyFund] error:", err);
        return { success: false, error: "Katılım kaydı oluşturulurken bir hata oluştu." };
    }
}

export async function updateParticipationPrivacy(input: {
    participationId: string;
    nameVisibility: "full" | "initials";
    amountVisibility: "visible" | "hidden";
}) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return { success: false, error: "Oturum bulunamadı." };

    const part = await db.query.propertyFundParticipations.findFirst({
        where: and(
            eq(propertyFundParticipations.id, input.participationId),
            eq(propertyFundParticipations.tenantId, tenantData.tenantId)
        ),
    });

    if (!part) return { success: false, error: "Katılım kaydı bulunamadı." };
    if (part.userId !== tenantData.userId && !isAdminUser(tenantData)) {
        return { success: false, error: "Bu kaydı güncelleme yetkiniz yok." };
    }

    try {
        await db
            .update(propertyFundParticipations)
            .set({
                nameVisibility: input.nameVisibility,
                amountVisibility: input.amountVisibility,
                updatedAt: new Date(),
            })
            .where(eq(propertyFundParticipations.id, part.id));

        await db.insert(propertyFundPrivacyLogs).values({
            participationId: part.id,
            userId: tenantData.userId,
            nameVisibility: input.nameVisibility,
            amountVisibility: input.amountVisibility,
            note: "Kullanıcı tarafından görünürlük tercihi güncellendi",
        });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${part.propertyFundId}`);
        return { success: true };
    } catch (err) {
        console.error("[updateParticipationPrivacy] error:", err);
        return { success: false, error: "Tercihler güncellenemedi." };
    }
}

export async function submitPropertyFundWaitlist(propertyFundId: string, note?: string) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return { success: false, error: "Oturum bulunamadı." };

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    try {
        const existing = await db.query.propertyFundWaitlist.findFirst({
            where: and(
                eq(propertyFundWaitlist.sourcePropertyFundId, propertyFundId),
                eq(propertyFundWaitlist.userId, tenantData.userId)
            ),
        });

        if (existing) {
            return { success: true, alreadyExists: true };
        }

        await db.insert(propertyFundWaitlist).values({
            tenantId: tenantData.tenantId,
            sourcePropertyFundId: propertyFundId,
            userId: tenantData.userId,
            note: note?.trim() || null,
            status: "waiting",
        });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${propertyFundId}`);
        return { success: true, alreadyExists: false };
    } catch (err) {
        console.error("[submitPropertyFundWaitlist] error:", err);
        return { success: false, error: "Talep kaydedilirken hata oluştu." };
    }
}

// ============================================================
// FAZ B: 1-to-N Dekont, Admin Onay/Ret, Doğrudan Tahsilat & Hatırlatmalar
// ============================================================

async function recalculateParticipationStatus(participationId: string, committedAmount: number) {
    const approvedPayments = await db.query.propertyFundPayments.findMany({
        where: and(
            eq(propertyFundPayments.participationId, participationId),
            eq(propertyFundPayments.status, "approved")
        ),
        columns: { amount: true },
    });

    const approvedSum = approvedPayments.reduce((acc, row) => acc + (row.amount || 0), 0);
    const newStatus = computeParticipationStatus(approvedSum, committedAmount);

    await db
        .update(propertyFundParticipations)
        .set({
            status: newStatus,
            updatedAt: new Date(),
        })
        .where(eq(propertyFundParticipations.id, participationId));

    return { approvedSum, newStatus };
}

export async function submitPropertyFundReceipt(input: {
    participationId: string;
    amount: number;
    paymentDate?: string | null;
    receiptUrl?: string | null;
    notes?: string | null;
}) {
    const tenantData = await getCurrentTenant();
    if (!tenantData) return { success: false, error: "Oturum bulunamadı." };

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const amount = Math.round(Number(input.amount));
    if (!amount || amount <= 0) {
        return { success: false, error: "Dekont tutarı sıfırdan büyük olmalıdır." };
    }

    const part = await db.query.propertyFundParticipations.findFirst({
        where: and(
            eq(propertyFundParticipations.id, input.participationId),
            eq(propertyFundParticipations.tenantId, tenantData.tenantId)
        ),
    });

    if (!part) {
        return { success: false, error: "Katılım kaydı bulunamadı." };
    }

    const admin = isAdminUser(tenantData);
    if (part.userId !== tenantData.userId && !admin) {
        return { success: false, error: "Sadece kendi katılım kaydınız için dekont yükleyebilirsiniz." };
    }

    try {
        const [inserted] = await db
            .insert(propertyFundPayments)
            .values({
                tenantId: tenantData.tenantId,
                propertyFundId: part.propertyFundId,
                participationId: part.id,
                userId: part.userId,
                amount,
                paymentDate: input.paymentDate ? new Date(input.paymentDate) : new Date(),
                receiptUrl: input.receiptUrl?.trim() || null,
                notes: input.notes?.trim() || null,
                status: "pending_approval",
                submittedBy: tenantData.userId,
            })
            .returning({ id: propertyFundPayments.id });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${part.propertyFundId}`);
        return { success: true, id: inserted.id };
    } catch (err) {
        console.error("[submitPropertyFundReceipt] error:", err);
        return { success: false, error: "Dekont kaydedilirken bir hata oluştu." };
    }
}

export async function recordPropertyFundPaymentByAdmin(input: {
    participationId: string;
    amount: number;
    paymentDate?: string | null;
    receiptUrl?: string | null;
    notes?: string | null;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const amount = Math.round(Number(input.amount));
    if (!amount || amount <= 0) {
        return { success: false, error: "Tahsilat tutarı sıfırdan büyük olmalıdır." };
    }

    const part = await db.query.propertyFundParticipations.findFirst({
        where: and(
            eq(propertyFundParticipations.id, input.participationId),
            eq(propertyFundParticipations.tenantId, tenantData.tenantId)
        ),
        with: {
            propertyFund: { columns: { id: true, title: true, code: true } },
        },
    });

    if (!part) {
        return { success: false, error: "Katılım kaydı bulunamadı." };
    }

    try {
        const now = new Date();
        const [inserted] = await db
            .insert(propertyFundPayments)
            .values({
                tenantId: tenantData.tenantId,
                propertyFundId: part.propertyFundId,
                participationId: part.id,
                userId: part.userId,
                amount,
                paymentDate: input.paymentDate ? new Date(input.paymentDate) : now,
                receiptUrl: input.receiptUrl?.trim() || null,
                notes: input.notes?.trim() || "Yönetici tarafından banka hareketinden işlendi",
                status: "approved",
                submittedBy: tenantData.userId,
                approvedBy: tenantData.userId,
                approvedAt: now,
            })
            .returning({ id: propertyFundPayments.id });

        const { approvedSum, newStatus } = await recalculateParticipationStatus(
            part.id,
            part.committedAmount
        );

        const formatTL = (v: number) =>
            new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
        const fundTitle = part.propertyFund?.title || "Ev Fonu";

        await db.insert(notifications).values({
            tenantId: tenantData.tenantId,
            userId: part.userId,
            type: "system",
            title:
                newStatus === "paid"
                    ? `Ev Fonu Ödemeniz Tamamlandı: ${fundTitle}`
                    : `Ev Fonu Tahsilatı İşlendi: ${fundTitle}`,
            body:
                newStatus === "paid"
                    ? `${formatTL(amount)} tutarındaki ödemeniz onaylandı. Taahhüt tutarınızın tamamı ödenmiştir — Bugünkü Bağışınız ile Hayat Boyu Yardım!`
                    : `${formatTL(amount)} tutarındaki ödemeniz ${fundTitle} katılımınıza işlenmiştir. Toplam onaylı ödemeniz: ${formatTL(approvedSum)}.`,
            actionUrl: `/dashboard/property-funds/${part.propertyFundId}`,
        });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${part.propertyFundId}`);
        return { success: true, id: inserted.id, approvedSum, newStatus };
    } catch (err) {
        console.error("[recordPropertyFundPaymentByAdmin] error:", err);
        return { success: false, error: "Tahsilat kaydedilirken bir hata oluştu." };
    }
}

export async function reviewPropertyFundPayment(input: {
    paymentId: string;
    decision: "approve" | "reject";
    rejectionReason?: string | null;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const payment = await db.query.propertyFundPayments.findFirst({
        where: and(
            eq(propertyFundPayments.id, input.paymentId),
            eq(propertyFundPayments.tenantId, tenantData.tenantId)
        ),
        with: {
            participation: true,
            propertyFund: { columns: { id: true, title: true, code: true } },
        },
    });

    if (!payment || !payment.participation) {
        return { success: false, error: "Ödeme / dekont kaydı bulunamadı." };
    }

    if (payment.status !== "pending_approval") {
        return { success: false, error: "Bu dekont kaydı daha önce işleme alınmış." };
    }

    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
    const fundTitle = payment.propertyFund?.title || "Ev Fonu";

    try {
        const now = new Date();

        if (input.decision === "approve") {
            await db
                .update(propertyFundPayments)
                .set({
                    status: "approved",
                    approvedBy: tenantData.userId,
                    approvedAt: now,
                    rejectionReason: null,
                })
                .where(eq(propertyFundPayments.id, payment.id));

            const { approvedSum, newStatus } = await recalculateParticipationStatus(
                payment.participationId,
                payment.participation.committedAmount
            );

            await db.insert(notifications).values({
                tenantId: tenantData.tenantId,
                userId: payment.userId,
                type: "system",
                title:
                    newStatus === "paid"
                        ? `Dekontunuz Onaylandı — Ödeme Tamamlandı!`
                        : `Ev Fonu Dekontunuz Onaylandı`,
                body:
                    newStatus === "paid"
                        ? `${fundTitle} için yüklediğiniz ${formatTL(payment.amount)} tutarındaki dekont onaylandı. Taahhüdünüzün tamamı tamamlanmıştır.`
                        : `${fundTitle} için yüklediğiniz ${formatTL(payment.amount)} tutarındaki dekont onaylandı. Toplam onaylı ödemeniz: ${formatTL(approvedSum)}.`,
                actionUrl: `/dashboard/property-funds/${payment.propertyFundId}`,
            });

            revalidatePath("/dashboard/property-funds");
            revalidatePath(`/dashboard/property-funds/${payment.propertyFundId}`);
            return { success: true, status: "approved" as const, approvedSum, newStatus };
        } else {
            const reason =
                input.rejectionReason?.trim() ||
                "Dekont bilgisi vakıf banka hareketleriyle eşleştirilemedi. Lütfen kontrol edip tekrar yükleyiniz.";

            await db
                .update(propertyFundPayments)
                .set({
                    status: "rejected",
                    approvedBy: tenantData.userId,
                    approvedAt: now,
                    rejectionReason: reason,
                })
                .where(eq(propertyFundPayments.id, payment.id));

            await db.insert(notifications).values({
                tenantId: tenantData.tenantId,
                userId: payment.userId,
                type: "system",
                title: `Ev Fonu Dekontunuz Reddedildi`,
                body: `${fundTitle} için yüklediğiniz ${formatTL(payment.amount)} tutarındaki dekont onaylanamadı. Gerekçe: ${reason}`,
                actionUrl: `/dashboard/property-funds/${payment.propertyFundId}`,
            });

            revalidatePath("/dashboard/property-funds");
            revalidatePath(`/dashboard/property-funds/${payment.propertyFundId}`);
            return { success: true, status: "rejected" as const };
        }
    } catch (err) {
        console.error("[reviewPropertyFundPayment] error:", err);
        return { success: false, error: "Dekont incelenirken bir hata oluştu." };
    }
}

export async function sendPropertyFundReminderEmail(participationId: string) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const part = await db.query.propertyFundParticipations.findFirst({
        where: and(
            eq(propertyFundParticipations.id, participationId),
            eq(propertyFundParticipations.tenantId, tenantData.tenantId)
        ),
        with: {
            user: { columns: { id: true, fullName: true, email: true } },
            payments: true,
            propertyFund: {
                with: {
                    bankAccount: true,
                },
            },
        },
    });

    if (!part || !part.propertyFund) {
        return { success: false, error: "Katılım kaydı bulunamadı." };
    }

    const recipientEmail = part.user?.email?.trim();
    if (!recipientEmail) {
        return { success: false, error: "Bu katılımcının kayıtlı e-posta adresi bulunmamaktadır." };
    }

    const approvedPaid = part.payments
        .filter((p) => p.status === "approved")
        .reduce((acc, p) => acc + (p.amount || 0), 0);
    const remaining = Math.max(0, part.committedAmount - approvedPaid);

    if (remaining <= 0) {
        return { success: false, error: "Bu katılımcının kalan ödeme bakiyesi bulunmamaktadır." };
    }

    const fund = part.propertyFund;
    const tenantLabel = tenantData.tenantName || "FBİAD Vakfı";
    const fullName = part.user?.fullName || "Değerli Katılımcımız";
    const formatTL = (v: number) =>
        new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 }).format(v) + " ₺";
    const baseUrl =
        process.env.LIVE_ENV === "true"
            ? "https://burs.fbiadvakfi.org"
            : process.env.NEXT_PUBLIC_APP_URL || "https://burs.fbiadvakfi.org";
    const fundUrl = `${baseUrl}/dashboard/property-funds/${fund.id}`;

    const bankSection = fund.bankAccount?.iban
        ? `
            <div style="background-color: #EFF6FF; border: 1px solid #BFDBFE; padding: 16px; border-radius: 8px; margin: 18px 0;">
                <div style="font-size: 13px; font-weight: bold; color: #1E3A8A; margin-bottom: 8px;">
                    Fona Özel Banka Hesabı (EFT / Havale)
                </div>
                <div style="font-size: 14px; color: #1E293B; font-weight: bold;">
                    ${fund.bankAccount.bankName} — ${fund.bankAccount.accountName}
                </div>
                <div style="font-family: monospace; font-size: 15px; font-weight: bold; color: #1D4ED8; background: #ffffff; padding: 8px 12px; border-radius: 6px; border: 1px solid #DBEAFE; margin-top: 8px;">
                    ${fund.bankAccount.iban}
                </div>
                ${
                    fund.ibanNote
                        ? `<p style="font-size: 12px; color: #1E40AF; margin: 8px 0 0 0;">${fund.ibanNote}</p>`
                        : ""
                }
            </div>
        `
        : "";

    const subject = `${tenantLabel} — ${fund.title} (${fund.code}) Katılım Ödeme Hatırlatması`;
    const body = `
        <div style="font-family: Arial, sans-serif; max-width: 620px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #ffffff;">
            <div style="text-align: center; margin-bottom: 20px; padding-bottom: 16px; border-bottom: 2px solid #1E3A8A;">
                <h2 style="color: #1E3A8A; margin: 0;">${tenantLabel.toUpperCase()}</h2>
                <p style="color: #B45309; font-weight: bold; font-size: 14px; margin: 6px 0 0 0;">
                    Bugünkü Bağışınız ile Hayat Boyu Yardım
                </p>
            </div>

            <p style="color: #1F2937; font-size: 15px;">Sayın <strong>${fullName}</strong>,</p>

            <p style="color: #374151; font-size: 14px; line-height: 1.65;">
                <strong>${fund.title} (${fund.code})</strong> Kalıcı Burs Evi programına <strong>${part.lotCount} Lot</strong> ile katılarak öğrencilerimizin geleceğine verdiğiniz kıymetli destek için sonsuz teşekkür ederiz.
            </p>

            <div style="background-color: #F8FAFC; border: 1px solid #E2E8F0; padding: 16px; border-radius: 8px; margin: 18px 0;">
                <table style="width: 100%; font-size: 14px; color: #334155;">
                    <tr>
                        <td style="padding: 6px 0;">Toplam Taahhüt (${part.lotCount} Lot):</td>
                        <td style="text-align: right; font-weight: bold;">${formatTL(part.committedAmount)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 6px 0;">Onaylı Ödemeniz:</td>
                        <td style="text-align: right; font-weight: bold; color: #047857;">${formatTL(approvedPaid)}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px 0 4px 0; border-top: 1px solid #CBD5E1; font-weight: bold;">Kalan Bakiye:</td>
                        <td style="text-align: right; padding-top: 8px; border-top: 1px solid #CBD5E1; font-weight: bold; color: #B45309; font-size: 16px;">${formatTL(remaining)}</td>
                    </tr>
                </table>
            </div>

            ${bankSection}

            <p style="color: #374151; font-size: 14px; line-height: 1.65;">
                Ödemenizi tek seferde veya taksitler halinde gerçekleştirebilir, EFT/Havale dekontunuzu aşağıdaki bağlantı üzerinden kolayca yükleyebilirsiniz:
            </p>

            <div style="text-align: center; margin: 24px 0;">
                <a href="${fundUrl}" style="display: inline-block; background-color: #1E3A8A; color: #ffffff; text-decoration: none; font-weight: bold; padding: 12px 24px; border-radius: 8px; font-size: 14px;">
                    Ev Fonu Detayına Git &amp; Dekont Yükle
                </a>
            </div>

            <p style="color: #374151; font-size: 14px; margin-top: 20px; line-height: 1.6;">
                <strong>&ldquo;Bugünkü Bağışınız ile Hayat Boyu Yardım&rdquo;</strong> — Geleceğimiz olan gençler adına kıymetli destekleriniz için teşekkür ederiz.
                <br /><br />
                <strong>${tenantLabel} Yönetimi</strong>
            </p>
        </div>
    `;

    const res = await sendEmail({
        code: EMAIL_CODES.BILDIRIM,
        sentTo: recipientEmail,
        subject,
        body,
        screen: "property-funds/reminder",
    });

    if (!res.success) {
        return { success: false, error: res.error || "Hatırlatma e-postası gönderilemedi." };
    }

    return { success: true };
}

// ============================================================
// FAZ C: 1:1 Ev Kaydı, KVKK Kira/Kiracı, Yıl Yıl Defter & Fon Transferi
// ============================================================

export interface UpsertPropertyAssetInput {
    propertyFundId: string;
    city?: string | null;
    district?: string | null;
    neighborhood?: string | null;
    fullAddress?: string | null;
    areaSqm?: number | null;
    roomCount?: string | null;
    floorInfo?: string | null;
    buildingAge?: string | null;
    purchaseDate?: string | null;
    purchasePrice?: number;
    occupancyStatus?: "vacant" | "rented";
    photos?: PropertyMediaItem[];
    documents?: PropertyMediaItem[];
    notes?: string | null;
    markAsPurchased?: boolean;
}

export async function upsertPropertyAsset(input: UpsertPropertyAssetInput) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, input.propertyFundId),
            eq(propertyFunds.tenantId, tenantData.tenantId),
            eq(propertyFunds.isActive, true)
        ),
        with: { asset: true },
    });

    if (!fund) {
        return { success: false, error: "Ev Fonu bulunamadı." };
    }

    const sanitizedPhotos = (input.photos || [])
        .filter((p) => p && typeof p.url === "string" && p.url.trim())
        .map((p) => ({
            url: p.url.trim(),
            name: (p.name || "Fotoğraf").trim(),
            uploadedAt: p.uploadedAt || new Date().toISOString(),
        }));

    const sanitizedDocs = (input.documents || [])
        .filter((d) => d && typeof d.url === "string" && d.url.trim())
        .map((d) => ({
            url: d.url.trim(),
            name: (d.name || "Belge").trim(),
            uploadedAt: d.uploadedAt || new Date().toISOString(),
        }));

    const payload = {
        city: input.city?.trim() || null,
        district: input.district?.trim() || null,
        neighborhood: input.neighborhood?.trim() || null,
        fullAddress: input.fullAddress?.trim() || null,
        areaSqm: input.areaSqm ? Math.max(1, Math.round(Number(input.areaSqm))) : null,
        roomCount: input.roomCount?.trim() || null,
        floorInfo: input.floorInfo?.trim() || null,
        buildingAge: input.buildingAge?.trim() || null,
        purchaseDate: input.purchaseDate ? new Date(input.purchaseDate) : null,
        purchasePrice: Math.max(0, Math.round(Number(input.purchasePrice) || 0)),
        occupancyStatus: input.occupancyStatus || fund.asset?.occupancyStatus || "vacant",
        photosJson: sanitizedPhotos,
        documentsJson: sanitizedDocs,
        notes: input.notes?.trim() || null,
        updatedAt: new Date(),
    };

    try {
        let assetId = fund.asset?.id;
        if (fund.asset) {
            await db
                .update(propertyAssets)
                .set(payload)
                .where(eq(propertyAssets.id, fund.asset.id));
        } else {
            const [created] = await db
                .insert(propertyAssets)
                .values({
                    tenantId: tenantData.tenantId,
                    propertyFundId: fund.id,
                    ...payload,
                })
                .returning({ id: propertyAssets.id });
            assetId = created.id;
        }

        if (
            input.markAsPurchased &&
            (fund.status === "planning" || fund.status === "searching")
        ) {
            await db
                .update(propertyFunds)
                .set({ status: "purchased", updatedAt: new Date() })
                .where(eq(propertyFunds.id, fund.id));
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fund.id}`);
        return { success: true, assetId };
    } catch (err) {
        console.error("[upsertPropertyAsset] error:", err);
        return { success: false, error: "Ev bilgileri kaydedilirken bir hata oluştu." };
    }
}

export async function updatePropertyOccupancyStatus(
    propertyFundId: string,
    occupancyStatus: "vacant" | "rented"
) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const asset = await db.query.propertyAssets.findFirst({
        where: and(
            eq(propertyAssets.propertyFundId, propertyFundId),
            eq(propertyAssets.tenantId, tenantData.tenantId)
        ),
    });

    if (!asset) {
        return { success: false, error: "Bu fona bağlı ev kaydı bulunamadı." };
    }

    try {
        await db
            .update(propertyAssets)
            .set({ occupancyStatus, updatedAt: new Date() })
            .where(eq(propertyAssets.id, asset.id));

        // Kiracı ayrıldığında mevcut aktif kontratları pasif yap; fon statüsü Mavi (active) kalmaya devam eder!
        if (occupancyStatus === "vacant") {
            await db
                .update(propertyLeases)
                .set({ isCurrent: false })
                .where(
                    and(
                        eq(propertyLeases.propertyAssetId, asset.id),
                        eq(propertyLeases.isCurrent, true)
                    )
                );
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${propertyFundId}`);
        return { success: true };
    } catch (err) {
        console.error("[updatePropertyOccupancyStatus] error:", err);
        return { success: false, error: "Doluluk durumu güncellenemedi." };
    }
}

export interface UpsertPropertyLeaseInput {
    propertyFundId: string;
    leaseId?: string | null;
    tenantFullName: string;
    tenantTc?: string | null;
    tenantPhone?: string | null;
    tenantEmail?: string | null;
    monthlyRent: number;
    depositAmount?: number;
    startDate: string;
    endDate?: string | null;
    contractFileUrl?: string | null;
    isCurrent?: boolean;
    notes?: string | null;
    activateFundStatus?: boolean;
}

export async function upsertPropertyLease(input: UpsertPropertyLeaseInput) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const tenantName = input.tenantFullName?.trim();
    if (!tenantName) {
        return { success: false, error: "Kiracı ad soyad bilgisi zorunludur." };
    }

    const monthlyRent = Math.round(Number(input.monthlyRent));
    if (!monthlyRent || monthlyRent <= 0) {
        return { success: false, error: "Aylık kira tutarı sıfırdan büyük olmalıdır." };
    }

    if (!input.startDate) {
        return { success: false, error: "Kontrat başlangıç tarihi zorunludur." };
    }

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, input.propertyFundId),
            eq(propertyFunds.tenantId, tenantData.tenantId)
        ),
        with: { asset: true },
    });

    if (!fund || !fund.asset) {
        return {
            success: false,
            error: "Kira kontratı eklemeden önce bu fon için 1:1 Ev Bilgilerini kaydetmelisiniz.",
        };
    }

    const isCurrent = input.isCurrent ?? true;

    try {
        if (isCurrent) {
            await db
                .update(propertyLeases)
                .set({ isCurrent: false })
                .where(
                    and(
                        eq(propertyLeases.propertyAssetId, fund.asset.id),
                        eq(propertyLeases.isCurrent, true)
                    )
                );
        }

        const leasePayload = {
            tenantFullName: tenantName,
            tenantTc: input.tenantTc?.trim() || null,
            tenantPhone: input.tenantPhone?.trim() || null,
            tenantEmail: input.tenantEmail?.trim() || null,
            monthlyRent,
            depositAmount: Math.max(0, Math.round(Number(input.depositAmount) || 0)),
            startDate: new Date(input.startDate),
            endDate: input.endDate ? new Date(input.endDate) : null,
            contractFileUrl: input.contractFileUrl?.trim() || null,
            isCurrent,
            notes: input.notes?.trim() || null,
        };

        let savedId = input.leaseId || undefined;
        if (input.leaseId) {
            await db
                .update(propertyLeases)
                .set(leasePayload)
                .where(
                    and(
                        eq(propertyLeases.id, input.leaseId),
                        eq(propertyLeases.tenantId, tenantData.tenantId)
                    )
                );
        } else {
            const [created] = await db
                .insert(propertyLeases)
                .values({
                    tenantId: tenantData.tenantId,
                    propertyAssetId: fund.asset.id,
                    ...leasePayload,
                })
                .returning({ id: propertyLeases.id });
            savedId = created.id;
        }

        if (isCurrent) {
            await db
                .update(propertyAssets)
                .set({ occupancyStatus: "rented", updatedAt: new Date() })
                .where(eq(propertyAssets.id, fund.asset.id));

            if (input.activateFundStatus && fund.status !== "active") {
                await db
                    .update(propertyFunds)
                    .set({ status: "active", updatedAt: new Date() })
                    .where(eq(propertyFunds.id, fund.id));
            }
        }

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fund.id}`);
        return { success: true, id: savedId };
    } catch (err) {
        console.error("[upsertPropertyLease] error:", err);
        return { success: false, error: "Kira kontratı kaydedilirken bir hata oluştu." };
    }
}

export async function addPropertyFundLedgerEntry(input: {
    propertyFundId: string;
    direction: "income" | "expense";
    category: string;
    title: string;
    amount: number;
    transactionDate: string;
    fiscalYear?: number;
    bankAccountId?: string | null;
    documentUrl?: string | null;
    notes?: string | null;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const title = input.title?.trim();
    if (!title) {
        return { success: false, error: "Hareket açıklaması (başlık) zorunludur." };
    }

    const amount = Math.round(Number(input.amount));
    if (!amount || amount <= 0) {
        return { success: false, error: "Tutar sıfırdan büyük olmalıdır." };
    }

    const fund = await db.query.propertyFunds.findFirst({
        where: and(
            eq(propertyFunds.id, input.propertyFundId),
            eq(propertyFunds.tenantId, tenantData.tenantId)
        ),
        columns: { id: true, bankAccountId: true },
    });

    if (!fund) {
        return { success: false, error: "Ev Fonu bulunamadı." };
    }

    const txDate = input.transactionDate ? new Date(input.transactionDate) : new Date();
    const fiscalYear = input.fiscalYear || txDate.getFullYear();

    try {
        const [inserted] = await db
            .insert(propertyFundLedger)
            .values({
                tenantId: tenantData.tenantId,
                propertyFundId: fund.id,
                bankAccountId: input.bankAccountId || fund.bankAccountId || null,
                direction: input.direction,
                category: input.category,
                title,
                amount,
                transactionDate: txDate,
                fiscalYear,
                documentUrl: input.documentUrl?.trim() || null,
                notes: input.notes?.trim() || null,
                createdBy: tenantData.userId,
            })
            .returning({ id: propertyFundLedger.id });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${fund.id}`);
        return { success: true, id: inserted.id };
    } catch (err) {
        console.error("[addPropertyFundLedgerEntry] error:", err);
        return { success: false, error: "Gelir/gider hareketi kaydedilirken bir hata oluştu." };
    }
}

export async function deletePropertyFundLedgerEntry(entryId: string) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const existing = await db.query.propertyFundLedger.findFirst({
        where: and(
            eq(propertyFundLedger.id, entryId),
            eq(propertyFundLedger.tenantId, tenantData.tenantId)
        ),
    });

    if (!existing) {
        return { success: false, error: "Kayıt bulunamadı." };
    }

    try {
        await db.delete(propertyFundLedger).where(eq(propertyFundLedger.id, existing.id));
        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${existing.propertyFundId}`);
        return { success: true };
    } catch (err) {
        console.error("[deletePropertyFundLedgerEntry] error:", err);
        return { success: false, error: "Kayıt silinirken hata oluştu." };
    }
}

export async function transferBetweenPropertyFunds(input: {
    sourcePropertyFundId: string;
    targetPropertyFundId: string;
    amount: number;
    transactionDate?: string;
    notes?: string | null;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    if (!input.sourcePropertyFundId || !input.targetPropertyFundId) {
        return { success: false, error: "Kaynak ve hedef Ev Fonu seçilmelidir." };
    }

    if (input.sourcePropertyFundId === input.targetPropertyFundId) {
        return { success: false, error: "Kaynak ve hedef Ev Fonu aynı olamaz." };
    }

    const amount = Math.round(Number(input.amount));
    if (!amount || amount <= 0) {
        return { success: false, error: "Transfer tutarı sıfırdan büyük olmalıdır." };
    }

    const [sourceFund, targetFund] = await Promise.all([
        db.query.propertyFunds.findFirst({
            where: and(
                eq(propertyFunds.id, input.sourcePropertyFundId),
                eq(propertyFunds.tenantId, tenantData.tenantId),
                eq(propertyFunds.isActive, true)
            ),
        }),
        db.query.propertyFunds.findFirst({
            where: and(
                eq(propertyFunds.id, input.targetPropertyFundId),
                eq(propertyFunds.tenantId, tenantData.tenantId),
                eq(propertyFunds.isActive, true)
            ),
        }),
    ]);

    if (!sourceFund || !targetFund) {
        return { success: false, error: "Kaynak veya hedef Ev Fonu bulunamadı." };
    }

    const txDate = input.transactionDate ? new Date(input.transactionDate) : new Date();
    const fiscalYear = txDate.getFullYear();
    const noteText = input.notes?.trim() || null;

    try {
        await db.transaction(async (tx) => {
            // 1. Kaynak fondan çıkış
            await tx.insert(propertyFundLedger).values({
                tenantId: tenantData.tenantId,
                propertyFundId: sourceFund.id,
                bankAccountId: sourceFund.bankAccountId || null,
                direction: "expense",
                category: "fund_transfer_out",
                title: `${targetFund.code} (${targetFund.title}) fonuna nakit aktarımı`,
                amount,
                transactionDate: txDate,
                fiscalYear,
                relatedPropertyFundId: targetFund.id,
                notes: noteText,
                createdBy: tenantData.userId,
            });

            // 2. Hedef fona giriş
            await tx.insert(propertyFundLedger).values({
                tenantId: tenantData.tenantId,
                propertyFundId: targetFund.id,
                bankAccountId: targetFund.bankAccountId || null,
                direction: "income",
                category: "fund_transfer_in",
                title: `${sourceFund.code} (${sourceFund.title}) fonundan nakit aktarımı`,
                amount,
                transactionDate: txDate,
                fiscalYear,
                relatedPropertyFundId: sourceFund.id,
                notes: noteText,
                createdBy: tenantData.userId,
            });
        });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${sourceFund.id}`);
        revalidatePath(`/dashboard/property-funds/${targetFund.id}`);
        return { success: true };
    } catch (err) {
        console.error("[transferBetweenPropertyFunds] error:", err);
        return { success: false, error: "Fonlar arası transfer gerçekleştirilemedi." };
    }
}

// ============================================================
// FAZ D: Çok Yıllı Burs Kotası & Mevcut Havuz (funds) Köprüsü
// ============================================================

export async function createPropertyFundPeriodAllocation(input: {
    propertyFundId: string;
    periodId: string;
    monthlyAmount: number;
    durationMonths: number;
    targetStudentCount: number;
}) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const monthlyAmount = Math.round(Number(input.monthlyAmount));
    const durationMonths = Math.round(Number(input.durationMonths));
    const targetStudentCount = Math.round(Number(input.targetStudentCount));

    if (!monthlyAmount || monthlyAmount <= 0 || !durationMonths || durationMonths <= 0 || !targetStudentCount || targetStudentCount <= 0) {
        return {
            success: false,
            error: "Aylık burs tutarı, süre (ay) ve hedef öğrenci sayısı sıfırdan büyük olmalıdır.",
        };
    }

    const [pf, season, existingAlloc] = await Promise.all([
        db.query.propertyFunds.findFirst({
            where: and(
                eq(propertyFunds.id, input.propertyFundId),
                eq(propertyFunds.tenantId, tenantData.tenantId),
                eq(propertyFunds.isActive, true)
            ),
        }),
        db.query.parametersTenantSeasons.findFirst({
            where: and(
                eq(parametersTenantSeasons.id, input.periodId),
                eq(parametersTenantSeasons.tenantId, tenantData.tenantId)
            ),
        }),
        db.query.propertyFundPeriodAllocations.findFirst({
            where: and(
                eq(propertyFundPeriodAllocations.propertyFundId, input.propertyFundId),
                eq(propertyFundPeriodAllocations.periodId, input.periodId)
            ),
        }),
    ]);

    if (!pf) return { success: false, error: "Ev Fonu bulunamadı." };
    if (!season) return { success: false, error: "Seçilen akademik dönem bulunamadı." };
    if (existingAlloc) {
        return {
            success: false,
            error: `${season.period} dönemi için bu Ev Fonunda zaten bir burs kotası tanımlı.`,
        };
    }

    const bridgedFundPayload = buildBridgedFundPayload({
        tenantId: tenantData.tenantId,
        ownerId: tenantData.userId,
        propertyFundId: pf.id,
        propertyFundCode: pf.code,
        propertyFundTitle: pf.title,
        periodId: season.id,
        periodName: season.period,
        monthlyAmount,
        durationMonths,
        targetStudentCount,
        startDate: season.defaultFundStartDate || season.seasonStartDate || new Date(),
        endDate: season.defaultFundEndDate || season.seasonEndDate || null,
    });

    try {
        const [createdFund] = await db
            .insert(funds)
            .values(bridgedFundPayload)
            .returning({ id: funds.id });

        const [createdAllocation] = await db
            .insert(propertyFundPeriodAllocations)
            .values({
                tenantId: tenantData.tenantId,
                propertyFundId: pf.id,
                periodId: season.id,
                fundId: createdFund.id,
                monthlyAmount,
                durationMonths,
                targetStudentCount,
            })
            .returning({ id: propertyFundPeriodAllocations.id });

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${pf.id}`);
        revalidatePath("/dashboard/pool");
        revalidatePath("/dashboard/admin/budget");
        return { success: true, allocationId: createdAllocation.id, fundId: createdFund.id };
    } catch (err) {
        console.error("[createPropertyFundPeriodAllocation] error:", err);
        return { success: false, error: "Dönem burs kotası oluşturulurken bir hata oluştu." };
    }
}

export async function updatePropertyFundPeriodAllocation(
    allocationId: string,
    input: {
        monthlyAmount: number;
        durationMonths: number;
        targetStudentCount: number;
    }
) {
    const tenantData = await getCurrentTenant();
    if (!isAdminUser(tenantData) || !tenantData) {
        return { success: false, error: "Bu işlem için yönetici yetkisi gereklidir." };
    }

    const enabled = await isPropertyFundsEnabled(tenantData.tenantId);
    if (!enabled) return { success: false, error: "Ev Fonları modülü aktif değil." };

    const monthlyAmount = Math.round(Number(input.monthlyAmount));
    const durationMonths = Math.round(Number(input.durationMonths));
    const targetStudentCount = Math.round(Number(input.targetStudentCount));

    if (!monthlyAmount || monthlyAmount <= 0 || !durationMonths || durationMonths <= 0 || !targetStudentCount || targetStudentCount <= 0) {
        return {
            success: false,
            error: "Aylık burs tutarı, süre ve kontenjan sıfırdan büyük olmalıdır.",
        };
    }

    const existing = await db.query.propertyFundPeriodAllocations.findFirst({
        where: and(
            eq(propertyFundPeriodAllocations.id, allocationId),
            eq(propertyFundPeriodAllocations.tenantId, tenantData.tenantId)
        ),
    });

    if (!existing) {
        return { success: false, error: "Dönem kotası bulunamadı." };
    }

    try {
        await db
            .update(propertyFundPeriodAllocations)
            .set({
                monthlyAmount,
                durationMonths,
                targetStudentCount,
            })
            .where(eq(propertyFundPeriodAllocations.id, existing.id));

        await db
            .update(funds)
            .set({
                monthlyLimit: monthlyAmount,
                durationMonths,
                targetStudentCount,
                yearlyLimit: monthlyAmount * durationMonths * targetStudentCount,
            })
            .where(eq(funds.id, existing.fundId));

        revalidatePath("/dashboard/property-funds");
        revalidatePath(`/dashboard/property-funds/${existing.propertyFundId}`);
        revalidatePath("/dashboard/pool");
        return { success: true };
    } catch (err) {
        console.error("[updatePropertyFundPeriodAllocation] error:", err);
        return { success: false, error: "Dönem kotası güncellenemedi." };
    }
}





import { pgTable, text, timestamp, boolean, uuid, integer, unique, pgEnum, index, jsonb, varchar } from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';

// --- Altyapı ve Genel Tablolar ---

// Tenants (Kurum/Platform instance)
export const tenants = pgTable('tenants', {
    id: uuid('id').defaultRandom().primaryKey(),
    shortName: text('short_name').notNull(),
    longName: text('long_name').notNull(),
    logoUrl: text('logo_url'),
    websiteUrl: text('website_url'),
    primaryColor: text('primary_color').default('#2563EB'), // Default blue
    canSponsorSelectFromPool: boolean('can_sponsor_select_from_pool').default(false).notNull(),
    features: jsonb('features').default({}), // Feature flags like { hasCustomForm: true }
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Users (Kullanıcılar)
export const users = pgTable('users', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id), // Nullable for Super Admins
    phoneNumber: text('phone_number').notNull(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    password: text('password'),
    iban: varchar('iban', { length: 50 }),
    ibanName: varchar('iban_name', { length: 150 }),
    forcePasswordChange: boolean('force_password_change').default(true).notNull(),
    verificationCode: text('verification_code'),
    verificationCodeExpiresAt: timestamp('verification_code_expires_at'),
    isActive: boolean('is_active').default(true).notNull(),
    isApplicationAdmin: boolean('is_application_admin').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    phoneTenantUnq: unique().on(t.phoneNumber, t.tenantId),
}));

export const tenantUserRoleEnum = pgEnum('tenant_user_role', ['admin', 'sponsor', 'contributor', 'reference', 'applicant']);

// Tenant Users (Roller için)
export const tenantUsers = pgTable('tenant_users', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    role: tenantUserRoleEnum('role').notNull().default('applicant'),
    status: text('status', { enum: ['active', 'banned'] }).notNull().default('active'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    tenantIdx: index('tenant_users_tenant_idx').on(t.tenantId),
    userIdx: index('tenant_users_user_idx').on(t.userId),
}));

// System Parameters
export const parameters = pgTable('parameters', {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull().unique(),
    dataInt: integer('data_int'),
    dataStr: text('data_str'),
});

// Tenant Seasons (Dönemler - parameters_tenant_seasons)
export const parametersTenantSeasons = pgTable('parameters_tenant_seasons', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    period: text('period').notNull(), // Örn: 2026-2027
    isActive: boolean('is_active').default(true).notNull(),
    isDefault: boolean('is_default').default(false).notNull(), // Default varsayılan dönem
    appStartDate: timestamp('app_start_date'),
    appEndDate: timestamp('app_end_date'),
    fundStartDate: timestamp('fund_start_date'),
    fundEndDate: timestamp('fund_end_date'),
    sponsorPaymentStartDate: timestamp('sponsor_payment_start_date'),
    sponsorPaymentEndDate: timestamp('sponsor_payment_end_date'),
    studentPaymentStartDate: timestamp('student_payment_start_date'),
    studentPaymentEndDate: timestamp('student_payment_end_date'),
    seasonStartDate: timestamp('season_start_date'),
    seasonEndDate: timestamp('season_end_date'),
    defaultFundAmount: integer('default_fund_amount'),
    defaultFundDuration: integer('default_fund_duration'),
    defaultFundStartDate: timestamp('default_fund_start_date'),
    defaultFundEndDate: timestamp('default_fund_end_date'),
    globalStudentQuota: integer('global_student_quota'),
    publishOnWebsite: boolean('publish_on_website').default(false).notNull(),
    adminOnly: boolean('admin_only').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    tenantPeriodUnq: unique().on(t.tenantId, t.period),
}));

// Email Log
export const emailLogs = pgTable('email_log', {
    id: uuid('id').defaultRandom().primaryKey(),
    code: text('code').notNull(),
    sentTo: text('sent_to').notNull(),
    sender: text('sender').notNull(),
    subject: text('subject'),
    screen: text('screen'),
    status: text('status').notNull().default('logged'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const loginLogs = pgTable('login_logs', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    loggedInAt: timestamp('logged_in_at').defaultNow().notNull(),
}, (t) => ({
    tenantIdx: index('login_logs_tenant_idx').on(t.tenantId),
    userTimeIdx: index('login_logs_user_time_idx').on(t.userId, t.loggedInAt),
}));

// --- BurstaBugun Özgü Tablolar ---

// Funds (Burs Fonları)
export const funds = pgTable('funds', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    ownerId: uuid('owner_id').references(() => users.id).notNull(), // Bursveren Sponsor
    title: text('title').notNull(),
    description: text('description'),
    monthlyLimit: integer('monthly_limit'),
    yearlyLimit: integer('yearly_limit'),
    period: text('period'),
    startDate: timestamp('start_date'),
    endDate: timestamp('end_date'),
    durationMonths: integer('duration_months'),
    targetStudentCount: integer('target_student_count'),
    paymentMethod: text('payment_method').default('monthly'), // 'upfront' | 'monthly'
    collectedAmount: integer('collected_amount').default(0).notNull(),
    distributedAmount: integer('distributed_amount').default(0).notNull(),
    photoUrl: text('photo_url'),
    shareMessage: text('share_message'),
    isActive: boolean('is_active').default(true).notNull(),
    publishOnWebsite: boolean('publish_on_website').default(true).notNull(),
    showOwnerName: boolean('show_owner_name').default(true).notNull(),
    propertyFundId: uuid('property_fund_id'), // Nullable bridge to property_funds for multi-year endowment payouts
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Fund Contributors (Katılımcılar)
export const fundContributors = pgTable('fund_contributors', {
    id: uuid('id').defaultRandom().primaryKey(),
    fundId: uuid('fund_id').references(() => funds.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    amount: integer('amount').notNull(),
    studentCount: integer('student_count').default(1).notNull(),
    supporterType: varchar('supporter_type', { length: 20 }).default('recurring').notNull(),
    isPaid: boolean('is_paid').default(false).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Dynamic Application Forms (Dinamik Başvuru Formları)
export const applicationForms = pgTable('application_forms', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    title: text('title').notNull(),
    description: text('description'),
    steps: jsonb('steps').default([]).notNull(), // JSON array of form step definitions
    referenceMailTemplate: text('reference_mail_template').default('Değerli {isim}, {ogrenci} isimli öğrenci burs başvurusu için sizi referans göstermiştir. Başvuruyu onaylamak için lütfen sisteme giriş yapınız.'),

    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const applicationStatusEnum = pgEnum('application_status', ['draft', 'submitted', 'waiting_reference', 'in_pool', 'selected', 'active', 'stopped']);

// Applications (Bursiyer Başvuruları)
export const applications = pgTable('applications', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    fundId: uuid('fund_id').references(() => funds.id), // Optional until selected
    formId: uuid('form_id').references(() => applicationForms.id), // Hangi forma göre dolduruldu // Optional for backward comp
    period: text('period'), // Öğrencinin seçtiği dönem
    status: applicationStatusEnum('status').default('draft').notNull(),
    isExemptionRequested: boolean('is_exemption_requested').default(false).notNull(),
    answersJson: text('answers_json'), // EAV alternatifi olarak Json string
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const referenceStatusEnum = pgEnum('reference_status', ['pending', 'approved', 'rejected']);
export const referenceTitleEnum = pgEnum('reference_title', ['muhtar', 'teacher', 'other']);

// References (Referans Onayları)
export const references = pgTable('references', {
    id: uuid('id').defaultRandom().primaryKey(),
    applicationId: uuid('application_id').references(() => applications.id).notNull(),
    userId: uuid('user_id').references(() => users.id),
    email: text('email').notNull().default(''),
    fullName: text('full_name').notNull().default(''),
    title: referenceTitleEnum('title').notNull().default('other'),
    status: referenceStatusEnum('status').default('pending').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Fund Selections (Sponsorun Bursiyerleri Seçmesi)
export const fundSelections = pgTable('fund_selections', {
    id: uuid('id').defaultRandom().primaryKey(),
    fundId: uuid('fund_id').references(() => funds.id).notNull(),
    applicationId: uuid('application_id').references(() => applications.id).notNull(),
    sponsorId: uuid('sponsor_id').references(() => users.id), // Hangi kullanıcının bu öğrenciyi üstlendiği
    amount: integer('amount').notNull(),
    paymentType: text('payment_type', { enum: ['one_time', 'monthly'] }).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentStatusEnum = pgEnum('payment_status', ['pending', 'completed', 'failed', 'cancelled']);

export const payments = pgTable('payments', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: varchar('tenant_id').notNull(),
    fundId: uuid('fund_id').references(() => funds.id).notNull(),
    applicationId: uuid('application_id').references(() => applications.id),
    userId: uuid('user_id').references(() => users.id).notNull(),
    donationId: uuid('donation_id').references(() => donations.id),
    amount: integer('amount').notNull(),
    status: paymentStatusEnum('status').default('pending').notNull(),
    paymentMethod: text('payment_method').default('wire_transfer'), // 'wire_transfer' | 'subscription'
    paymentDate: timestamp('payment_date'),
    receiptUrl: varchar('receipt_url'),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// End of Payments table

export const pledgeStatusEnum = pgEnum('pledge_status', ['pending', 'fulfilled']);

// Pledges (Burs Taahhütleri)
export const pledges = pgTable('pledges', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    periodId: uuid('period_id').references(() => parametersTenantSeasons.id).notNull(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    phone: text('phone'),
    targetStudentCount: integer('target_student_count').notNull().default(0),
    status: pledgeStatusEnum('status').default('pending').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Pledge Transactions (Taahhüt - Ödeme Eşleştirmesi)
export const pledgeTransactions = pgTable('pledge_transactions', {
    id: uuid('id').defaultRandom().primaryKey(),
    pledgeId: uuid('pledge_id').references(() => pledges.id).notNull(),
    paymentId: uuid('payment_id').references(() => payments.id), // Hangi ödemeyle kapatıldı
    allocatedAmount: integer('allocated_amount').notNull().default(0), // Bu ödemeden ne kadar TL ayrıldı
    createdAt: timestamp('created_at').defaultNow().notNull(),
});


// Student Payment Logs (Vakıf'tan öğrenciye yapılan ödemeler)
export const studentPaymentLogs = pgTable('student_payment_logs', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    applicationId: uuid('application_id').references(() => applications.id).notNull(),
    fundId: uuid('fund_id').references(() => funds.id).notNull(),
    amount: integer('amount').notNull(),
    paymentDate: timestamp('payment_date').defaultNow().notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Fund Invitations (Davetler)
export const fundInvitations = pgTable('fund_invitations', {
    id: uuid('id').defaultRandom().primaryKey(),
    fundId: uuid('fund_id').references(() => funds.id).notNull(),
    inviterId: uuid('inviter_id').references(() => users.id).notNull(),
    inviteeId: uuid('invitee_id').references(() => users.id), // Zaten kayıtlıysa doğrudan hesap eşleşir
    inviteeEmail: text('invitee_email').notNull(),
    inviteePhone: text('invitee_phone'),
    inviteeName: text('invitee_name').notNull(),
    role: text('role', { enum: ['bursiyer', 'bursveren', 'referans'] }).notNull(),
    status: text('status', { enum: ['pending', 'accepted', 'rejected'] }).default('pending').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// --- Contracts & Agreements ---

export const contractTypeEnum = pgEnum('contract_type', ['KVKK', 'USER_AGREEMENT', 'STUDENT_AGREEMENT', 'WEB_KVKK', 'WEB_DONATION_AGREEMENT', 'PROPERTY_FUND_AGREEMENT', 'OTHER']);

export const contracts = pgTable('contracts', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'cascade' }), // NULL = genel varsayılan şablon; doluysa vakfa özel sözleşme
    type: contractTypeEnum('type').notNull(),
    version: text('version').notNull(), // e.g. "1.0", "2024-02-19"
    title: text('title').notNull(),
    content: text('content').notNull(), // HTML or Markdown
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    tenantTypeIdx: index('contracts_tenant_type_idx').on(t.tenantId, t.type),
}));

export const userContracts = pgTable('user_contracts', {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    contractId: uuid('contract_id').references(() => contracts.id).notNull(),
    acceptedAt: timestamp('accepted_at').defaultNow().notNull(),
});

// --- Notifications & Web Push ---

export const notifications = pgTable('notifications', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    type: text('type', { enum: ['payment', 'application', 'reference', 'system'] }).notNull(),
    title: text('title').notNull(),
    body: text('body').notNull(),
    actionUrl: text('action_url'),
    isRead: boolean('is_read').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => ({
    userIdx: index('notifications_user_idx').on(t.userId),
}));

export const userNotificationSettings = pgTable('user_notification_settings', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    notifyPayments: boolean('notify_payments').default(true).notNull(),
    notifyApplications: boolean('notify_applications').default(true).notNull(),
    notifyReferences: boolean('notify_references').default(true).notNull(),
    notifySystem: boolean('notify_system').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => ({
    unq: unique().on(t.tenantId, t.userId),
}));

export const pushSubscriptions = pgTable('push_subscriptions', {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const systemParameters = pgTable('system_parameters', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    key: varchar('key', { length: 255 }).notNull(),
    value: text('value').notNull(),
    description: text('description'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => ({
    unq: unique().on(t.tenantId, t.key),
}));

// --- External API & Public Donations ---

export const tenantApiTokens = pgTable('tenant_api_tokens', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    token: text('token').notNull().unique(),
    description: text('description'),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    tokenIdx: index('tenant_api_tokens_token_idx').on(t.token),
}));

export const donationStatusEnum = pgEnum('donation_status', ['completed', 'failed', 'refunded', 'pending']);

export const donations = pgTable('donations', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    fundId: uuid('fund_id').references(() => funds.id), // Added to track which fund this donation was assigned to
    amount: integer('amount').notNull(),
    donorName: text('donor_name'),
    donorTc: text('donor_tc'),
    donorEmail: text('donor_email'),
    donorPhone: text('donor_phone'),
    isAnonymous: boolean('is_anonymous').default(false).notNull(),
    isFbiadMember: boolean('is_fbiad_member').default(false).notNull(),
    wantsMembershipInfo: boolean('wants_membership_info').default(false).notNull(),
    paymentMethod: text('payment_method').default('credit_card').notNull(),
    receiptUrl: text('receipt_url'),
    bankTransactionId: text('bank_transaction_id'),
    bankCode: text('bank_code'),
    status: donationStatusEnum('status').default('completed').notNull(),
    agreementsAccepted: boolean('agreements_accepted').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

// --- Relations ---

export const usersRelations = relations(users, ({ many }) => ({
    tenantUsers: many(tenantUsers),
    ownedFunds: many(funds),
    fundContributions: many(fundContributors),
    applications: many(applications),
    referenceTokens: many(references),
    sentInvitations: many(fundInvitations, { relationName: 'inviter' }),
    receivedInvitations: many(fundInvitations, { relationName: 'invitee' }),
    acceptedContracts: many(userContracts),
    notifications: many(notifications),
    notificationSettings: many(userNotificationSettings),
    pushSubscriptions: many(pushSubscriptions),
}));

export const tenantUsersRelations = relations(tenantUsers, ({ one }) => ({
    user: one(users, {
        fields: [tenantUsers.userId],
        references: [users.id],
    }),
    tenant: one(tenants, {
        fields: [tenantUsers.tenantId],
        references: [tenants.id],
    }),
}));

export const fundsRelations = relations(funds, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [funds.tenantId],
        references: [tenants.id],
    }),
    owner: one(users, {
        fields: [funds.ownerId],
        references: [users.id],
    }),
    contributors: many(fundContributors),
    applications: many(applications),
    selections: many(fundSelections),
    invitations: many(fundInvitations),
    payments: many(payments),
}));

export const fundContributorsRelations = relations(fundContributors, ({ one }) => ({
    fund: one(funds, {
        fields: [fundContributors.fundId],
        references: [funds.id],
    }),
    user: one(users, {
        fields: [fundContributors.userId],
        references: [users.id],
    }),
}));

export const applicationsRelations = relations(applications, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [applications.tenantId],
        references: [tenants.id],
    }),
    user: one(users, {
        fields: [applications.userId],
        references: [users.id],
    }),
    fund: one(funds, {
        fields: [applications.fundId],
        references: [funds.id],
    }),
    form: one(applicationForms, {
        fields: [applications.formId],
        references: [applicationForms.id],
    }),
    references: many(references),
    selections: many(fundSelections),
}));

export const applicationFormsRelations = relations(applicationForms, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [applicationForms.tenantId],
        references: [tenants.id],
    }),
    applications: many(applications),
}));

export const referencesRelations = relations(references, ({ one }) => ({
    application: one(applications, {
        fields: [references.applicationId],
        references: [applications.id],
    }),
    user: one(users, {
        fields: [references.userId],
        references: [users.id],
    }),
}));

export const fundSelectionsRelations = relations(fundSelections, ({ one }) => ({
    fund: one(funds, {
        fields: [fundSelections.fundId],
        references: [funds.id],
    }),
    application: one(applications, {
        fields: [fundSelections.applicationId],
        references: [applications.id],
    }),
    sponsor: one(users, {
        fields: [fundSelections.sponsorId],
        references: [users.id],
    }),
}));

export const fundInvitationsRelations = relations(fundInvitations, ({ one }) => ({
    fund: one(funds, {
        fields: [fundInvitations.fundId],
        references: [funds.id],
    }),
    inviter: one(users, {
        fields: [fundInvitations.inviterId],
        references: [users.id],
        relationName: 'inviter'
    }),
    invitee: one(users, {
        fields: [fundInvitations.inviteeId],
        references: [users.id],
        relationName: 'invitee'
    }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
    fund: one(funds, {
        fields: [payments.fundId],
        references: [funds.id],
    }),
    application: one(applications, {
        fields: [payments.applicationId],
        references: [applications.id],
    }),
    user: one(users, {
        fields: [payments.userId],
        references: [users.id],
    }),
}));

export const studentPaymentLogsRelations = relations(studentPaymentLogs, ({ one }) => ({
    tenant: one(tenants, {
        fields: [studentPaymentLogs.tenantId],
        references: [tenants.id],
    }),
    fund: one(funds, {
        fields: [studentPaymentLogs.fundId],
        references: [funds.id],
    }),
    application: one(applications, {
        fields: [studentPaymentLogs.applicationId],
        references: [applications.id],
    }),
}));

export const contractsRelations = relations(contracts, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [contracts.tenantId],
        references: [tenants.id],
    }),
    acceptances: many(userContracts),
}));

export const userContractsRelations = relations(userContracts, ({ one }) => ({
    user: one(users, {
        fields: [userContracts.userId],
        references: [users.id],
    }),
    contract: one(contracts, {
        fields: [userContracts.contractId],
        references: [contracts.id],
    }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
    tenant: one(tenants, {
        fields: [notifications.tenantId],
        references: [tenants.id],
    }),
    user: one(users, {
        fields: [notifications.userId],
        references: [users.id],
    }),
}));

export const userNotificationSettingsRelations = relations(userNotificationSettings, ({ one }) => ({
    tenant: one(tenants, {
        fields: [userNotificationSettings.tenantId],
        references: [tenants.id],
    }),
    user: one(users, {
        fields: [userNotificationSettings.userId],
        references: [users.id],
    }),
}));

export const pushSubscriptionsRelations = relations(pushSubscriptions, ({ one }) => ({
    user: one(users, {
        fields: [pushSubscriptions.userId],
        references: [users.id],
    }),
}));

// Moka Tokens (Aylık Otomatik Çekim için)
export const mokaTokens = pgTable('moka_tokens', {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    tokenCode: text('token_code').notNull(),
    cardMask: text('card_mask'), // e.g. "5549 **** **** 1234" (if provided by Moka)
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const mokaTokensRelations = relations(mokaTokens, ({ one }) => ({
    user: one(users, {
        fields: [mokaTokens.userId],
        references: [users.id],
    }),
}));

export const tenantApiTokensRelations = relations(tenantApiTokens, ({ one }) => ({
    tenant: one(tenants, {
        fields: [tenantApiTokens.tenantId],
        references: [tenants.id],
    }),
}));

export const donationsRelations = relations(donations, ({ one }) => ({
    tenant: one(tenants, {
        fields: [donations.tenantId],
        references: [tenants.id],
    }),
    fund: one(funds, {
        fields: [donations.fundId],
        references: [funds.id],
    }),
}));

// --- Chat / Messaging Tables ---

export const chatRoomTypeEnum = pgEnum('chat_room_type', ['direct', 'group']);
export const chatRoleEnum = pgEnum('chat_role', ['admin', 'member']);

export const chatRooms = pgTable('chat_rooms', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id), // Nullable if system-wide, but usually scoped
    name: text('name'), // Optional name for groups
    type: chatRoomTypeEnum('type').default('group').notNull(),
    isLocked: boolean('is_locked').default(false).notNull(), // Only admins can talk if locked
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatRoomMembers = pgTable('chat_room_members', {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').references(() => chatRooms.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    role: chatRoleEnum('role').default('member').notNull(),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
    id: uuid('id').defaultRandom().primaryKey(),
    roomId: uuid('room_id').references(() => chatRooms.id, { onDelete: 'cascade' }).notNull(),
    senderId: uuid('sender_id').references(() => users.id, { onDelete: 'set null' }),
    content: text('content').notNull(),
    isSystemMessage: boolean('is_system_message').default(false).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessageReads = pgTable('chat_message_reads', {
    id: uuid('id').defaultRandom().primaryKey(),
    messageId: uuid('message_id').references(() => chatMessages.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    readAt: timestamp('read_at').defaultNow().notNull(),
});

// Chat Relations
export const chatRoomsRelations = relations(chatRooms, ({ many, one }) => ({
    members: many(chatRoomMembers),
    messages: many(chatMessages),
    creator: one(users, {
        fields: [chatRooms.createdBy],
        references: [users.id],
    }),
}));

export const chatRoomMembersRelations = relations(chatRoomMembers, ({ one }) => ({
    room: one(chatRooms, {
        fields: [chatRoomMembers.roomId],
        references: [chatRooms.id],
    }),
    user: one(users, {
        fields: [chatRoomMembers.userId],
        references: [users.id],
    }),
}));

export const chatMessagesRelations = relations(chatMessages, ({ one, many }) => ({
    room: one(chatRooms, {
        fields: [chatMessages.roomId],
        references: [chatRooms.id],
    }),
    sender: one(users, {
        fields: [chatMessages.senderId],
        references: [users.id],
    }),
    reads: many(chatMessageReads),
}));

export const chatMessageReadsRelations = relations(chatMessageReads, ({ one }) => ({
    message: one(chatMessages, {
        fields: [chatMessageReads.messageId],
        references: [chatMessages.id],
    }),
    user: one(users, {
        fields: [chatMessageReads.userId],
        references: [users.id],
    }),
}));

export const pledgesRelations = relations(pledges, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [pledges.tenantId],
        references: [tenants.id],
    }),
    period: one(parametersTenantSeasons, {
        fields: [pledges.periodId],
        references: [parametersTenantSeasons.id],
    }),
    transactions: many(pledgeTransactions),
}));

export const pledgeTransactionsRelations = relations(pledgeTransactions, ({ one }) => ({
    pledge: one(pledges, {
        fields: [pledgeTransactions.pledgeId],
        references: [pledges.id],
    }),
    payment: one(payments, {
        fields: [pledgeTransactions.paymentId],
        references: [payments.id],
    }),
}));

// --- Required Signed Documents (İmzalı Evrak Tanımları ve Takip) ---

export const signedDocumentDefinitions = pgTable('signed_document_definitions', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    name: text('name').notNull(),
    targetRole: text('target_role', { enum: ['all', 'applicant', 'sponsor_reference'] }).default('applicant').notNull(),
    isPeriodic: boolean('is_periodic').default(true).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const signedDocumentSubmissions = pgTable('signed_document_submissions', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    documentDefinitionId: uuid('document_definition_id').references(() => signedDocumentDefinitions.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    applicationId: uuid('application_id').references(() => applications.id),
    period: text('period'), // nullable if not periodic, or period string/id if periodic
    isReceived: boolean('is_received').default(false).notNull(),
    receivedAt: timestamp('received_at'),
    receivedBy: uuid('received_by').references(() => users.id),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const signedDocumentDefinitionsRelations = relations(signedDocumentDefinitions, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [signedDocumentDefinitions.tenantId],
        references: [tenants.id],
    }),
    submissions: many(signedDocumentSubmissions),
}));

export const signedDocumentSubmissionsRelations = relations(signedDocumentSubmissions, ({ one }) => ({
    definition: one(signedDocumentDefinitions, {
        fields: [signedDocumentSubmissions.documentDefinitionId],
        references: [signedDocumentDefinitions.id],
    }),
    user: one(users, {
        fields: [signedDocumentSubmissions.userId],
        references: [users.id],
    }),
    receiver: one(users, {
        fields: [signedDocumentSubmissions.receivedBy],
        references: [users.id],
    }),
    application: one(applications, {
        fields: [signedDocumentSubmissions.applicationId],
        references: [applications.id],
    }),
}));

// --- Tenant Bank Accounts (Vakıf Banka ve Kasa Hesapları) ---

export const tenantBankAccounts = pgTable('tenant_bank_accounts', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    bankName: text('bank_name').notNull(),
    accountName: text('account_name').notNull(),
    iban: text('iban'),
    accountNumber: text('account_number'),
    currency: varchar('currency', { length: 10 }).default('TRY').notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    displayOrder: integer('display_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const tenantBankAccountsRelations = relations(tenantBankAccounts, ({ one, many }) => ({
    tenant: one(tenants, {
        fields: [tenantBankAccounts.tenantId],
        references: [tenants.id],
    }),
    openingBalances: many(budgetOpeningBalances),
    transactions: many(budgetTransactions),
}));

// --- Budget Opening Balances (Dönem Açılış Kasa / Banka Devirleri) ---

export const budgetOpeningBalances = pgTable('budget_opening_balances', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    periodId: uuid('period_id').references(() => parametersTenantSeasons.id).notNull(),
    bankAccountId: uuid('bank_account_id').references(() => tenantBankAccounts.id),
    accountName: text('account_name').notNull(),
    bankName: text('bank_name'),
    iban: text('iban'),
    amount: integer('amount').default(0).notNull(),
    balanceDate: timestamp('balance_date').defaultNow().notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const budgetOpeningBalancesRelations = relations(budgetOpeningBalances, ({ one }) => ({
    tenant: one(tenants, {
        fields: [budgetOpeningBalances.tenantId],
        references: [tenants.id],
    }),
    period: one(parametersTenantSeasons, {
        fields: [budgetOpeningBalances.periodId],
        references: [parametersTenantSeasons.id],
    }),
    bankAccount: one(tenantBankAccounts, {
        fields: [budgetOpeningBalances.bankAccountId],
        references: [tenantBankAccounts.id],
    }),
    creator: one(users, {
        fields: [budgetOpeningBalances.createdBy],
        references: [users.id],
    }),
}));

// --- Budget Transactions (Ek Gelirler ve Operasyonel Giderler) ---

export const budgetTransactions = pgTable('budget_transactions', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    periodId: uuid('period_id').references(() => parametersTenantSeasons.id).notNull(),
    type: text('type', { enum: ['income', 'expense'] }).notNull(),
    category: varchar('category', { length: 50 }).notNull(),
    title: text('title').notNull(),
    counterparty: text('counterparty'),
    amount: integer('amount').notNull(),
    bankAccountId: uuid('bank_account_id').references(() => tenantBankAccounts.id),
    transactionDate: timestamp('transaction_date').defaultNow().notNull(),
    documentNo: text('document_no'),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const budgetTransactionsRelations = relations(budgetTransactions, ({ one }) => ({
    tenant: one(tenants, {
        fields: [budgetTransactions.tenantId],
        references: [tenants.id],
    }),
    period: one(parametersTenantSeasons, {
        fields: [budgetTransactions.periodId],
        references: [parametersTenantSeasons.id],
    }),
    bankAccount: one(tenantBankAccounts, {
        fields: [budgetTransactions.bankAccountId],
        references: [tenantBankAccounts.id],
    }),
    creator: one(users, {
        fields: [budgetTransactions.createdBy],
        references: [users.id],
    }),
}));

// --- Subscription Charge Logs (Kredi Kartı Abonelik Başarısız Çekim Denemeleri) ---

export const subscriptionChargeLogs = pgTable('subscription_charge_logs', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    paymentId: uuid('payment_id').references(() => payments.id, { onDelete: 'set null' }),
    fundId: uuid('fund_id').references(() => funds.id, { onDelete: 'set null' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    amount: integer('amount').notNull(),
    paymentDate: timestamp('payment_date'),
    status: text('status', { enum: ['completed', 'failed'] }).default('failed').notNull(),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    tenantIdx: index('subscription_charge_logs_tenant_idx').on(t.tenantId),
    createdIdx: index('subscription_charge_logs_created_idx').on(t.createdAt),
}));

export const subscriptionChargeLogsRelations = relations(subscriptionChargeLogs, ({ one }) => ({
    tenant: one(tenants, {
        fields: [subscriptionChargeLogs.tenantId],
        references: [tenants.id],
    }),
    payment: one(payments, {
        fields: [subscriptionChargeLogs.paymentId],
        references: [payments.id],
    }),
    fund: one(funds, {
        fields: [subscriptionChargeLogs.fundId],
        references: [funds.id],
    }),
    user: one(users, {
        fields: [subscriptionChargeLogs.userId],
        references: [users.id],
    }),
}));

// --- Sürdürülebilir Ev Alım & Kira Burs Fonu Modülü (Property Endowment Funds) ---

export const propertyFunds = pgTable('property_funds', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    code: varchar('code', { length: 32 }).notNull(), // Örn: EV-001
    title: text('title').notNull(),
    description: text('description'),
    status: text('status', { enum: ['planning', 'searching', 'purchased', 'active'] }).default('planning').notNull(),
    isOpenForParticipation: boolean('is_open_for_participation').default(true).notNull(),
    lotAmount: integer('lot_amount').notNull(), // 1 Lot tutarı (TL)
    targetLotCount: integer('target_lot_count').notNull(),
    targetAmount: integer('target_amount').notNull(), // lotAmount * targetLotCount (veya alım+masraf hedefi)
    targetCollectionDate: timestamp('target_collection_date'),
    estimatedPurchaseDate: timestamp('estimated_purchase_date'),
    bankAccountId: uuid('bank_account_id').references(() => tenantBankAccounts.id, { onDelete: 'set null' }),
    ibanNote: text('iban_note'),
    coverImageUrl: text('cover_image_url'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    isActive: boolean('is_active').default(true).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => ({
    tenantCodeUnq: unique().on(t.tenantId, t.code),
    tenantIdx: index('property_funds_tenant_idx').on(t.tenantId),
}));

export const propertyFundAllocationRules = pgTable('property_fund_allocation_rules', {
    id: uuid('id').defaultRandom().primaryKey(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    label: text('label').notNull(), // Örn: Vakıf Giderleri, Ev Amortisman Giderleri
    percentage: varchar('percentage', { length: 16 }).notNull(), // Örn: "5", "10.5"
    description: text('description'),
    displayOrder: integer('display_order').default(0).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    fundIdx: index('property_fund_alloc_rules_fund_idx').on(t.propertyFundId),
}));

export const propertyFundInvitations = pgTable('property_fund_invitations', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    invitedUserId: uuid('invited_user_id').references(() => users.id, { onDelete: 'set null' }),
    inviteeName: text('invitee_name').notNull(),
    inviteeEmail: text('invitee_email').notNull(),
    inviteePhone: text('invitee_phone'),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['pending', 'accepted', 'cancelled'] }).default('pending').notNull(),
    customMessage: text('custom_message'),
    sentAt: timestamp('sent_at').defaultNow().notNull(),
    acceptedAt: timestamp('accepted_at'),
}, (t) => ({
    fundIdx: index('property_fund_invitations_fund_idx').on(t.propertyFundId),
    tenantIdx: index('property_fund_invitations_tenant_idx').on(t.tenantId),
}));

export const propertyFundParticipations = pgTable('property_fund_participations', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    lotCount: integer('lot_count').default(1).notNull(),
    unitLotAmount: integer('unit_lot_amount').notNull(),
    committedAmount: integer('committed_amount').notNull(),
    onBehalfOfName: text('on_behalf_of_name'), // Başkasının adına / anısına (login gerektirmez)
    onBehalfOfNote: text('on_behalf_of_note'),
    nameVisibility: text('name_visibility', { enum: ['full', 'initials'] }).default('full').notNull(),
    amountVisibility: text('amount_visibility', { enum: ['visible', 'hidden'] }).default('visible').notNull(),
    contractId: uuid('contract_id').references(() => contracts.id, { onDelete: 'set null' }),
    contractVersion: text('contract_version'),
    contractAcceptedAt: timestamp('contract_accepted_at').defaultNow().notNull(),
    status: text('status', { enum: ['committed', 'partial', 'paid'] }).default('committed').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (t) => ({
    fundIdx: index('property_fund_participations_fund_idx').on(t.propertyFundId),
    userIdx: index('property_fund_participations_user_idx').on(t.userId),
}));

export const propertyFundPrivacyLogs = pgTable('property_fund_privacy_logs', {
    id: uuid('id').defaultRandom().primaryKey(),
    participationId: uuid('participation_id').references(() => propertyFundParticipations.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    nameVisibility: text('name_visibility', { enum: ['full', 'initials'] }).notNull(),
    amountVisibility: text('amount_visibility', { enum: ['visible', 'hidden'] }).notNull(),
    note: text('note'),
    changedAt: timestamp('changed_at').defaultNow().notNull(),
}, (t) => ({
    participationIdx: index('property_fund_privacy_logs_part_idx').on(t.participationId),
}));

export const propertyFundPayments = pgTable('property_fund_payments', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    participationId: uuid('participation_id').references(() => propertyFundParticipations.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id).notNull(),
    amount: integer('amount').notNull(),
    paymentDate: timestamp('payment_date').defaultNow().notNull(),
    receiptUrl: text('receipt_url'),
    notes: text('notes'),
    status: text('status', { enum: ['pending_approval', 'approved', 'rejected'] }).default('pending_approval').notNull(),
    submittedBy: uuid('submitted_by').references(() => users.id, { onDelete: 'set null' }),
    approvedBy: uuid('approved_by').references(() => users.id, { onDelete: 'set null' }),
    approvedAt: timestamp('approved_at'),
    rejectionReason: text('rejection_reason'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    fundIdx: index('property_fund_payments_fund_idx').on(t.propertyFundId),
    partIdx: index('property_fund_payments_part_idx').on(t.participationId),
}));

export const propertyAssets = pgTable('property_assets', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull().unique(),
    city: text('city'),
    district: text('district'),
    neighborhood: text('neighborhood'),
    fullAddress: text('full_address'),
    areaSqm: integer('area_sqm'),
    roomCount: varchar('room_count', { length: 32 }),
    floorInfo: varchar('floor_info', { length: 64 }),
    buildingAge: varchar('building_age', { length: 32 }),
    purchaseDate: timestamp('purchase_date'),
    purchasePrice: integer('purchase_price').default(0).notNull(),
    occupancyStatus: text('occupancy_status', { enum: ['vacant', 'rented'] }).default('vacant').notNull(),
    photosJson: jsonb('photos_json').default([]).notNull(),
    documentsJson: jsonb('documents_json').default([]).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const propertyLeases = pgTable('property_leases', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyAssetId: uuid('property_asset_id').references(() => propertyAssets.id, { onDelete: 'cascade' }).notNull(),
    tenantFullName: text('tenant_full_name').notNull(), // Admin-only (KVKK)
    tenantTc: varchar('tenant_tc', { length: 20 }), // Admin-only (KVKK)
    tenantPhone: varchar('tenant_phone', { length: 32 }), // Admin-only (KVKK)
    tenantEmail: text('tenant_email'), // Admin-only (KVKK)
    monthlyRent: integer('monthly_rent').notNull(),
    depositAmount: integer('deposit_amount').default(0).notNull(),
    startDate: timestamp('start_date').notNull(),
    endDate: timestamp('end_date'),
    contractFileUrl: text('contract_file_url'), // Admin-only (KVKK)
    isCurrent: boolean('is_current').default(true).notNull(),
    notes: text('notes'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    assetIdx: index('property_leases_asset_idx').on(t.propertyAssetId),
}));

export const propertyFundLedger = pgTable('property_fund_ledger', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    bankAccountId: uuid('bank_account_id').references(() => tenantBankAccounts.id, { onDelete: 'set null' }),
    direction: text('direction', { enum: ['income', 'expense'] }).notNull(),
    category: varchar('category', { length: 64 }).notNull(),
    title: text('title').notNull(),
    amount: integer('amount').notNull(),
    transactionDate: timestamp('transaction_date').defaultNow().notNull(),
    fiscalYear: integer('fiscal_year').notNull(),
    documentUrl: text('document_url'),
    relatedPropertyFundId: uuid('related_property_fund_id').references(() => propertyFunds.id, { onDelete: 'set null' }),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    fundYearIdx: index('property_fund_ledger_fund_year_idx').on(t.propertyFundId, t.fiscalYear),
}));

export const propertyFundPeriodAllocations = pgTable('property_fund_period_allocations', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    propertyFundId: uuid('property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    periodId: uuid('period_id').references(() => parametersTenantSeasons.id).notNull(),
    fundId: uuid('fund_id').references(() => funds.id).notNull().unique(),
    monthlyAmount: integer('monthly_amount').notNull(),
    durationMonths: integer('duration_months').default(10).notNull(),
    targetStudentCount: integer('target_student_count').default(1).notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    fundPeriodUnq: unique().on(t.propertyFundId, t.periodId),
}));

export const propertyFundWaitlist = pgTable('property_fund_waitlist', {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id').references(() => tenants.id).notNull(),
    sourcePropertyFundId: uuid('source_property_fund_id').references(() => propertyFunds.id, { onDelete: 'cascade' }).notNull(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
    note: text('note'),
    status: text('status', { enum: ['waiting', 'invited', 'contacted'] }).default('waiting').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
}, (t) => ({
    sourceUserUnq: unique().on(t.sourcePropertyFundId, t.userId),
}));

// Property Endowment Relations
export const propertyFundsRelations = relations(propertyFunds, ({ one, many }) => ({
    tenant: one(tenants, { fields: [propertyFunds.tenantId], references: [tenants.id] }),
    bankAccount: one(tenantBankAccounts, { fields: [propertyFunds.bankAccountId], references: [tenantBankAccounts.id] }),
    creator: one(users, { fields: [propertyFunds.createdBy], references: [users.id] }),
    allocationRules: many(propertyFundAllocationRules),
    invitations: many(propertyFundInvitations),
    participations: many(propertyFundParticipations),
    payments: many(propertyFundPayments),
    asset: one(propertyAssets, { fields: [propertyFunds.id], references: [propertyAssets.propertyFundId] }),
    ledgerEntries: many(propertyFundLedger, { relationName: 'ledgerPropertyFund' }),
    periodAllocations: many(propertyFundPeriodAllocations),
    waitlistEntries: many(propertyFundWaitlist),
}));

export const propertyFundAllocationRulesRelations = relations(propertyFundAllocationRules, ({ one }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundAllocationRules.propertyFundId], references: [propertyFunds.id] }),
}));

export const propertyFundInvitationsRelations = relations(propertyFundInvitations, ({ one }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundInvitations.propertyFundId], references: [propertyFunds.id] }),
    invitedUser: one(users, { fields: [propertyFundInvitations.invitedUserId], references: [users.id] }),
}));

export const propertyFundParticipationsRelations = relations(propertyFundParticipations, ({ one, many }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundParticipations.propertyFundId], references: [propertyFunds.id] }),
    user: one(users, { fields: [propertyFundParticipations.userId], references: [users.id] }),
    contract: one(contracts, { fields: [propertyFundParticipations.contractId], references: [contracts.id] }),
    payments: many(propertyFundPayments),
    privacyLogs: many(propertyFundPrivacyLogs),
}));

export const propertyFundPrivacyLogsRelations = relations(propertyFundPrivacyLogs, ({ one }) => ({
    participation: one(propertyFundParticipations, { fields: [propertyFundPrivacyLogs.participationId], references: [propertyFundParticipations.id] }),
    user: one(users, { fields: [propertyFundPrivacyLogs.userId], references: [users.id] }),
}));

export const propertyFundPaymentsRelations = relations(propertyFundPayments, ({ one }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundPayments.propertyFundId], references: [propertyFunds.id] }),
    participation: one(propertyFundParticipations, { fields: [propertyFundPayments.participationId], references: [propertyFundParticipations.id] }),
    user: one(users, { fields: [propertyFundPayments.userId], references: [users.id] }),
}));

export const propertyAssetsRelations = relations(propertyAssets, ({ one, many }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyAssets.propertyFundId], references: [propertyFunds.id] }),
    leases: many(propertyLeases),
}));

export const propertyLeasesRelations = relations(propertyLeases, ({ one }) => ({
    asset: one(propertyAssets, { fields: [propertyLeases.propertyAssetId], references: [propertyAssets.id] }),
}));

export const propertyFundLedgerRelations = relations(propertyFundLedger, ({ one }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundLedger.propertyFundId], references: [propertyFunds.id], relationName: 'ledgerPropertyFund' }),
    bankAccount: one(tenantBankAccounts, { fields: [propertyFundLedger.bankAccountId], references: [tenantBankAccounts.id] }),
}));

export const propertyFundPeriodAllocationsRelations = relations(propertyFundPeriodAllocations, ({ one }) => ({
    propertyFund: one(propertyFunds, { fields: [propertyFundPeriodAllocations.propertyFundId], references: [propertyFunds.id] }),
    period: one(parametersTenantSeasons, { fields: [propertyFundPeriodAllocations.periodId], references: [parametersTenantSeasons.id] }),
    fund: one(funds, { fields: [propertyFundPeriodAllocations.fundId], references: [funds.id] }),
}));

export const propertyFundWaitlistRelations = relations(propertyFundWaitlist, ({ one }) => ({
    sourcePropertyFund: one(propertyFunds, { fields: [propertyFundWaitlist.sourcePropertyFundId], references: [propertyFunds.id] }),
    user: one(users, { fields: [propertyFundWaitlist.userId], references: [users.id] }),
}));



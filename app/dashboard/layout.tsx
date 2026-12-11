import Link from "next/link";
import {
    Home,
    LayoutDashboard,
    Settings,
    CreditCard,
    FileText,
    Users,
    Building,
    Building2,
    CheckSquare,
    Landmark,
    LogOut,
    Menu,
    PlusCircle,
    Wallet,
    Workflow,
    Bell,
    Route,
    ChevronDown,
    UploadCloud,
    Briefcase,
    MessageSquare,
    FileCheck,
    PieChart
} from "lucide-react";

import { getCurrentTenant } from "@/lib/data/tenant";
import { SignOutButton } from "@/components/sign-out-button";
import { TenantSwitcher } from "@/components/tenant-switcher";
import { ForcePasswordCheck } from "./force-password-check";
import { ContractEnforcer } from "./contract-enforcer";
import { MobileMenu } from "@/components/mobile-menu";
import { getMissingContracts } from "@/lib/actions/agreements";
import { isPropertyFundsEnabled } from "@/lib/data/property-fund-feature";
import { auth } from "@/auth";
import Image from "next/image";
import { CollapsibleNavSection } from "@/components/ui/collapsible-nav-section";
import { NotificationBell } from "@/components/notification-bell";
import { redirect } from "next/navigation";

export default async function DashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const session = await auth();
    if (!session?.user) {
        redirect("/login");
    }

    const tenantData = await getCurrentTenant();
    if (!tenantData) {
        redirect("/unauthorized");
    }
    const activeTenantName = tenantData.tenantShortName || "BurstaBugün";
    const userRole = tenantData?.userRole || "applicant"; // default

    const isForceChange = tenantData?.forcePasswordChange;

    if (isForceChange) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-zinc-900 flex flex-col items-center justify-center p-4">
                <ForcePasswordCheck forcePasswordChange={!!isForceChange} />
                <div className="w-full max-w-4xl">
                    <header className="mb-8 text-center flex flex-col items-center justify-center">
                        {/* Logo removed per request */}
                        <h1 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400">
                            Bursta Bugün
                        </h1>
                    </header>
                    <main className="bg-white dark:bg-zinc-900 rounded-2xl shadow-xl border border-gray-200 dark:border-zinc-800 p-2">
                        {children}
                    </main>
                </div>
            </div>
        );
    }

    let pendingContracts: any[] = [];
    let unreadMessageCount = 0;
    let isSelectedStudent = false;
    const propertyFundsEnabled = await isPropertyFundsEnabled(tenantData.tenantId);
    
    if (tenantData?.userId) {
        pendingContracts = await getMissingContracts(tenantData.userId);
        
        const { getMyRooms } = await import("@/lib/actions/chat");
        const roomsRes = await getMyRooms();
        if (roomsRes.success && roomsRes.rooms) {
            unreadMessageCount = roomsRes.rooms.reduce((acc, r: any) => acc + (r.unreadCount || 0), 0);
        }

        if (userRole === 'applicant' || userRole === 'admin') {
            const { db } = await import("@/lib/db");
            const { applications } = await import("@/lib/db/schema");
            const { eq, and, or } = await import("drizzle-orm");
            
            const activeApp = await db.query.applications.findFirst({
                where: and(
                    eq(applications.userId, tenantData.userId),
                    eq(applications.tenantId, tenantData.tenantId),
                    or(
                        eq(applications.status, 'selected'),
                        eq(applications.status, 'active')
                    )
                )
            });
            if (activeApp) isSelectedStudent = true;
        }
    }

    return (
        <>
            {tenantData?.userId && <ContractEnforcer userId={tenantData.userId} pendingContracts={pendingContracts} />}
            {/* Common Sidebar Content for both Desktop and Mobile */}
            <div style={{ display: 'none' }}>
                <span id="mobile-menu-content" />
            </div>
            
            <div 
                className="h-screen overflow-hidden bg-[var(--bg-color)] dark:bg-[var(--bg-color)] text-[var(--screen-text)] dark:text-[var(--screen-text)] flex"
                style={{
                    '--menu-text': '#FFFFFF',
                    '--screen-text': '#1F2937',
                    '--bg-color': tenantData?.backgroundColor || '#F9FAFB',
                    '--header-bg': '#1E3A5F',
                    '--nav-bg': tenantData?.primaryColor || '#2563EB',
                } as React.CSSProperties}
            >
                <ForcePasswordCheck forcePasswordChange={false} />

                {/* ─── Desktop Sidebar (hidden on mobile) ─── */}
                <aside className="w-64 border-r border-gray-200 dark:border-zinc-800 bg-[var(--nav-bg)] text-[var(--menu-text)] hidden lg:flex flex-col">
                    <div className="h-16 flex items-center px-6 border-b border-gray-200/20 dark:border-zinc-800 font-bold text-lg text-[var(--menu-text)]">
                        {tenantData?.userName}
                    </div>
                    <nav className="flex-1 p-4 overflow-y-auto space-y-1 custom-scrollbar">

                        <CollapsibleNavSection title="Genel" storageKey="general">
                            <NavItem href="/dashboard/home" icon={Home} label="Ana Sayfa" />
                            <NavItem href="/dashboard/messages" icon={MessageSquare} label="Mesajlar" badge={unreadMessageCount > 0 ? unreadMessageCount : undefined} />
                            <NavItem href="/dashboard/notifications" icon={Bell} label="Bildirimler" />
                        </CollapsibleNavSection>

                        {/* Bursiyer Menüsü */}
                        {(userRole === 'applicant' || userRole === 'admin') && (
                            <CollapsibleNavSection title="Bursiyer" storageKey="applicant">
                                <NavItem href="/dashboard/how-to-apply" icon={Route} label="Burs Başvuru Akışı" />
                                <NavItem href="/dashboard/applications/new" icon={FileText} label="Burs Başvurusu Yap" />
                                <NavItem href="/dashboard/applications" icon={LayoutDashboard} label="Başvurularım" />
                                <NavItem href="/dashboard/invitations" icon={CheckSquare} label="Davetler / Onaylar" />
                                {isSelectedStudent && (
                                    <NavItem href="/dashboard/iban" icon={CreditCard} label="IBAN Bilgileri" />
                                )}
                                <NavItem href="/dashboard/applications/recover-documents" icon={UploadCloud} label="Eksik Evrak Yükle" />
                            </CollapsibleNavSection>
                        )}

                        {/* Bursveren Sponsor Menüsü */}
                        {(userRole === 'sponsor' || userRole === 'admin') && (
                            <CollapsibleNavSection title="Burs Fonları" storageKey="sponsor">
                                <NavItem href="/dashboard/funds/flow" icon={Workflow} label="Fon Akışı" />
                                <NavItem href="/dashboard/fast-fund" icon={PlusCircle} label="Hızlı Fon (Sihirbaz)" />
                                <NavItem href="/dashboard/funds" icon={Landmark} label="Fonlarım / Desteklerim" />
                                {propertyFundsEnabled && (
                                    <NavItem href="/dashboard/property-funds" icon={Building2} label="Ev Fonları" />
                                )}
                                <NavItem href="/dashboard/payment-method" icon={CreditCard} label="Ödeme Yöntemini Değiştir" />
                                <NavItem href="/dashboard/invitations" icon={CheckSquare} label="Davetler / Onaylar" />
                                <NavItem href="/dashboard/pool" icon={Users} label="Bursiyer Havuzu" />
                            </CollapsibleNavSection>
                        )}

                        {/* Bursveren Katılımcı Menüsü */}
                        {(userRole === 'contributor') && (
                            <CollapsibleNavSection title="Destekçi" storageKey="contributor">
                                <NavItem href="/dashboard/funds" icon={Landmark} label="Destek Olduğum Fonlar" />
                                {propertyFundsEnabled && (
                                    <NavItem href="/dashboard/property-funds" icon={Building2} label="Ev Fonları" />
                                )}
                                <NavItem href="/dashboard/payment-method" icon={CreditCard} label="Ödeme Yöntemini Değiştir" />
                            </CollapsibleNavSection>
                        )}

                        {/* Referans Menüsü */}
                        {(userRole === 'reference' || userRole === 'admin') && (
                            <CollapsibleNavSection title="Referans" storageKey="reference">
                                <NavItem href="/dashboard/references" icon={CheckSquare} label="Referans Onayları" />
                            </CollapsibleNavSection>
                        )}

                        {/* 1. Finans ve Ödemeler */}
                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                            <CollapsibleNavSection title="Finans ve Ödemeler" storageKey="finance" defaultExpanded={false}>
                                <NavItem href="/dashboard/payments/history" icon={Wallet} label="Ödeme Sayfası" />
                                <NavItem href="/dashboard/subscriptions" icon={Wallet} label="Abonelik (Kredi Kartı)" />
                                <NavItem href="/dashboard/wire-transfers" icon={FileText} label="Havale/EFT Onayları" />
                                <NavItem href="/dashboard/admin/payments/new" icon={Landmark} label="Manuel Tahsilat (EFT)" />
                                <NavItem href="/dashboard/admin/donations" icon={Landmark} label="Web Bağış" />
                            </CollapsibleNavSection>
                        )}

                        {/* 2. Fon ve Taahhüt Yönetimi */}
                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                            <CollapsibleNavSection title="Fon ve Taahhüt Yönetimi" storageKey="fund-admin" defaultExpanded={false}>
                                <NavItem href="/dashboard/admin/funds" icon={Briefcase} label="Fon Takip" />
                                <NavItem href="/dashboard/admin/pledges" icon={Briefcase} label="Burs Taahhütleri" />
                            </CollapsibleNavSection>
                        )}

                        {/* 3. Bursiyer Yönetimi */}
                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                            <CollapsibleNavSection title="Bursiyer Yönetimi" storageKey="applicant-admin" defaultExpanded={false}>
                                <NavItem href="/dashboard/admin/applicants" icon={Users} label="Bursiyer Takip" />
                                <NavItem href="/dashboard/admin/exemptions" icon={CheckSquare} label="Muafiyet Onayları" />
                                <NavItem href="/dashboard/admin/document-tracking" icon={FileCheck} label="İmzalı Evrak Takibi" />
                                <NavItem href="/dashboard/admin/iban-list" icon={CreditCard} label="IBAN Bilgileri" />
                            </CollapsibleNavSection>
                        )}

                        {/* 4. Bütçe */}
                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                            <CollapsibleNavSection title="Bütçe" storageKey="budget-admin" defaultExpanded={false}>
                                <NavItem href="/dashboard/admin/budget" icon={PieChart} label="Bütçe ve Kasa" />
                                <NavItem href="/dashboard/admin/bank-accounts" icon={Landmark} label="Banka Hesapları" />
                            </CollapsibleNavSection>
                        )}

                        {/* Ayarlar Menüsü (Tüm Roller + Admin Ayarları) */}
                        <CollapsibleNavSection title="Ayarlar" storageKey="user">
                            <NavItem href="/dashboard/settings" icon={Settings} label="Kişisel Ayarlar" />
                            {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                <>
                                    <NavItem href="/dashboard/admin/users" icon={Users} label="Kullanıcı Bilgileri" />
                                    <NavItem href="/dashboard/admin/forms" icon={CheckSquare} label="Başvuru Tasarımcısı" />
                                    <NavItem href="/dashboard/admin/agreements" icon={FileText} label="Sözleşmeler" />
                                    <NavItem href="/dashboard/admin/required-documents" icon={FileCheck} label="İmzalı Evrak Tanımları" />
                                    <NavItem href="/dashboard/admin/parameters" icon={Settings} label="Parametreler" />
                                    {tenantData?.isSuperAdmin && (
                                        <NavItem href="/dashboard/admin/tenants" icon={Building2} label="Vakıflar (Tenants)" />
                                    )}
                                </>
                            )}
                        </CollapsibleNavSection>

                    </nav>
                    <div className="p-4 border-t border-white/10">
                        <SignOutButton />
                    </div>
                </aside>

                {/* ─── Main Content ─── */}
                <section className="flex-1 flex flex-col min-w-0 overflow-hidden h-full">
                    <header
                        className="min-h-14 lg:h-14 border-b border-gray-200/20 dark:border-zinc-800 bg-[var(--header-bg)] text-white flex items-center justify-between px-4 lg:px-6 flex-shrink-0"
                        style={{ paddingTop: 'env(safe-area-inset-top)' }}
                    >
                        {/* Left: Logo Name + Switcher */}
                        <div className="flex items-center gap-2 overflow-visible">
                            <span className="font-semibold whitespace-nowrap">{activeTenantName}</span>
                            
                            {tenantData && tenantData.isSuperAdmin && tenantData.availableTenants.length > 1 && (
                                <div className="ml-1 z-50">
                                    <TenantSwitcher
                                        currentTenant={{
                                            id: tenantData.tenantId,
                                            shortName: tenantData.tenantShortName,
                                            longName: tenantData.tenantName
                                        }}
                                        availableTenants={tenantData.availableTenants}
                                    />
                                </div>
                            )}
                        </div>

                        {/* Right: tools layout */}
                        <div className="flex items-center gap-3">
                            {tenantData && (
                                <div className="hidden lg:flex items-center gap-4">
                                    {/* 1. Bildirim ve Mesaj Logosu */}
                                    <div className="flex items-center gap-1">
                                        <NotificationBell tenantId={tenantData.tenantId} userId={tenantData.userId} />
                                    </div>

                                    {/* 2. Kişi Adı Baş Harfleri Logosu */}
                                    <div className="w-9 h-9 rounded-full relative overflow-hidden flex items-center justify-center">
                                        <div className="absolute inset-0 bg-gradient-to-tr from-blue-600 to-indigo-400 opacity-90" />
                                        <span className="relative z-10 text-white font-bold text-sm tracking-wider">
                                            {tenantData.userName?.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() || 'AB'}
                                        </span>
                                    </div>

                                    {/* 3. Uygulama Logosu */}
                                    <div className="w-9 h-9 bg-white rounded-full shadow-md border border-white/10 flex items-center justify-center relative overflow-hidden">
                                        <Image src={tenantData.logoUrl || "/bursiyer-menu.jpeg"} alt={tenantData.tenantName} fill className="object-cover" />
                                    </div>
                                </div>
                            )}

                            {/* Mobile menu trigger */}
                            <div className="lg:hidden p-2">
                                <MobileMenu>
                                    <div 
                                        className="flex items-center px-6 border-b border-gray-200/20 dark:border-zinc-800 font-bold text-lg text-[var(--menu-text)] pb-4"
                                        style={{ paddingTop: 'calc(env(safe-area-inset-top) + 1rem)' }}
                                    >
                                        <span className="pr-8 truncate">{tenantData?.userName}</span>
                                    </div>
                                    <nav className="flex-1 p-4 overflow-y-auto space-y-1 custom-scrollbar">

                                        <CollapsibleNavSection title="Genel" storageKey="general">
                                            <NavItem href="/dashboard/home" icon={Home} label="Ana Sayfa" />
                                            <NavItem href="/dashboard/messages" icon={MessageSquare} label="Mesajlar" badge={unreadMessageCount > 0 ? unreadMessageCount : undefined} />
                                            <NavItem href="/dashboard/notifications" icon={Bell} label="Bildirimler" />
                                        </CollapsibleNavSection>

                                        {/* Bursiyer Menüsü */}
                                        {(userRole === 'applicant' || userRole === 'admin') && (
                                            <CollapsibleNavSection title="Bursiyer" storageKey="applicant">
                                                <NavItem href="/dashboard/how-to-apply" icon={Route} label="Burs Başvuru Akışı" />
                                                <NavItem href="/dashboard/applications/new" icon={FileText} label="Burs Başvurusu Yap" />
                                                <NavItem href="/dashboard/applications" icon={LayoutDashboard} label="Başvurularım" />
                                                <NavItem href="/dashboard/invitations" icon={CheckSquare} label="Davetler / Onaylar" />
                                                {isSelectedStudent && (
                                                    <NavItem href="/dashboard/iban" icon={CreditCard} label="IBAN Bilgileri" />
                                                )}
                                                <NavItem href="/dashboard/applications/recover-documents" icon={UploadCloud} label="Eksik Evrak Yükle" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* Bursveren Sponsor Menüsü */}
                                        {(userRole === 'sponsor' || userRole === 'admin') && (
                                            <CollapsibleNavSection title="Burs Fonları" storageKey="sponsor">
                                                <NavItem href="/dashboard/funds/flow" icon={Workflow} label="Fon Akışı" />
                                                <NavItem href="/dashboard/funds" icon={Landmark} label="Fonlarım / Desteklerim" />
                                                {propertyFundsEnabled && (
                                                    <NavItem href="/dashboard/property-funds" icon={Building2} label="Ev Fonları" />
                                                )}
                                                <NavItem href="/dashboard/payment-method" icon={CreditCard} label="Ödeme Yöntemini Değiştir" />
                                                <NavItem href="/dashboard/invitations" icon={CheckSquare} label="Davetler / Onaylar" />
                                                <NavItem href="/dashboard/pool" icon={Users} label="Bursiyer Havuzu" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* Bursveren Katılımcı Menüsü */}
                                        {(userRole === 'contributor') && (
                                            <CollapsibleNavSection title="Destekçi" storageKey="contributor">
                                                <NavItem href="/dashboard/funds" icon={Landmark} label="Destek Olduğum Fonlar" />
                                                {propertyFundsEnabled && (
                                                    <NavItem href="/dashboard/property-funds" icon={Building2} label="Ev Fonları" />
                                                )}
                                                <NavItem href="/dashboard/payment-method" icon={CreditCard} label="Ödeme Yöntemini Değiştir" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* Referans Menüsü */}
                                        {(userRole === 'reference' || userRole === 'admin') && (
                                            <CollapsibleNavSection title="Referans" storageKey="reference">
                                                <NavItem href="/dashboard/references" icon={CheckSquare} label="Referans Onayları" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* 1. Finans ve Ödemeler */}
                                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                            <CollapsibleNavSection title="Finans ve Ödemeler" storageKey="finance" defaultExpanded={false}>
                                                <NavItem href="/dashboard/payments/history" icon={Wallet} label="Ödeme Sayfası" />
                                                <NavItem href="/dashboard/subscriptions" icon={Wallet} label="Abonelik (Kredi Kartı)" />
                                                <NavItem href="/dashboard/wire-transfers" icon={FileText} label="Havale/EFT Onayları" />
                                                <NavItem href="/dashboard/admin/payments/new" icon={Landmark} label="Manuel Tahsilat (EFT)" />
                                                <NavItem href="/dashboard/admin/donations" icon={Landmark} label="Web Bağış" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* 2. Fon ve Taahhüt Yönetimi */}
                                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                            <CollapsibleNavSection title="Fon ve Taahhüt Yönetimi" storageKey="fund-admin" defaultExpanded={false}>
                                                <NavItem href="/dashboard/admin/funds" icon={Briefcase} label="Fon Takip" />
                                                <NavItem href="/dashboard/admin/pledges" icon={Briefcase} label="Burs Taahhütleri" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* 3. Bursiyer Yönetimi */}
                                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                            <CollapsibleNavSection title="Bursiyer Yönetimi" storageKey="applicant-admin" defaultExpanded={false}>
                                                <NavItem href="/dashboard/admin/applicants" icon={Users} label="Bursiyer Takip" />
                                                <NavItem href="/dashboard/admin/exemptions" icon={CheckSquare} label="Muafiyet Onayları" />
                                                <NavItem href="/dashboard/admin/document-tracking" icon={FileCheck} label="İmzalı Evrak Takibi" />
                                                <NavItem href="/dashboard/admin/iban-list" icon={CreditCard} label="IBAN Bilgileri" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* 4. Bütçe */}
                                        {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                            <CollapsibleNavSection title="Bütçe" storageKey="budget-admin" defaultExpanded={false}>
                                                <NavItem href="/dashboard/admin/budget" icon={PieChart} label="Bütçe ve Kasa" />
                                                <NavItem href="/dashboard/admin/bank-accounts" icon={Landmark} label="Banka Hesapları" />
                                            </CollapsibleNavSection>
                                        )}

                                        {/* Ayarlar Menüsü (Tüm Roller + Admin Ayarları) */}
                                        <CollapsibleNavSection title="Ayarlar" storageKey="user">
                                            <NavItem href="/dashboard/settings" icon={Settings} label="Kişisel Ayarlar" />
                                            {(userRole === 'admin' || tenantData?.isSuperAdmin) && (
                                                <>
                                                    <NavItem href="/dashboard/admin/users" icon={Users} label="Kullanıcı Bilgileri" />
                                                    <NavItem href="/dashboard/admin/forms" icon={CheckSquare} label="Başvuru Tasarımcısı" />
                                                    <NavItem href="/dashboard/admin/agreements" icon={FileText} label="Sözleşmeler" />
                                                    <NavItem href="/dashboard/admin/required-documents" icon={FileCheck} label="İmzalı Evrak Tanımları" />
                                                    <NavItem href="/dashboard/admin/parameters" icon={Settings} label="Parametreler" />
                                                    {tenantData?.isSuperAdmin && (
                                                        <NavItem href="/dashboard/admin/tenants" icon={Building2} label="Vakıflar (Tenants)" />
                                                    )}
                                                </>
                                            )}
                                        </CollapsibleNavSection>

                                    </nav>
                                    <div className="p-4 border-t border-white/10 mt-auto">
                                        <SignOutButton />
                                    </div>
                                </MobileMenu>
                            </div>
                        </div>
                    </header>

                    {/* Page Content */}
                    <main className="flex-1 p-4 lg:p-6 overflow-y-auto overflow-x-hidden max-w-full w-full pb-[calc(env(safe-area-inset-bottom)+2rem)] lg:pb-6">{children}</main>
                </section>
            </div>
        </>
    );
}

function NavItem({
    href,
    icon: Icon,
    label,
    badge,
}: {
    href: string;
    icon: any;
    label: string;
    active?: boolean;
    badge?: number;
}) {
    return (
        <Link
            href={href}
            className="flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors text-white/80 hover:bg-white/10 hover:text-white"
        >
            <div className="flex items-center gap-3">
                <Icon className="w-5 h-5 opacity-80" />
                {label}
            </div>
            {badge && (
                <span className="bg-red-500 text-white text-[10px] font-bold px-1.5 h-5 min-w-[20px] rounded-full flex items-center justify-center shadow-sm border border-white/20">
                    {badge}
                </span>
            )}
        </Link>
    );
}

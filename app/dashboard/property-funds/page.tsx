import { redirect } from "next/navigation";
import { getPropertyFundsPageData } from "@/lib/actions/property-funds";
import { PropertyFundsClient } from "./property-funds-client";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export const metadata = {
    title: "Ev Fonları (Sürdürülebilir Burs Evleri) | BurstaBugün",
    description: "Bugünkü Bağışınız ile Hayat Boyu Yardım — Sürdürülebilir Vakıf Ev Alım ve Kira Burs Fonları",
};

export default async function PropertyFundsPage() {
    const data = await getPropertyFundsPageData();

    if (!data.authorized) {
        redirect("/login");
    }

    if (!data.enabled) {
        redirect("/dashboard/home");
    }

    return (
        <PropertyFundsClient
            initialFunds={data.funds}
            isAdmin={data.isAdmin}
            bankAccounts={data.bankAccounts}
            waitlist={data.waitlist || []}
        />
    );
}


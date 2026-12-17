import type { Metadata } from "next";
import { Manrope } from "next/font/google";
import type { ReactNode } from "react";
import "@/modules/landing/styles/rahl-concept.css";

const manrope = Manrope({
	subsets: ["latin"],
	variable: "--rahl-sans",
	display: "swap",
});

const title = "Rahl — One place to run the school day";
const description =
	"Keep school attendance, student records, and homework together with Rahl, the open-source school operations platform.";

export const metadata: Metadata = {
	title: { absolute: title },
	description,
	icons: { icon: "/brand/rahl/favicon.svg" },
	openGraph: { title, description },
};

export default function LandingLayout({ children }: Readonly<{ children: ReactNode }>) {
	return <div className={manrope.variable}>{children}</div>;
}

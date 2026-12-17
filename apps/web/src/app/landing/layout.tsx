import type { Metadata } from "next";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import type { ReactNode } from "react";

const jakarta = Plus_Jakarta_Sans({
	subsets: ["latin"],
	variable: "--rahl-sans",
	display: "swap",
});

const playfair = Playfair_Display({
	subsets: ["latin"],
	style: "italic",
	variable: "--rahl-editorial",
	display: "swap",
});

const title = "Rahl — The school day, in focus";
const description =
	"Rahl is an open-source school operating system for attendance, student records, and classroom work.";

export const metadata: Metadata = {
	title: { absolute: title },
	description,
	icons: { icon: "/brand/rahl/favicon.svg" },
	openGraph: {
		title,
		description,
	},
};

export default function LandingLayout({ children }: Readonly<{ children: ReactNode }>) {
	return <div className={`${jakarta.variable} ${playfair.variable}`}>{children}</div>;
}

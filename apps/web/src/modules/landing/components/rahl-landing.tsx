import Image from "next/image";
import Link from "next/link";
import { RahlRoles } from "./rahl-roles";
import styles from "../styles/rahl.module.css";

const repository = "https://github.com/Rabtx/school-os";

const register = [
	{ initials: "AR", name: "Areeba R.", className: "7A", status: "Present", time: "08:12" },
	{ initials: "SK", name: "Sami K.", className: "7A", status: "Present", time: "08:18" },
	{ initials: "NA", name: "Noor A.", className: "7B", status: "Late", time: "08:37" },
] as const;

const steps = [
	{
		title: "At the gate",
		description: "Scan a student’s QR card and log the arrival against their school record.",
		icon: "scan",
	},
	{
		title: "In the classroom",
		description: "Open the class roster, take roll, and save attendance without another register.",
		icon: "list",
	},
	{
		title: "At the front office",
		description: "See who’s present, absent, or late in the school’s attendance report.",
		icon: "chart",
	},
] as const;

const questions = [
	{
		question: "Do we need a dedicated scanner?",
		answer:
			"No. Start with student QR cards and a compatible device with a camera. Teachers can also mark classroom attendance from their roster.",
	},
	{
		question: "What can families see?",
		answer:
			"The web parent view brings together attendance, homework, and each linked child’s student ID card.",
	},
	{
		question: "Are WhatsApp arrival alerts live?",
		answer:
			"No. QR check-ins and attendance views are available; automatic WhatsApp arrival alerts are still being tested.",
	},
	{
		question: "Can we self-host Rahl?",
		answer:
			"Yes. The source and deployment guides are public. You can inspect the code and run it on your own infrastructure.",
	},
] as const;

type IconName = "arrow" | "down" | "external" | "check" | "scan" | "list" | "chart" | "plus";

function Icon({ name }: { name: IconName }) {
	const paths: Record<IconName, string> = {
		arrow: "M3.5 10h12.8m-4.8-4.5L16 10l-4.5 4.5",
		down: "M10 3.5v12.8m-4.5-4.8L10 16l4.5-4.5",
		external: "M6 14 14 6m-6 0h6v6",
		check: "m5 10 3 3 7-7",
		scan: "M7 3.75H4.75a1 1 0 0 0-1 1V7m12.5 0V4.75a1 1 0 0 0-1-1H13M3.75 13v2.25a1 1 0 0 0 1 1H7m6 0h2.25a1 1 0 0 0 1-1V13M3 10h14",
		list: "M8 5.5h8M8 10h8M8 14.5h8M4 5.5h.1M4 10h.1M4 14.5h.1",
		chart: "M4 4v11a1 1 0 0 0 1 1h11M8 12V9m3.5 3V7m3.5 5V5",
		plus: "M10 5v10m-5-5h10",
	};

	return (
		<svg aria-hidden="true" viewBox="0 0 20 20" fill="none" focusable="false">
			<path
				d={paths[name]}
				stroke="currentColor"
				strokeWidth="1.6"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

function Brand({ dark = false }: { dark?: boolean }) {
	const type = dark ? "dark" : "light";

	return (
		<Link href="/landing" className={styles.brand} aria-label="Rahl home">
			<Image
				src={`/brand/rahl/rahl-lockup-${type}.svg`}
				alt=""
				width={112}
				height={36}
				unoptimized
			/>
		</Link>
	);
}

function PrimaryLink() {
	return (
		<Link href="/register" className={styles.primaryButton}>
			Create an account <Icon name="arrow" />
		</Link>
	);
}

function AttendancePreview() {
	return (
		<figure className={styles.preview} aria-labelledby="rahl-preview-caption">
			<div className={styles.previewBackdrop} aria-hidden="true" />
			<div className={styles.previewMeta}>
				<span className={styles.previewIndex}>01 / THE MORNING REGISTER</span>
				<span>ILLUSTRATIVE DATA</span>
			</div>
			<div className={styles.sheet}>
				<div className={styles.sheetTop}>
					<span className={styles.sheetSchool}>
						<Image
							src="/brand/rahl/rahl-mark-light.svg"
							alt=""
							width={18}
							height={15}
							unoptimized
						/>
						Juniper School
					</span>
					<span className={styles.sheetTime}>MON · 08:42</span>
				</div>
				<div className={styles.sheetBody}>
					<h2>Today’s attendance</h2>
					<div className={styles.sheetStatistics}>
						<div>
							<strong>28</strong>
							<span>Present</span>
						</div>
						<div>
							<strong>2</strong>
							<span>Late</span>
						</div>
						<div>
							<strong>1</strong>
							<span>Absent</span>
						</div>
					</div>
					<div className={styles.sheetBar} aria-hidden="true">
						<i />
						<i />
						<i />
					</div>
					<table className={styles.register}>
						<thead>
							<tr>
								<th scope="col">Student</th>
								<th scope="col">Status</th>
								<th scope="col">Time</th>
							</tr>
						</thead>
						<tbody>
							{register.map(({ initials, name, className, status, time }) => (
								<tr key={name}>
									<td aria-label={`${name}, class ${className}`}>
										<div className={styles.student}>
											<span className={styles.initials} aria-hidden="true">
												{initials}
											</span>
											<span>
												{name} <small>{className}</small>
											</span>
										</div>
									</td>
									<td>
										<span className={styles.status} data-late={status === "Late"}>
											{status}
										</span>
									</td>
									<td>{time}</td>
								</tr>
							))}
						</tbody>
					</table>
				</div>
			</div>
			<div className={styles.stamp}>
				<span className={styles.stampIcon}>
					<Icon name="check" />
				</span>
				<div>
					<strong>Gate check-in saved</strong>
					<span>08:42 · Main gate</span>
				</div>
			</div>
			<figcaption id="rahl-preview-caption" className={styles.previewCaption}>
				Sample school, fictional student records.
			</figcaption>
		</figure>
	);
}

export function RahlLanding() {
	return (
		<div className={styles.site}>
			<a href="#main" className={styles.skipLink}>
				Skip to content
			</a>
			<header className={styles.header}>
				<div className={`${styles.shell} ${styles.headerInner}`}>
					<Brand />
					<nav className={styles.nav} aria-label="Main navigation">
						<a href="#product">How it works</a>
						<a href="#why">Who it’s for</a>
						<a href="#faq">FAQ</a>
					</nav>
					<Link href="/login" className={styles.signIn}>
						Sign in <Icon name="arrow" />
					</Link>
				</div>
			</header>
			<main id="main" tabIndex={-1}>
				<section className={`${styles.shell} ${styles.hero}`} aria-labelledby="rahl-title">
					<div className={styles.heroCopy}>
						<p className={styles.eyebrow}>
							<span /> THE SCHOOL OPERATING SYSTEM
						</p>
						<h1 id="rahl-title">
							The school day,
							<br />
							<em>in focus.</em>
						</h1>
						<p className={styles.intro}>
							From the first gate scan to the last roll call. Attendance, student records, and
							classroom work in one place for your school.
						</p>
						<div className={styles.heroLinks}>
							<PrimaryLink />
							<a className={styles.textLink} href="#product">
								See how it works <Icon name="down" />
							</a>
						</div>
						<p className={styles.heroNote}>Open source. Built for private schools.</p>
					</div>
					<AttendancePreview />
				</section>

				<section
					id="product"
					className={`${styles.shell} ${styles.workflow}`}
					aria-labelledby="rahl-workflow"
				>
					<p className={styles.sectionLabel}>01 / ATTENDANCE</p>
					<h2 id="rahl-workflow">
						One attendance record.
						<br className={styles.desktopBreak} /> From gate to classroom.
					</h2>
					<ol className={styles.steps}>
						{steps.map(({ title, description, icon }, i) => (
							<li key={title}>
								<div className={styles.stepTop}>
									<span className={styles.stepIcon}>
										<Icon name={icon} />
									</span>
									<span className={styles.stepIndex}>0{i + 1}</span>
								</div>
								<h3>{title}</h3>
								<p>{description}</p>
							</li>
						))}
					</ol>
				</section>

				<section id="why" className={styles.rolesBand} aria-labelledby="rahl-roles">
					<div className={styles.shell}>
						<div id="capabilities" className={styles.roleIntro}>
							<div>
								<p className={styles.sectionLabel}>02 / THE PEOPLE BEHIND THE DAY</p>
								<h2 id="rahl-roles">
									The same school.
									<br className={styles.desktopBreak} /> A view for each role.
								</h2>
							</div>
							<p>
								School leaders, teachers, and families each need a different answer. Give them a
								view of the information they use.
							</p>
						</div>
						<RahlRoles />
					</div>
				</section>

				<section id="faq" className={`${styles.shell} ${styles.faq}`} aria-labelledby="rahl-faq">
					<div>
						<p className={styles.sectionLabel}>03 / GOOD TO KNOW</p>
						<h2 id="rahl-faq">
							Before the
							<br className={styles.desktopBreak} /> first bell.
						</h2>
					</div>
					<div className={styles.questions}>
						{questions.map(({ question, answer }) => (
							<details key={question}>
								<summary>
									{question}
									<Icon name="plus" />
								</summary>
								<p>{answer}</p>
							</details>
						))}
					</div>
				</section>

				<section id="pricing" className={styles.closing} aria-labelledby="rahl-closing">
					<div className={`${styles.shell} ${styles.closingInner}`}>
						<div>
							<p className={styles.sectionLabel}>START SMALL</p>
							<h2 id="rahl-closing">Start with one class.</h2>
							<p>Try a morning’s roll call before you roll it out to the rest of the school.</p>
						</div>
						<div className={styles.closingActions}>
							<PrimaryLink />
							<Link className={styles.textLink} href="/pricing">
								View pricing <Icon name="arrow" />
							</Link>
						</div>
					</div>
				</section>
			</main>
			<footer id="deploy" className={styles.footer}>
				<div id="customers" className={`${styles.shell} ${styles.footerInner}`}>
					<div className={styles.footerBrand}>
						<Brand dark />
						<span>Open-source school software by RabtX.</span>
					</div>
					<nav className={styles.footerNav} aria-label="Footer navigation">
						<Link href="/about">About</Link>
						<Link href="/pricing">Pricing</Link>
						<Link href="/login">Sign in</Link>
						<a href={repository}>
							GitHub <Icon name="external" />
						</a>
					</nav>
				</div>
			</footer>
		</div>
	);
}

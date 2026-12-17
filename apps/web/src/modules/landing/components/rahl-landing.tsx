import Image from "next/image";
import Link from "next/link";
import { SchoolDayPreview } from "./school-day-preview";

function Arrow({ down = false }: { down?: boolean }) {
	return (
		<svg
			aria-hidden="true"
			width="13"
			height="13"
			viewBox="0 0 16 16"
			fill="none"
			style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
		>
			<path
				d={down ? "M8 2.5v10.75m-4-4 4 4 4-4" : "M4 12l8-8M5 4h7v7"}
				stroke="currentColor"
				strokeWidth="1.5"
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
		</svg>
	);
}

export function RahlLanding() {
	return (
		<div className="rahl-concept">
			<a className="skip-link" href="#landing-main">
				Skip to content
			</a>
			<header>
				<div className="top">
					<a href="https://github.com/Rabtx/school-os">
						Open-source school software <Arrow />
					</a>
				</div>
				<nav className="wrap" aria-label="Main navigation">
					<Link className="lockup" href="/landing" aria-label="Rahl home">
						<Image
							src="/brand/rahl/rahl-lockup-light.svg"
							width={105}
							height={34}
							alt="Rahl"
							priority
						/>
					</Link>
					<div className="nav-main">
						<a href="#product">Product</a>
						<a href="#how">How it works</a>
						<a href="https://github.com/Rabtx/school-os">Open source</a>
					</div>
					<div className="nav-end">
						<Link href="/login">Sign in</Link>
						<Link className="button" href="/register">
							Get started <Arrow />
						</Link>
					</div>
				</nav>
			</header>
			<main id="landing-main" tabIndex={-1}>
				<section className="hero" aria-labelledby="page-title">
					<div className="intro">
						<div className="eyebrow">School operations</div>
						<h1 id="page-title">
							<span>One place to run</span>
							<span>the school day.</span>
						</h1>
						<p className="sub">
							From the first scan at the gate to the last assignment, Rahl keeps attendance, school
							records, and homework together.
						</p>
						<div className="actions">
							<Link className="button" href="/register">
								Set up your school <Arrow />
							</Link>
							<a className="quiet" href="#how">
								See how it works <Arrow down />
							</a>
						</div>
					</div>
					<div id="product" className="gallery wrap" aria-label="Illustrative product views">
						<div className="tile gate">
							<div className="mini idcard">
								<div className="idhead">
									<strong>Juniper School</strong>
									<Image src="/brand/rahl/rahl-mark-light.svg" width={22} height={18} alt="" />
								</div>
								<div className="idbody">
									<div className="avatar">AM</div>
									<div>
										<b>Ari M.</b>
										<span className="tiny">Grade 6 · Student ID</span>
									</div>
								</div>
								<svg className="qr" viewBox="0 0 40 40" aria-hidden="true">
									<g fill="#20211b">
										<path
											fillRule="evenodd"
											d="M1 1h13v13H1zM4 4v7h7V4zM26 1h13v13H26zM29 4v7h7V4zM1 26h13v13H1zM4 29v7h7v-7z"
										/>
										<path d="M6 6h3v3H6zm25 0h3v3h-3zM6 31h3v3H6zm11-29h5v6h-5zm0 8h7v4h-7zm-2 7h5v7h-5zm8-2h4v5h-4zm6 2h8v4h-8zM3 17h8v5H3zm17 7h7v5h-7zm10 0h7v6h-7zm-14 8h5v6h-5zm9 0h6v4h-6zm8 1h6v6h-6z" />
									</g>
								</svg>
							</div>
							<div className="mini scan">
								<span className="check">✓</span>
								<div>
									<b>Arrival recorded</b>
									<span className="tiny">North gate · 7:54 AM</span>
								</div>
							</div>
							<div className="label">
								<i>1</i> Gate check-in
							</div>
						</div>
						<div className="tile roll">
							<div className="mini attendance">
								<div className="minihead">
									<b>Class register</b>
									<span className="date">Grade 6A</span>
								</div>
								<div className="r">
									Ari M.<em>Present</em>
								</div>
								<div className="r">
									Sam R.<em>Present</em>
								</div>
								<div className="r">
									Noor K.<em className="late">Late</em>
								</div>
								<div className="save">Roll saved</div>
							</div>
							<div className="label">
								<i>2</i> Classroom attendance
							</div>
						</div>
						<div className="tile plan">
							<div className="sheets">
								<div className="sheet back"></div>
								<div className="sheet">
									<h3>Class planner</h3>
									<div className="days">
										<span>
											MON<b>14</b>
										</span>
										<span>
											TUE<b>15</b>
										</span>
										<span>
											WED<b>16</b>
										</span>
									</div>
									<div className="task">Math · Fractions quiz</div>
									<span className="tiny">Wed 16 · Grade 6A</span>
								</div>
							</div>
							<div className="label">
								<i>3</i> Class planning
							</div>
						</div>
						<div className="tile family">
							<div className="phone">
								<div className="ph-title">
									<Image src="/brand/rahl/rahl-mark-light.svg" width={22} height={18} alt="" />
									<span>Juniper School</span>
								</div>
								<h3>Homework</h3>
								<span className="tiny">Grade 6A · This week</span>
								<div className="ph-home">
									Read chapter 4<span className="tiny">English · Due tomorrow</span>
								</div>
								<div className="ph-home">
									Practice fractions<span className="tiny">Math · Due Friday</span>
								</div>
							</div>
							<div className="label">
								<i>4</i> Family portal
							</div>
						</div>
					</div>
					<div className="gallery-note">Illustrative views with sample school records.</div>
				</section>
				<section className="work wrap" id="how" aria-labelledby="workflow-title">
					<div className="intro">
						<div className="eyebrow">How it works</div>
						<h2 id="workflow-title">
							From the gate
							<br />
							to the front office.
						</h2>
						<p className="sub">
							Teachers take roll. The office sees the school-wide picture without collecting another
							register.
						</p>
					</div>
					<SchoolDayPreview />
				</section>
			</main>
			<footer className="wrap">
				<span>Rahl · Open-source school software</span>
				<div className="foot-links">
					<Link href="/about">About</Link>
					<Link href="/pricing">Pricing</Link>
					<a href="https://github.com/Rabtx/school-os">
						GitHub <Arrow />
					</a>
				</div>
			</footer>
		</div>
	);
}

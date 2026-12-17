"use client";

import { useState } from "react";
import styles from "../styles/rahl.module.css";

const roles = [
	{
		id: "office",
		label: "School leaders",
		title: "Know what needs attention.",
		description:
			"See attendance across classes, look up student records, and review late or absent students from the school dashboard.",
		screen: "Attendance report",
		rows: [
			{ label: "Class 7A", detail: "18 present · 1 absent" },
			{ label: "Class 7B", detail: "10 present · 2 late" },
			{ label: "Main gate", detail: "Last check-in · 08:42" },
		],
	},
	{
		id: "teacher",
		label: "Teachers",
		title: "Get back to teaching.",
		description:
			"Open your class roster, take roll, and keep homework and assessment results with the rest of the class’s work.",
		screen: "Class 7A · Roll call",
		rows: [
			{ label: "Areeba R.", detail: "Present · 08:12" },
			{ label: "Sami K.", detail: "Present · 08:18" },
			{ label: "Zoya M.", detail: "Absent" },
		],
	},
	{
		id: "family",
		label: "Families",
		title: "See what’s happening at school.",
		description:
			"Look up your child’s attendance, see what homework is due, and find their student ID card in the web parent portal.",
		screen: "My children · Areeba R.",
		rows: [
			{ label: "Attendance", detail: "Present · 08:12" },
			{ label: "Math homework", detail: "Due tomorrow" },
			{ label: "Student ID card", detail: "Class 7A" },
		],
	},
] as const;

type RoleId = (typeof roles)[number]["id"];

export function RahlRoles() {
	const [selected, setSelected] = useState<RoleId>("office");
	const active = roles.find((role) => role.id === selected) ?? roles[0];

	return (
		<div className={styles.rolePicker}>
			<fieldset className={styles.roleOptions}>
				<legend className={styles.srOnly}>Choose a school role</legend>
				{roles.map(({ id, label }) => (
					<label className={styles.roleOption} key={id}>
						<input
							className={styles.srOnly}
							type="radio"
							name="rahl-role"
							value={id}
							checked={selected === id}
							aria-controls="rahl-role-view"
							onChange={() => setSelected(id)}
						/>
						{label}
					</label>
				))}
			</fieldset>
			<div id="rahl-role-view" className={styles.roleView} aria-labelledby="rahl-role-headline">
				<div className={styles.roleCopy}>
					<h3 id="rahl-role-headline">{active.title}</h3>
					<p>{active.description}</p>
				</div>
				<div className={styles.roleSample}>
					<div className={styles.roleSampleHead}>
						<strong>{active.screen}</strong>
						<span>SAMPLE</span>
					</div>
					<dl>
						{active.rows.map(({ label, detail }) => (
							<div key={label}>
								<dt>{label}</dt>
								<dd>{detail}</dd>
							</div>
						))}
					</dl>
				</div>
			</div>
		</div>
	);
}

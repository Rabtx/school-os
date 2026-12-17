"use client";

import { useState } from "react";

const steps = [
	{
		id: "gate",
		time: "07:54",
		title: "Scan in at the gate",
		copy: "A student ID scan records the arrival.",
		heading: "Gate arrivals",
		context: "Juniper School · North gate",
		rows: [
			["Ari M. · Grade 6A", "7:54 AM"],
			["Sam R. · Grade 6A", "7:56 AM"],
			["Noor K. · Grade 6A", "7:59 AM"],
		],
	},
	{
		id: "classroom",
		time: "08:05",
		title: "Take roll in class",
		copy: "The teacher checks the roster and saves attendance.",
		heading: "Class register",
		context: "Juniper School · Grade 6A",
		rows: [
			["Ari M.", "Present"],
			["Sam R.", "Present"],
			["Noor K.", "Late"],
		],
	},
	{
		id: "office",
		time: "08:15",
		title: "Check attendance from the office",
		copy: "See late and missing marks across classes.",
		heading: "School attendance",
		context: "Juniper School · Today",
		rows: [
			["Grade 6A", "Roll saved"],
			["Grade 6B", "Awaiting roll"],
		],
	},
] as const;

export function SchoolDayPreview() {
	const [active, setActive] = useState<(typeof steps)[number]["id"]>("office");
	const step = steps.find((item) => item.id === active) ?? steps[2];

	return (
		<div className="pair">
			<fieldset className="lines">
				<legend className="sr-only">Explore the school day</legend>
				{steps.map((item) => (
					<label className="line" key={item.id}>
						<input
							type="radio"
							name="school-day-preview"
							checked={active === item.id}
							onChange={() => setActive(item.id)}
							aria-controls="school-day-panel"
						/>
						<small aria-hidden="true">{item.time}</small>
						<span>
							<strong className="line-title">{item.title}</strong>
							<span className="line-copy">{item.copy}</span>
						</span>
					</label>
				))}
			</fieldset>

			<div className="office" aria-live="polite" id="school-day-panel">
				<div className="mini office-ui">
					<div className="minihead">
						<b>{step.heading}</b>
						<span className="date">{step.context}</span>
					</div>
					{step.id === "office" && (
						<div className="summary">
							<div>
								<b>24</b> Present
							</div>
							<div>
								<b>2</b> Late
							</div>
							<div>
								<b>1</b> Absent
							</div>
						</div>
					)}
					<div className="preview-rows">
						{step.rows.map(([name, status]) => (
							<div className="r" key={name}>
								{name}
								<em
									className={status === "Late" || status === "Awaiting roll" ? "late" : undefined}
								>
									{status}
								</em>
							</div>
						))}
					</div>
					<p className="preview-caption">Sample school records</p>
				</div>
			</div>
		</div>
	);
}

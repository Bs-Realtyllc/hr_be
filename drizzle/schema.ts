import { mysqlTable, primaryKey, bigint, varchar, smallint, int, timestamp, index, foreignKey, mysqlEnum, date, text, unique, decimal, tinyint, boolean, json, datetime, year, time, AnyMySqlColumn } from "drizzle-orm/mysql-core"
import { sql } from "drizzle-orm"

// Partitioned by RANGE COLUMNS(created_at) — see drizzle/migrations/0018_log_tables_partitioning.sql
// and src/pkg/maintainLogPartitions.ts. Drizzle doesn't know about the partitions: never run
// `drizzle-kit push` against this table, and review generated migrations that touch it.
export const accessLog = mysqlTable("access_log", {
	id: bigint({ mode: "number" }).autoincrement().notNull(),
	traceId: varchar("trace_id", { length: 36 }).notNull(),
	employeeId: bigint("employee_id", { mode: "number" }),
	endpoint: varchar({ length: 255 }).notNull(),
	method: varchar({ length: 10 }).notNull(),
	ipAddress: varchar("ip_address", { length: 45 }),
	responseStatus: smallint("response_status").notNull(),
	responseDurationMs: int("response_duration_ms"),
	userAgent: varchar("user_agent", { length: 500 }),
	requestTimestamp: timestamp("request_timestamp", { mode: "date" }),
	createdAt: datetime("created_at", { mode: "date" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
},
(table) => [
	primaryKey({ columns: [table.id, table.createdAt], name: "access_log_id" }),
	index("idx_access_trace").on(table.traceId),
	index("idx_access_employee_created").on(table.employeeId, table.createdAt),
]);
export type AccessLog = typeof accessLog.$inferSelect;
export type NewAccessLog = typeof accessLog.$inferInsert;

// Singleton settings row, same pattern as google_settings — the app always
// reads/updates whichever row exists rather than enforcing a single id.
// Events on the /calendar page (team lunch, town hall, ...). Not the same as
// culture_events (birthdays/anniversaries) or meetings (Google Calendar).
export const calendarEvents = mysqlTable("calendar_events", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 255 }).notNull(),
	description: text(),
	startDatetime: datetime("start_datetime", { mode: 'string'}).notNull(),
	endDatetime: datetime("end_datetime", { mode: 'string'}).notNull(),
	eventType: mysqlEnum("event_type", ['in-person','online']).notNull(),
	location: varchar({ length: 255 }),
	meetLink: varchar("meet_link", { length: 500 }),
	livekitRoomName: varchar("livekit_room_name", { length: 255 }),
	attendees: json().$type<string[]>(),
	// IANA zone the times were entered in (e.g. "America/New_York"). Times are
	// stored in UTC; this only lets the edit form reopen in that zone.
	timeZone: varchar("time_zone", { length: 64 }),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	index("idx_calendar_events_start").on(table.startDatetime),
	index("idx_calendar_events_created_by").on(table.createdBy),
	primaryKey({ columns: [table.id], name: "calendar_events_id"}),
]);
export type CalendarEvent = typeof calendarEvents.$inferSelect;
export type NewCalendarEvent = typeof calendarEvents.$inferInsert;

export const companySettings = mysqlTable("company_settings", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 150 }),
	email: varchar({ length: 150 }),
	website: varchar({ length: 255 }),
	// Company-wide default working hours — Nepal time, same as every other
	// attendance timestamp in this app. Always both set or both null; "late"
	// is only ever computed against workStart, workEnd exists so the shape
	// matches every reference HR tool (BambooHR/Deputy) rather than being a
	// single lopsided field, and because an end time becomes load-bearing
	// the moment overtime or an expected-hours report gets built later.
	workStart: time("work_start"),
	workEnd: time("work_end"),
	lateGraceMinutes: int("late_grace_minutes").default(15),
	// Work policy (Settings → Work Week; written only by /work-policy, not /company).
	// Comma-separated JS day numbers that are the weekly day off: 0 = Sunday … 6 = Saturday.
	weeklyOffDays: varchar("weekly_off_days", { length: 20 }).default('6').notNull(),
	// Approved overtime hours per employee per month before the overtime report flags them.
	overtimeCapHours: int("overtime_cap_hours").default(40).notNull(),
	// Attendance below this percentage is flagged in the Attendance Summary report.
	attendanceThresholdPct: int("attendance_threshold_pct").default(85).notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	updatedBy: int("updated_by"),
},
(table) => [
	primaryKey({ columns: [table.id], name: "company_settings_id"}),
]);
export type CompanySettings = typeof companySettings.$inferSelect;
export type NewCompanySettings = typeof companySettings.$inferInsert;

export const cultureEvents = mysqlTable("culture_events", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 200 }).notNull(),
	eventType: mysqlEnum("event_type", ['birthday','anniversary','team_event','milestone']).notNull(),
	employeeId: int("employee_id").references(() => employees.id, { onDelete: "set null" } ),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	eventDate: date("event_date", { mode: 'string' }).notNull(),
	description: text(),
	slackNotified: boolean("slack_notified").default(false),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("employee_id").on(table.employeeId),
	index("idx_culture_events_date").on(table.eventDate),
	primaryKey({ columns: [table.id], name: "culture_events_id"}),
]);
export type CultureEvent = typeof cultureEvents.$inferSelect;
export type NewCultureEvent = typeof cultureEvents.$inferInsert;

export const departments = mysqlTable("departments", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	isActive: boolean("is_active").default(true),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "departments_id"}),
	unique("name").on(table.name),
]);
export type Department = typeof departments.$inferSelect;
export type NewDepartment = typeof departments.$inferInsert;

export const designations = mysqlTable("designations", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 100 }).notNull(),
	departmentId: int("department_id").references(() => departments.id, { onDelete: "set null" } ),
	isActive: boolean("is_active").default(true),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("department_id").on(table.departmentId),
	primaryKey({ columns: [table.id], name: "designations_id"}),
	unique("title").on(table.title),
]);
export type Designation = typeof designations.$inferSelect;
export type NewDesignation = typeof designations.$inferInsert;

export const emailSettings = mysqlTable("email_settings", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	smtpHost: varchar("smtp_host", { length: 255 }).default('smtp.gmail.com').notNull(),
	smtpPort: int("smtp_port").default(587).notNull(),
	smtpUser: varchar("smtp_user", { length: 255 }).notNull(),
	smtpPass: varchar("smtp_pass", { length: 255 }).notNull(),
	smtpFrom: varchar("smtp_from", { length: 255 }),
	defaultTo: text("default_to"),
	defaultCc: text("default_cc"),
	defaultBcc: text("default_bcc"),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	primaryKey({ columns: [table.id], name: "email_settings_id"}),
	unique("employee_id").on(table.employeeId),
]);
export type EmailSettingsRow = typeof emailSettings.$inferSelect;
export type NewEmailSettings = typeof emailSettings.$inferInsert;

export const employeeClockPauses = mysqlTable("employee_clock_pauses", {
	id: int().autoincrement().notNull(),
	clockId: int("clock_id").notNull().references(() => employeeDailyClock.id, { onDelete: "cascade" } ),
	pause: timestamp({ mode: 'date' }).defaultNow(),
	resume: timestamp({ mode: 'date' }),
	reason: varchar({ length: 255 }),
	source: mysqlEnum("source", ['manual', 'idle_auto']).default('manual').notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	index("clock_id").on(table.clockId),
	primaryKey({ columns: [table.id], name: "employee_clock_pauses_id"}),
]);

export const employeeCompensationHistory = mysqlTable("employee_compensation_history", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	salary: decimal({ precision: 10, scale: 2 }).notNull(),
	payFrequency: mysqlEnum("pay_frequency", ['monthly','biweekly','weekly']).default('monthly').notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	effectiveFrom: date("effective_from", { mode: 'string' }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	effectiveTo: date("effective_to", { mode: 'string' }),
	changeReason: varchar("change_reason", { length: 255 }),
	changedBy: int("changed_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("idx_employee_comp_history_employee").on(table.employeeId, table.effectiveFrom),
	index("changed_by").on(table.changedBy),
	primaryKey({ columns: [table.id], name: "employee_compensation_history_id"}),
]);
export type EmployeeCompensationHistory = typeof employeeCompensationHistory.$inferSelect;
export type NewEmployeeCompensationHistory = typeof employeeCompensationHistory.$inferInsert;

export const employeeDailyClock = mysqlTable("employee_daily_clock", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	clockIn: timestamp("clock_in", { mode: 'date' }).defaultNow(),
	clockOut: timestamp("clock_out", { mode: 'date' }),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	clockDate: date("clock_date", { mode: 'string' }).default(sql`(curdate())`),
	clockInLat: decimal("clock_in_lat", { precision: 9, scale: 6, mode: "number" }),
	clockInLng: decimal("clock_in_lng", { precision: 9, scale: 6, mode: "number" }),
	// Null for shifts closed by the stale-shift auto-close job — there's no
	// real clock-out report to attach a location to.
	clockOutLat: decimal("clock_out_lat", { precision: 9, scale: 6, mode: "number" }),
	clockOutLng: decimal("clock_out_lng", { precision: 9, scale: 6, mode: "number" }),
	// 1 while the shift is open (clock_out IS NULL), NULL once it's closed.
	// A unique index on (employee_id, open_flag) then enforces "at most one
	// open shift per employee" at the database level — MySQL treats every
	// NULL as distinct, so any number of closed shifts stay unconstrained.
	openFlag: tinyint("open_flag").generatedAlwaysAs(sql`(case when \`clock_out\` is null then 1 else null end)`, { mode: 'stored' }),
	// True when clock_out was guessed by the stale-shift auto-close job (or a
	// one-off manual cleanup), not actually reported by the employee — so
	// anything that derives real hours worked from this row (overtime
	// verification, reports) knows the baseline itself is uncertain here.
	clockOutEstimated: boolean("clock_out_estimated").default(false).notNull(),
	// Where the shift was started — web clock-ins require geolocation,
	// desktop tracker clock-ins don't (no real GPS hardware, activity/
	// screenshots are the trust signal instead).
	source: mysqlEnum("source", ['web', 'desktop']).default('web').notNull(),
	// Ground truth for the "still working?" idle prompt, not just an event
	// payload — any client (web, a different desktop session, one that was
	// offline when the prompt fired) can always reconstruct "is it showing,
	// and how much time is left" from this row alone. Null/null means no
	// prompt is currently active. Cleared on confirm, auto-pause, or
	// clock-out, same as the pause/resume fields below.
	idlePromptStartedAt: timestamp("idle_prompt_started_at", { mode: 'date' }),
	idlePromptResponseSeconds: int("idle_prompt_response_seconds"),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "employee_daily_clock_id"}),
	// Split shifts are allowed (multiple closed shifts per employee per day);
	// kept as a plain index (not unique) since employee_id is still an FK column.
	index("employee_daily_clock_employee_id_idx").on(table.employeeId),
	// Attendance reports read a date range for a set of employees.
	index("idx_employee_daily_clock_employee_date").on(table.employeeId, table.clockDate),
	unique("one_open_shift_per_employee").on(table.employeeId, table.openFlag),
]);

export const employeeDocuments = mysqlTable("employee_documents", {
	id: int().autoincrement().notNull(),
	empId: int("emp_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	url: varchar({ length: 255 }),
	name: varchar({ length: 100 }).notNull(),
	filename: varchar({ length: 255 }).notNull(),
},
(table) => [
	index("idx_employee_documents_emp_name").on(table.empId, table.name),
	primaryKey({ columns: [table.id], name: "employee_documents_id"}),
]);
export type EmployeeDocument = typeof employeeDocuments.$inferSelect;
export type NewEmployeeDocument = typeof employeeDocuments.$inferInsert;


export type EducationInfoEntry = {
	education_level: string;
	institution_name: string;
	field_of_study: string;
	still_enrolled: boolean;
	graduation_date: string | null; // 'YYYY-MM-DD'
	certificate: string | null; // stored file path/url, null if none uploaded
};
export type PreviousExperienceEntry= {
	company: string;
	role: string;
	start_date: string;
	end_date: string | null;
	employment_type: 'part-time'|'full-time';
	work_location: 'remote'| 'onsite'| 'hybrid';
	description: string | null;
	experience_letter: string | null;
	still_working: boolean;
}
export const employeeOnboardingProfile = mysqlTable("employee_onboarding_profile", {
	//1. PERSONAL INFORMATION
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	dob: date({ mode: 'string' }),
	gender: mysqlEnum(['male','female','other','prefer_not_to_say']),
	nationality: varchar({length: 40}),
	email: varchar({ length: 150 }).notNull(),
	phone: varchar({ length: 20 }),
	currentAddress: varchar("current_address", { length: 60 }),
	permanentAddress: varchar("permanent_address", { length: 60 }),
	linkedinUrl: varchar("linkedin_url", { length: 255 }),
	githubUrl: varchar("github_url", { length: 255 }),
	portfolioUrl: varchar("portfolio_url", { length: 255 }),
	//2. EDUCATIONAL INFORMATION
	educationInfo: json("education_info").$type<EducationInfoEntry[] | null>(),
	//3. PREVIOUS EXPERIENCE INFORMATION
	previousExperienceInfo: json("previous_experience_info").$type<PreviousExperienceEntry[]| null>(),

	//4. EMERGENCY CONTACT
	emergencyContactName: varchar("emergency_contact_name", { length: 150 }),
	emergencyContactRelation: varchar("emergency_contact_relation", {length: 30}),
	emergencyContactPhone: varchar("emergency_contact_phone", {length: 20}),
	emergencyContactEmail: varchar("emergency_contact_email", {length: 150}),
	emergencyContactAddress: varchar("emergency_contact_address", {length: 60}),
	//5. UPLOAD DOCUMENTS
	photoPath: varchar("photo_path", { length: 255 }),
	idFrontPath: varchar("id_front_path", { length: 255 }),
	idBackPath: varchar("id_back_path", { length: 255 }),
	panFrontPath: varchar("pan_front_path", { length: 255 }),
	panBackPath: varchar("pan_back_path", { length: 255 }),
	additionalDocumentPath: varchar("additional_document_path", { length: 255 }),
	//6. OTHER DOCUMENTS
	contractPath: varchar("contract_path", { length: 255 }),
	// otherDocumentPath: varchar("other_document_path", { length: 255 }),
	otherDocumentPaths: json("other_document_paths").$type<string[] | null>(),

	confirmed: boolean("confirmed").default(false),

	isActive: boolean("is_active").default(true),
	role: mysqlEnum(['intern','employee','admin']).notNull(),
	source: varchar({ length: 20 }).default('manual').notNull(),
	sourceApplicationId: varchar("source_application_id", { length: 100 }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "employee_onboarding_profile_id"}),
	unique("email").on(table.email),
	unique("uq_onboarding_source_application").on(table.sourceApplicationId),
]);
export type EmployeeOnboardingProfile = typeof employeeOnboardingProfile.$inferSelect;
export type NewEmployeeOnboardingProfile = typeof employeeOnboardingProfile.$inferInsert;

export const employeeTaxProfiles = mysqlTable("employee_tax_profiles", {
	id: int().autoincrement().notNull(),
	panNo: varchar({ length: 50 }).notNull(),
	month: tinyint().notNull(),
	year: smallint().notNull(),
	amount: decimal({ precision: 10, scale: 2 }),
	taxAmount: decimal("tax_amount", { precision: 10, scale: 2 }),
	taxPerc: decimal("tax_perc", { precision: 5, scale: 2 }),
},
(table) => [
	primaryKey({ columns: [table.id], name: "employee_tax_profiles_id"}),
	unique("uq_employee_tax_profiles_pan_month_year").on(table.panNo, table.month, table.year),
]);
export type EmployeeTaxProfile = typeof employeeTaxProfiles.$inferSelect;
export type NewEmployeeTaxProfile = typeof employeeTaxProfiles.$inferInsert;

export const employees = mysqlTable("employees", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	gender: mysqlEnum(['male','female','other','prefer_not_to_say']),
	email: varchar({ length: 150 }).notNull(),
	secondaryEmail: varchar("secondary_email", { length: 150 }),
	phone: varchar({ length: 20 }),
	// emergencyContact: varchar("emergency_contact", { length: 150 }),
	designationId: int("designation_id").references(() => designations.id, { onDelete: "set null" } ),
	departmentId: int("department_id").references(() => departments.id, { onDelete: "set null" } ),
	managerId: int("manager_id"),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	dob: date({ mode: 'string' }),
	githubUrl: varchar("github_url", { length: 255 }),
	// address: text(),
	discordUsername: varchar("discord_username", { length: 100 }),
	panNo: varchar({ length: 50 }),
	timezone: varchar({ length: 50 }).default('UTC'),
	workHours: varchar("work_hours", { length: 50 }).default('9 AM - 5 PM'),
	role: mysqlEnum(['admin','lead','employee','intern']).default('employee').notNull(),
	passwordHash: varchar("password_hash", { length: 255 }),
	salary: decimal({ precision: 10, scale: 2 }),
	payFrequency: mysqlEnum("pay_frequency", ['monthly','biweekly','weekly']).default('monthly'),
	// Pay run: which retirement fund the employee contributes to (decides PF vs SSF deductions),
	// and which tax slab set applies (Nepal has separate single / married slabs).
	retirementScheme: mysqlEnum("retirement_scheme", ['none','pf','ssf']).default('none').notNull(),
	maritalStatus: mysqlEnum("marital_status", ['single','married']).default('single').notNull(),
	status: mysqlEnum(['onboarding','active','on_leave','probation','offboarding','terminated']).default('active').notNull(),
	// Internship length in days for the Intern Duration report; null = the default 90.
	// HR raises it to extend an internship (e.g. 120).
	internshipDays: int("internship_days"),
	// Where the internship stands. Null for anyone who was never an intern; for an
	// intern, null reads as 'active'. 'converted' = became an employee.
	internshipStatus: mysqlEnum("internship_status", ['active', 'completed', 'converted', 'terminated']),
	leavePolicyAccepted: boolean("leave_policy_accepted").default(false),
	leavePolicyAcceptedAt: timestamp("leave_policy_accepted_at", { mode: 'date' }),
	twoFactorEnabled: boolean("two_factor_enabled").default(false).notNull(),
	twoFactorSecret: varchar("two_factor_secret", { length: 255 }),
	twoFactorBackupCodes: json("two_factor_backup_codes"),
	// Last "Setup later" on the post-login 2FA prompt; the prompt is hidden for 30 days after it.
	twoFactorPromptDismissedAt: timestamp("two_factor_prompt_dismissed_at", { mode: 'date' }),
	// Set the first time the user leaves the post-login /welcome page; null = show it.
	welcomeSeenAt: timestamp("welcome_seen_at", { mode: 'date' }),

	//new columns - Nov 13th, 2026 -- to map onboarding profile after accept.
	// Company ID shown to people, e.g. GITGI-001; set when the employee is created (src/pkg/employeeCode.ts).
	employeeId: varchar('employee_id',{length:20}),
	// Interns are identified by role = 'intern', so the API reports 'intern' for them whatever is stored here.
	employeeType: mysqlEnum("employee_type", ['full-time','part-time']).default('full-time').notNull(),
	nationality: varchar({length: 40}),
	currentAddress: varchar("current_address", { length: 60 }),
	permanentAddress: varchar("permanent_address", { length: 60 }),
	emergencyContactName: varchar("emergency_contact_name", { length: 150 }),
	emergencyContactRelation: varchar("emergency_contact_relation", {length: 30}),
	emergencyContactPhone: varchar("emergency_contact_phone", {length: 20}),
	emergencyContactEmail: varchar("emergency_contact_email", {length: 150}),
	emergencyContactAddress: varchar("emergency_contact_address", {length: 60}),
	workLocation: mysqlEnum("work_location", ["remote", "onsite", "hybrid"]).default("onsite"),
	accountHolderName: varchar("account_holder_name", {length: 100}),
	accountNumber: varchar("account_number", {length: 50}),
	bankName: varchar("bank_name", {length:50}),
	bankBranchName: varchar("bank_branch_name", {length:50}),
	accountType: varchar("account_type", {length:50}),
	linkedinUrl: varchar("linkedin_url", { length: 255 }),
	portfolioUrl: varchar("portfolio_url", { length: 255 }),
	educationInfo: json("education_info").$type<EducationInfoEntry[] | null>(),
	previousExperienceInfo: json("previous_experience_info").$type<PreviousExperienceEntry[]| null>(),
},
(table) => [
	index("manager_id").on(table.managerId),
	foreignKey({
			columns: [table.managerId],
			foreignColumns: [table.id],
			name: "employees_ibfk_1"
		}).onDelete("set null"),
	primaryKey({ columns: [table.id], name: "employees_id"}),
	unique("email").on(table.email),
	unique("discord_username").on(table.discordUsername),
	unique("panNo").on(table.panNo),
]);
export type Employee = typeof employees.$inferSelect;
export type NewEmployee = typeof employees.$inferInsert;

export const feedbackNotes = mysqlTable("feedback_notes", {
	id: int().autoincrement().notNull(),
	fromEmployeeId: int("from_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	toEmployeeId: int("to_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	feedbackType: mysqlEnum("feedback_type", ['praise','constructive','peer','manager']).default('praise'),
	visibility: mysqlEnum(['public','private']).default('public'),
	message: text().notNull(),
	projectId: int("project_id").references(() => projects.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("from_employee_id").on(table.fromEmployeeId),
	index("to_employee_id").on(table.toEmployeeId),
	index("project_id").on(table.projectId),
	primaryKey({ columns: [table.id], name: "feedback_notes_id"}),
]);
export type FeedbackNote = typeof feedbackNotes.$inferSelect;
export type NewFeedbackNote = typeof feedbackNotes.$inferInsert;

export type FormFieldConfig = {
	name: string;      // field key, e.g. "dob", "institution_name"
	required: boolean;
	// future examples: label?: string; type?: 'text' | 'date' | 'file'; maxLength?: number;
};
export const formsLayout = mysqlTable("forms_layout", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 255 }).notNull(), // e.g. "intern_onboard_personal"
	data: json("data").$type<FormFieldConfig[] | null>().notNull(),
	updatedAt: timestamp("updated_at").defaultNow().onUpdateNow().notNull(),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	primaryKey({ columns: [table.id], name: "forms_layout_id" }),
	unique("name").on(table.name),
]);

export const goals = mysqlTable("goals", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	category: mysqlEnum(['individual','team','company']).default('individual'),
	metricUnit: varchar("metric_unit", { length: 30 }).default('%'),
	targetValue: decimal("target_value", { precision: 12, scale: 2 }).default('100.00'),
	currentValue: decimal("current_value", { precision: 12, scale: 2 }).default('0.00'),
	weight: int().default(3),
	status: mysqlEnum(['not_started','in_progress','at_risk','completed','missed']).default('not_started'),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	dueDate: date("due_date", { mode: 'string' }),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	index("created_by").on(table.createdBy),
	primaryKey({ columns: [table.id], name: "goals_id"}),
]);
export type Goal = typeof goals.$inferSelect;
export type NewGoal = typeof goals.$inferInsert;

export const googleSettings = mysqlTable("google_settings", {
	id: int().autoincrement().notNull(),
	refreshToken: text("refresh_token"),
	accessToken: text("access_token"),
	tokenExpiry: datetime("token_expiry", { mode: 'date' }),
	channelId: varchar("channel_id", { length: 255 }),
	resourceId: varchar("resource_id", { length: 255 }),
	channelExpiry: datetime("channel_expiry", { mode: 'date' }),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "google_settings_id"}),
]);
export type GoogleSettingsRow = typeof googleSettings.$inferSelect;
export type NewGoogleSettings = typeof googleSettings.$inferInsert;

export const holidays = mysqlTable("holidays", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 150 }).notNull(),
	message: text(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	holidayDate: date("holiday_date", { mode: 'string' }).notNull(),
	year: year().notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	primaryKey({ columns: [table.id], name: "holidays_id"}),
	unique("holiday_date").on(table.holidayDate),
]);
export type Holiday = typeof holidays.$inferSelect;
export type NewHoliday = typeof holidays.$inferInsert;

export const inboxCategories = mysqlTable("inbox_categories", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	position: int().default(0).notNull(),
	createdBy: int("created_by"),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "inbox_categories_id"}),
]);
export type InboxCategory = typeof inboxCategories.$inferSelect;

export const inboxChannelMembers = mysqlTable("inbox_channel_members", {
	id: int().autoincrement().notNull(),
	channelId: int("channel_id").notNull().references(() => inboxChannels.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	role: mysqlEnum(['admin','member','readonly']).default('member').notNull(),
	joinedAt: timestamp("joined_at", { mode: 'date' }).defaultNow(),
	lastReadAt: timestamp("last_read_at", { mode: 'date' }),
},
(table) => [
	index("idx_ch_member_emp").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "inbox_channel_members_id"}),
	unique("uq_ch_member").on(table.channelId, table.employeeId),
]);
export type InboxChannelMember = typeof inboxChannelMembers.$inferSelect;

export const inboxChannels = mysqlTable("inbox_channels", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 100 }).notNull(),
	type: mysqlEnum(['text','voice','announcement']).default('text').notNull(),
	category: mysqlEnum(['text','voice']).default('text').notNull(),
	description: varchar({ length: 500 }),
	position: int().default(0).notNull(),
	createdAt: datetime("created_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	updatedAt: datetime("updated_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	createdBy: int("created_by"),
	updatedBy: int("updated_by"),
	requiredRole: mysqlEnum("required_role", ['admin','lead','employee','intern']).default('intern').notNull(),
	isArchived: tinyint("is_archived").default(0).notNull(),
	categoryId: int("category_id"),
	isPrivate: tinyint("is_private").default(0).notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "inbox_channels_id"}),
]);
export type InboxChannel = typeof inboxChannels.$inferSelect;
export type NewInboxChannel = typeof inboxChannels.$inferInsert;

export const inboxDmMessages = mysqlTable("inbox_dm_messages", {
	id: int().autoincrement().notNull(),
	fromEmployeeId: int("from_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	toEmployeeId: int("to_employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	content: text().notNull(),
	isEdited: tinyint("is_edited").default(0).notNull(),
	isRead: tinyint("is_read").default(0).notNull(),
	createdAt: datetime("created_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	updatedAt: datetime("updated_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	deletedAt: datetime("deleted_at", { mode: 'date' }),
},
(table) => [
	index("from_employee_id").on(table.fromEmployeeId),
	index("to_employee_id").on(table.toEmployeeId),
	primaryKey({ columns: [table.id], name: "inbox_dm_messages_id"}),
]);
export type InboxDmMessage = typeof inboxDmMessages.$inferSelect;
export type NewInboxDmMessage = typeof inboxDmMessages.$inferInsert;

export const inboxMessageReactions = mysqlTable("inbox_message_reactions", {
	id: int().autoincrement().notNull(),
	messageId: int("message_id").notNull().references(() => inboxMessages.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	emoji: varchar({ length: 12 }).notNull(),
	createdAt: datetime("created_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "inbox_message_reactions_id"}),
	unique("uq_reaction").on(table.messageId, table.employeeId, table.emoji),
]);
export type InboxReaction = typeof inboxMessageReactions.$inferSelect;
export type NewInboxReaction = typeof inboxMessageReactions.$inferInsert;

export const inboxMessages = mysqlTable("inbox_messages", {
	id: int().autoincrement().notNull(),
	channelId: int("channel_id").notNull().references(() => inboxChannels.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	content: text().notNull(),
	isEdited: tinyint("is_edited").default(0).notNull(),
	isPinned: tinyint("is_pinned").default(0).notNull(),
	replyToId: int("reply_to_id"),
	createdAt: datetime("created_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	updatedAt: datetime("updated_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
	deletedAt: datetime("deleted_at", { mode: 'date' }),
	replyToContent: varchar("reply_to_content", { length: 500 }),
	replyToAuthor: varchar("reply_to_author", { length: 100 }),
},
(table) => [
	index("channel_id").on(table.channelId),
	index("employee_id").on(table.employeeId),
	index("reply_to_id").on(table.replyToId),
	foreignKey({
			columns: [table.replyToId],
			foreignColumns: [table.id],
			name: "inbox_messages_ibfk_3"
		}).onDelete("set null"),
	primaryKey({ columns: [table.id], name: "inbox_messages_id"}),
]);
export type InboxMessage = typeof inboxMessages.$inferSelect;
export type NewInboxMessage = typeof inboxMessages.$inferInsert;

export const inboxNotificationPrefs = mysqlTable("inbox_notification_prefs", {
	id: int().autoincrement().notNull(),
	channelId: int("channel_id").notNull().references(() => inboxChannels.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	mode: mysqlEnum(['all','mentions','none']).default('all').notNull(),
	mutedUntil: timestamp("muted_until", { mode: 'string' }),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "inbox_notification_prefs_id"}),
	unique("uq_notif_pref").on(table.channelId, table.employeeId),
]);

export const inboxPresence = mysqlTable("inbox_presence", {
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	status: mysqlEnum(['online','away','dnd','offline']).default('offline').notNull(),
	lastSeen: datetime("last_seen", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
},
(table) => [
	primaryKey({ columns: [table.employeeId], name: "inbox_presence_employee_id"}),
]);
export type InboxPresenceRow = typeof inboxPresence.$inferSelect;

export const inboxSavedMessages = mysqlTable("inbox_saved_messages", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull(),
	messageId: int("message_id").notNull(),
	savedAt: timestamp("saved_at", { mode: 'string' }).defaultNow().notNull(),
},
(table) => [
	index("idx_employee_saved").on(table.employeeId),
	index("idx_message_saved").on(table.messageId),
	primaryKey({ columns: [table.id], name: "inbox_saved_messages_id"}),
	unique("uq_employee_message").on(table.employeeId, table.messageId),
]);

export const inboxVoicePresence = mysqlTable("inbox_voice_presence", {
	id: int().autoincrement().notNull(),
	channelId: int("channel_id").notNull().references(() => inboxChannels.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	joinedAt: datetime("joined_at", { mode: 'date' }).default(sql`(CURRENT_TIMESTAMP)`).notNull(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "inbox_voice_presence_id"}),
	unique("uq_voice_presence").on(table.channelId, table.employeeId),
]);
export type InboxVoicePresence = typeof inboxVoicePresence.$inferSelect;

export const leaveBalances = mysqlTable("leave_balances", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	// leave_types.key (admin-defined types, Settings → Leave Policy).
	leaveType: varchar("leave_type", { length: 40 }).notNull(),
	// Half days allowed (e.g. 1.5 days earned per month).
	// Whole-year allotment (monthly types: from the start month for someone who joined this year).
	total: decimal({ precision: 6, scale: 1, mode: "number" }).default(0),
	taken: decimal({ precision: 6, scale: 1, mode: "number" }).default(0),
	// Unused days brought from last year, per the type's carry-over rule.
	carriedOver: decimal("carried_over", { precision: 6, scale: 1, mode: "number" }).default(0).notNull(),
	// Sum of leave_balance_adjustments for this row (starting balances, manual corrections); can be negative.
	adjusted: decimal({ precision: 6, scale: 1, mode: "number" }).default(0).notNull(),
	year: year().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "leave_balances_id"}),
	unique("unique_balance").on(table.employeeId, table.leaveType, table.year),
]);
export type LeaveBalance = typeof leaveBalances.$inferSelect;

// Every change an admin makes to a balance outside leave requests, with the reason —
// starting balances imported from the old sheet and manual corrections.
export const leaveBalanceAdjustments = mysqlTable("leave_balance_adjustments", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	leaveType: varchar("leave_type", { length: 40 }).notNull(),
	year: year().notNull(),
	// Days added (positive) or taken away (negative); half days allowed.
	days: decimal({ precision: 6, scale: 1, mode: "number" }).notNull(),
	reason: varchar({ length: 255 }).notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "leave_balance_adjustments_id"}),
	index("idx_leave_adjustments_balance").on(table.employeeId, table.leaveType, table.year),
]);
export type LeaveBalanceAdjustment = typeof leaveBalanceAdjustments.$inferSelect;
export type NewLeaveBalance = typeof leaveBalances.$inferInsert;

// Leave types, managed by admins in Settings → Leave Policy. `key` is what
// leave_requests.leave_type and leave_balances.leave_type store; it never changes,
// so a type is deactivated rather than deleted once it has been used.
export const leaveTypes = mysqlTable("leave_types", {
	key: varchar({ length: 40 }).notNull(),
	name: varchar({ length: 80 }).notNull(),
	// How the balance is earned: per month, per year, per occasion (each request may use up to `days`, no balance kept), or not tracked.
	accrual: mysqlEnum(['monthly','yearly','per_leave','none']).notNull(),
	// Days earned per month / per year, or allowed per request (half days allowed); ignored when accrual is 'none'.
	days: decimal({ precision: 5, scale: 1, mode: "number" }).default(0).notNull(),
	// Unused days at the end of the year: all move to next year, up to carryOverLimit, or none.
	carryOver: mysqlEnum("carry_over", ['all','limit','none']).default('none').notNull(),
	carryOverLimit: decimal("carry_over_limit", { precision: 5, scale: 1, mode: "number" }),
	// Unpaid types are deducted from salary for every day taken.
	paid: boolean().default(true).notNull(),
	// 'female' = not offered to men; 'male' = not offered to women (unknown gender sees both).
	appliesTo: mysqlEnum("applies_to", ['all','female','male']).default('all').notNull(),
	active: boolean().default(true).notNull(),
	sortOrder: int("sort_order").default(0).notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	updatedBy: int("updated_by"),
},
(table) => [
	primaryKey({ columns: [table.key], name: "leave_types_key"}),
]);
export type LeaveType = typeof leaveTypes.$inferSelect;

export const leaveRequests = mysqlTable("leave_requests", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	// leave_types.key
	leaveType: varchar("leave_type", { length: 40 }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	endDate: date("end_date", { mode: 'string' }).notNull(),
	// Half a day off; only for one-day requests (start = end), counts as 0.5 days.
	halfDay: boolean("half_day").default(false).notNull(),
	// Days of this leave that weren't covered (beyond the balance, beyond the per-occasion
	// allowance, or an unpaid type), worked out on approval. Only the rest come off the balance.
	unpaidDays: decimal("unpaid_days", { precision: 6, scale: 1, mode: "number" }).default(0).notNull(),
	reason: text(),
	status: mysqlEnum(['pending','approved','rejected']).default('pending'),
	// Set automatically on approval: a request longer than the remaining balance for its
	// type becomes 'unpaid' as a whole, and pay runs deduct its days from salary.
	payType: mysqlEnum("pay_type", ['paid','unpaid']).default('paid').notNull(),
	reviewedBy: int("reviewed_by").references(() => employees.id, { onDelete: "set null" } ),
	reviewedAt: timestamp("reviewed_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("employee_id").on(table.employeeId),
	index("reviewed_by").on(table.reviewedBy),
	index("idx_leave_requests_status_employee").on(table.status, table.employeeId),
	index("idx_leave_requests_status_dates").on(table.status, table.startDate, table.endDate),
	primaryKey({ columns: [table.id], name: "leave_requests_id"}),
]);
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type NewLeaveRequest = typeof leaveRequests.$inferInsert;

export const loginHistory = mysqlTable("login_history", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").references(() => employees.id, { onDelete: "set null" } ),
	email: varchar({ length: 255 }).notNull(),
	ipAddress: varchar("ip_address", { length: 45 }),
	userAgent: varchar("user_agent", { length: 500 }),
	success: boolean().notNull(),
	failureReason: varchar("failure_reason", { length: 50 }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	index("idx_login_history_employee_created").on(table.employeeId, table.createdAt),
	primaryKey({ columns: [table.id], name: "login_history_id"}),
]);
export type LoginHistory = typeof loginHistory.$inferSelect;
export type NewLoginHistory = typeof loginHistory.$inferInsert;

export const meetings = mysqlTable("meetings", {
	id: int().autoincrement().notNull(),
	title: varchar({ length: 255 }).notNull(),
	description: text(),
	startDatetime: datetime("start_datetime", { mode: 'string'}).notNull(),
	endDatetime: datetime("end_datetime", { mode: 'string'}).notNull(),
	attendees: json().$type<string[]>(),
	googleEventId: varchar("google_event_id", { length: 255 }),
	meetLink: varchar("meet_link", { length: 500 }),
	livekitRoomName: varchar("livekit_room_name", { length: 255 }),
	livekitRoomStatus: mysqlEnum("livekit_room_status", ['pending','active','closed']).default('pending').notNull(),
	// IANA zone the meeting was scheduled in (also the zone Google shows it in).
	// Times are stored in UTC; this only lets the edit form reopen in that zone.
	timeZone: varchar("time_zone", { length: 64 }),
	status: mysqlEnum(['scheduled','cancelled']).default('scheduled').notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	recurrenceType: mysqlEnum("recurrence_type", ['daily', 'weekly', 'monthly']),
	recurrenceEndDate: datetime("recurrence_end_date", { mode: 'string' }),
	parentMeetingId: int("parent_meeting_id"),
},
(table) => [
	index("created_by").on(table.createdBy),
	primaryKey({ columns: [table.id], name: "meetings_id"}),
	unique("uq_google_event").on(table.googleEventId),
]);
export type Meeting = typeof meetings.$inferSelect;
export type NewMeeting = typeof meetings.$inferInsert;

// Replaces the old "milestones" table — a module has real ownership (leadId)
// and its own subset of the team (moduleMembers below), not just a label with
// a deadline. Mirrors Plane's Module concept, not its Cycle (no sprint/burndown).
export const modules = mysqlTable("modules", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	name: varchar({ length: 200 }).notNull(),
	description: text(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }),
	targetDate: date("target_date", { mode: 'string' }).notNull(),
	status: mysqlEnum(['backlog','planned','in_progress','completed','cancelled']).default('backlog').notNull(),
	leadId: int("lead_id").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("project_id").on(table.projectId),
	index("idx_modules_status").on(table.status),
	primaryKey({ columns: [table.id], name: "modules_id"}),
]);
export type Module = typeof modules.$inferSelect;
export type NewModule = typeof modules.$inferInsert;

// The specific subset of the project team actually working on a module —
// distinct from project_assignments (the whole team) below.
export const moduleMembers = mysqlTable("module_members", {
	id: int().autoincrement().notNull(),
	moduleId: int("module_id").notNull().references(() => modules.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	assignedAt: timestamp("assigned_at", { mode: 'date' }).defaultNow(),
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("idx_module_members_employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "module_members_id"}),
	unique("unique_module_member").on(table.moduleId, table.employeeId),
]);
export type ModuleMember = typeof moduleMembers.$inferSelect;
export type NewModuleMember = typeof moduleMembers.$inferInsert;

// TEMPORARY: kept alongside `modules` only until the data-migration script
// (scripts/migrate-milestones-to-modules.ts) runs and backfills modules from
// these rows — dropped in the follow-up migration once that's confirmed done.
export const milestones = mysqlTable("milestones", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	title: varchar({ length: 200 }).notNull(),
	dueDate: date("due_date", { mode: 'string' }).notNull(),
	status: mysqlEnum(['pending','in_progress','completed']).default('pending'),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("project_id").on(table.projectId),
	index("idx_milestones_status").on(table.status),
	primaryKey({ columns: [table.id], name: "milestones_id"}),
]);

export const monthlyReports = mysqlTable("monthly_reports", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	title: varchar({ length: 255 }).notNull(),
	month: tinyint().notNull(),
	year: smallint().notNull(),
	fileName: varchar("file_name", { length: 255 }).notNull(),
	filePath: varchar("file_path", { length: 500 }).notNull(),
	fileSize: int("file_size"),
	notes: text(),
	submittedAt: timestamp("submitted_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "monthly_reports_id"}),
]);
export type MonthlyReport = typeof monthlyReports.$inferSelect;
export type NewMonthlyReport = typeof monthlyReports.$inferInsert;

export const notificationPreferences = mysqlTable("notification_preferences", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	notificationType: varchar("notification_type", { length: 64 }).notNull(),
	enabled: boolean().default(true).notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }),
	createdBy: int("created_by"),
	updatedBy: int("updated_by"),
},
(table) => [
	index("idx_notification_preferences_employee").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "notification_preferences_id"}),
	unique("uq_notification_preferences_employee_type").on(table.employeeId, table.notificationType),
]);
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type NewNotificationPreference = typeof notificationPreferences.$inferInsert;

// Partitioned by RANGE COLUMNS(created_at) — see drizzle/migrations/0018_log_tables_partitioning.sql
// and src/pkg/maintainLogPartitions.ts. Drizzle doesn't know about the partitions: never run
// `drizzle-kit push` against this table, and review generated migrations that touch it.
export const operationLog = mysqlTable("operation_log", {
	id: bigint({ mode: "number" }).autoincrement().notNull(),
	traceId: varchar("trace_id", { length: 36 }).notNull(),
	employeeId: bigint("employee_id", { mode: "number" }),
	operation: varchar({ length: 100 }).notNull(),
	status: varchar({ length: 20 }).notNull(),
	metadata: json(),
	createdAt: datetime("created_at", { mode: "date" }).default(sql`CURRENT_TIMESTAMP`).notNull(),
},
(table) => [
	primaryKey({ columns: [table.id, table.createdAt], name: "operation_log_id" }),
	index("idx_operation_trace").on(table.traceId),
	index("idx_operation_employee_created").on(table.employeeId, table.createdAt),
]);
export type OperationLog = typeof operationLog.$inferSelect;
export type NewOperationLog = typeof operationLog.$inferInsert;

export const otpCodes = mysqlTable("otp_codes", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	codeHash: varchar("code_hash", { length: 255 }).notNull(),
	attempts: int().default(0).notNull(),
	maxAttempts: int("max_attempts").default(5).notNull(),
	expiresAt: timestamp("expires_at", { mode: 'date' }).notNull(),
	usedAt: timestamp("used_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).onUpdateNow(),
	createdBy: int("created_by"),
	updatedBy: int("updated_by"),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "otp_codes_id"}),
]);
export type OtpCode = typeof otpCodes.$inferSelect;
export type NewOtpCode = typeof otpCodes.$inferInsert;

export const overtimeRequests = mysqlTable("overtime_requests", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	projectId: int("project_id").references(() => projects.id, { onDelete: "set null" } ),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	// For a 'worked' request this is the shared calendar date of every
	// linked session (see overtime_request_sessions below) — a request
	// covers exactly one day; claiming overtime across several days means
	// submitting one request per day.
	workDate: date("work_date", { mode: 'string' }).notNull(),
	// 'planned' = requested before the work happens (today or a future date),
	// reviewed as pre-authorization, paid only after reconciliation against
	// actual clocked hours once the date has passed. 'worked' = the original
	// retroactive flow — logged after the fact for a past date, paid
	// immediately on approval. Every pre-existing row is 'worked'.
	requestType: mysqlEnum("request_type", ['planned', 'worked']).default('worked').notNull(),
	hours: decimal({ precision: 4, scale: 2 }).notNull(),
	reason: text().notNull(),
	// Nullable now — superseded by the real digital approval workflow below;
	// kept only so old rows that recorded a verbal-approval note aren't lost.
	approvedByName: varchar("approved_by_name", { length: 150 }),
	status: mysqlEnum(['pending','approved','rejected']).default('pending'),
	reviewedBy: int("reviewed_by").references(() => employees.id, { onDelete: "set null" } ),
	reviewedAt: timestamp("reviewed_at", { mode: 'date' }),
	// Set when a reviewer approved despite a flagged clocked-hours mismatch —
	// an audit trail for "this wasn't a clean match, someone signed off anyway".
	approvedDespiteMismatch: boolean("approved_despite_mismatch").default(false).notNull(),
	// Reconciliation (only meaningful for 'planned' requests): the real
	// clocked overtime once the work_date has passed, capped at the
	// originally approved `hours` — pre-approval authorizes a ceiling, it
	// doesn't guarantee payment for hours beyond what was actually worked.
	actualHours: decimal("actual_hours", { precision: 4, scale: 2 }),
	reconciledAt: timestamp("reconciled_at", { mode: 'date' }),
	reconciledBy: int("reconciled_by").references(() => employees.id, { onDelete: "set null" } ),
	hourlyRate: decimal("hourly_rate", { precision: 12, scale: 2 }),
	overtimeRate: decimal("overtime_rate", { precision: 12, scale: 2 }),
	amount: decimal({ precision: 12, scale: 2 }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("employee_id").on(table.employeeId),
	index("project_id").on(table.projectId),
	index("reviewed_by").on(table.reviewedBy),
	index("idx_overtime_requests_status_employee").on(table.status, table.employeeId),
	index("idx_overtime_requests_work_date").on(table.workDate),
	primaryKey({ columns: [table.id], name: "overtime_requests_id"}),
]);
export type OvertimeRequest = typeof overtimeRequests.$inferSelect;
export type NewOvertimeRequest = typeof overtimeRequests.$inferInsert;

// Many-to-many: a single 'worked' overtime request can be built from more
// than one clock session on the same day (e.g. two short split shifts that
// were both overtime) — this table is the link, replacing a single FK
// column so a request isn't artificially capped at one session.
export const overtimeRequestSessions = mysqlTable("overtime_request_sessions", {
	id: int().autoincrement().notNull(),
	overtimeRequestId: int("overtime_request_id").notNull(),
	clockId: int("clock_id").notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("overtime_request_id").on(table.overtimeRequestId),
	index("clock_id").on(table.clockId),
	// Explicit short names — the auto-generated ones exceed MySQL's 64-char
	// identifier limit once you combine both table names.
	foreignKey({ columns: [table.overtimeRequestId], foreignColumns: [overtimeRequests.id], name: "ot_req_sessions_request_fk" }).onDelete("cascade"),
	foreignKey({ columns: [table.clockId], foreignColumns: [employeeDailyClock.id], name: "ot_req_sessions_clock_fk" }),
	primaryKey({ columns: [table.id], name: "overtime_request_sessions_id"}),
]);
export type OvertimeRequestSession = typeof overtimeRequestSessions.$inferSelect;
export type NewOvertimeRequestSession = typeof overtimeRequestSessions.$inferInsert;

export const passwordResetTokens = mysqlTable("password_reset_tokens", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	token: varchar({ length: 255 }).notNull(),
	expiresAt: timestamp("expires_at", { mode: 'date' }).notNull(),
	usedAt: timestamp("used_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "password_reset_tokens_id"}),
	unique("token").on(table.token),
]);
export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;
export type NewPasswordResetToken = typeof passwordResetTokens.$inferInsert;

export const payrollAdjustments = mysqlTable("payroll_adjustments", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	// overtime_pay / leave_deduction / leave_bonus are legacy rows written on OT approval,
	// leave approval and the year-end bonus; they feed the older summary/financial reports and
	// pay runs ignore them. bonus / allowance / deduction / fine are entered against a BS month
	// (bs_year + bs_month) and are what pay runs pick up.
	type: mysqlEnum(['overtime_pay','leave_deduction','leave_bonus','bonus','allowance','deduction','fine']).notNull(),
	title: varchar({ length: 150 }).notNull(),
	amount: decimal({ precision: 12, scale: 2 }).notNull(),
	year: year().notNull(),
	month: tinyint(),
	bsYear: smallint("bs_year"),
	bsMonth: tinyint("bs_month"),
	referenceType: mysqlEnum("reference_type", ['overtime_request','leave_request']),
	referenceId: int("reference_id"),
	notes: text(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	// Payroll totals for a period (financial report, Reports salary sheet) filter by year/month.
	index("idx_payroll_adjustments_period").on(table.year, table.month),
	index("idx_payroll_adjustments_bs_period").on(table.bsYear, table.bsMonth),
	primaryKey({ columns: [table.id], name: "payroll_adjustments_id"}),
]);
export type PayrollAdjustment = typeof payrollAdjustments.$inferSelect;
export type NewPayrollAdjustment = typeof payrollAdjustments.$inferInsert;

// ── Pay runs ────────────────────────────────────────────────────────────────
// See docs/Pay_Run_Prototype_Spec_v1.0.pdf. One run per Nepali (Bikram Sambat) month.

export interface TaxSlab { upTo: number | null; rate: number } // upTo null = no upper bound
export interface TaxSlabSet { single: TaxSlab[]; married: TaxSlab[] }

// Seed data: one row per BS month with its AD date range. Nepali fiscal year runs Shrawan–Asar.
export const bsCalendar = mysqlTable("bs_calendar", {
	bsYear: smallint("bs_year").notNull(),
	bsMonth: tinyint("bs_month").notNull(),
	monthName: varchar("month_name", { length: 20 }).notNull(),
	startDate: date("start_date", { mode: 'string' }).notNull(),
	endDate: date("end_date", { mode: 'string' }).notNull(),
	daysInMonth: tinyint("days_in_month").notNull(),
	fiscalYear: varchar("fiscal_year", { length: 7 }).notNull(),
},
(table) => [
	primaryKey({ columns: [table.bsYear, table.bsMonth], name: "bs_calendar_pk"}),
	index("idx_bs_calendar_dates").on(table.startDate, table.endDate),
	index("idx_bs_calendar_fiscal_year").on(table.fiscalYear),
]);
export type BsCalendar = typeof bsCalendar.$inferSelect;

// Single row (id = 1), like company_settings. Rates are percentages (10 = 10%).
export const payrollSettings = mysqlTable("payroll_settings", {
	id: int().autoincrement().notNull(),
	pfEmployeeRate: decimal("pf_employee_rate", { precision: 5, scale: 2 }).notNull(),
	pfEmployerRate: decimal("pf_employer_rate", { precision: 5, scale: 2 }).notNull(),
	ssfEmployeeRate: decimal("ssf_employee_rate", { precision: 5, scale: 2 }).notNull(),
	ssfEmployerRate: decimal("ssf_employer_rate", { precision: 5, scale: 2 }).notNull(),
	taxSlabs: json("tax_slabs").$type<TaxSlabSet>().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	primaryKey({ columns: [table.id], name: "payroll_settings_id"}),
]);
export type PayrollSettings = typeof payrollSettings.$inferSelect;

export const payRuns = mysqlTable("pay_runs", {
	id: int().autoincrement().notNull(),
	code: varchar({ length: 20 }).notNull(),
	bsYear: smallint("bs_year").notNull(),
	bsMonth: tinyint("bs_month").notNull(),
	fiscalYear: varchar("fiscal_year", { length: 7 }).notNull(),
	status: mysqlEnum(['open','processing','paid','locked']).default('open').notNull(),
	totalGross: decimal("total_gross", { precision: 14, scale: 2 }),
	totalNet: decimal("total_net", { precision: 14, scale: 2 }),
	employeeCount: int("employee_count"),
	paidOn: date("paid_on", { mode: 'string' }),
	lockedAt: timestamp("locked_at", { mode: 'date' }),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "pay_runs_id"}),
	unique("uq_pay_runs_code").on(table.code),
	unique("uq_pay_runs_bs_period").on(table.bsYear, table.bsMonth),
	index("idx_pay_runs_fiscal_year").on(table.fiscalYear),
	foreignKey({ columns: [table.bsYear, table.bsMonth], foreignColumns: [bsCalendar.bsYear, bsCalendar.bsMonth], name: "pay_runs_bs_calendar_fk" }),
]);
export type PayRun = typeof payRuns.$inferSelect;

export const payRunItems = mysqlTable("pay_run_items", {
	id: int().autoincrement().notNull(),
	payRunId: int("pay_run_id").notNull(),
	empId: int("emp_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	// Null when the employee had no salary record for the period (MISSING_SALARY warning).
	compensationId: int("compensation_id"),
	daysInMonth: tinyint("days_in_month").notNull(),
	paidDays: decimal("paid_days", { precision: 5, scale: 1 }).notNull(),
	unpaidLeaveDays: decimal("unpaid_leave_days", { precision: 5, scale: 1 }).default('0').notNull(),
	baseSalary: decimal("base_salary", { precision: 12, scale: 2 }).notNull(),
	overtimePay: decimal("overtime_pay", { precision: 12, scale: 2 }).notNull(),
	allowances: decimal({ precision: 12, scale: 2 }).notNull(),
	bonus: decimal({ precision: 12, scale: 2 }).notNull(),
	leaveDeduction: decimal("leave_deduction", { precision: 12, scale: 2 }).notNull(),
	grossSalary: decimal("gross_salary", { precision: 12, scale: 2 }).notNull(),
	pfEmployee: decimal("pf_employee", { precision: 12, scale: 2 }).notNull(),
	pfEmployer: decimal("pf_employer", { precision: 12, scale: 2 }).notNull(),
	ssfEmployee: decimal("ssf_employee", { precision: 12, scale: 2 }).notNull(),
	ssfEmployer: decimal("ssf_employer", { precision: 12, scale: 2 }).notNull(),
	tdsAmount: decimal("tds_amount", { precision: 12, scale: 2 }).notNull(),
	// Fines + other one-off deductions from payroll_adjustments.
	otherDeductions: decimal("other_deductions", { precision: 12, scale: 2 }).notNull(),
	netSalary: decimal("net_salary", { precision: 12, scale: 2 }).notNull(),
	warnings: json().$type<string[]>(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "pay_run_items_id"}),
	unique("uq_pay_run_items_run_emp").on(table.payRunId, table.empId),
	index("idx_pay_run_items_emp").on(table.empId),
	foreignKey({ columns: [table.payRunId], foreignColumns: [payRuns.id], name: "pay_run_items_pay_run_fk" }).onDelete("cascade"),
	// Explicit short name — the generated one exceeds MySQL's 64-char identifier limit.
	foreignKey({ columns: [table.compensationId], foreignColumns: [employeeCompensationHistory.id], name: "pay_run_items_compensation_fk" }).onDelete("set null"),
]);
export type PayRunItem = typeof payRunItems.$inferSelect;

export const performanceReviews = mysqlTable("performance_reviews", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	reviewerId: int("reviewer_id").references(() => employees.id, { onDelete: "set null" } ),
	reviewPeriod: varchar("review_period", { length: 20 }).notNull(),
	overallRating: decimal("overall_rating", { precision: 2, scale: 1 }),
	categoryRatings: json("category_ratings").$type<Record<string, number>>(),
	strengths: text(),
	improvements: text(),
	managerComments: text("manager_comments"),
	employeeComments: text("employee_comments"),
	status: mysqlEnum(['draft','self_assess_requested','self_assessed','submitted','acknowledged']).default('draft'),
	submittedAt: timestamp("submitted_at", { mode: 'date' }),
	acknowledgedAt: timestamp("acknowledged_at", { mode: 'date' }),
	// Self-assessment fields (3.1)
	selfRatings: json("self_ratings").$type<Record<string, number>>(),
	selfStrengths: text("self_strengths"),
	selfImprovements: text("self_improvements"),
	finalRating: decimal("final_rating", { precision: 2, scale: 1 }),
	// Goal ratings (3.3) — key: goal_id (string), value: "met"|"partial"|"missed"
	goalRatings: json("goal_ratings").$type<Record<string, 'met' | 'partial' | 'missed'>>(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("reviewer_id").on(table.reviewerId),
	index("idx_performance_reviews_status_employee").on(table.status, table.employeeId),
	primaryKey({ columns: [table.id], name: "performance_reviews_id"}),
	unique("unique_review_period").on(table.employeeId, table.reviewPeriod),
]);
export type PerformanceReview = typeof performanceReviews.$inferSelect;
export type NewPerformanceReview = typeof performanceReviews.$inferInsert;

// Performance Cycles (3.2)
export const performanceCycles = mysqlTable("performance_cycles", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 200 }).notNull(),
	periodLabel: varchar("period_label", { length: 50 }).notNull(),
	dueDate: date("due_date", { mode: 'string' }).notNull(),
	status: mysqlEnum(['active','completed','cancelled']).default('active'),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	index("idx_perf_cycles_status").on(table.status),
	primaryKey({ columns: [table.id], name: "performance_cycles_id"}),
]);
export type PerformanceCycle = typeof performanceCycles.$inferSelect;
export type NewPerformanceCycle = typeof performanceCycles.$inferInsert;

// Cycle-Reviews join table (3.2)
export const cycleReviews = mysqlTable("cycle_reviews", {
	cycleId: int("cycle_id").notNull().references(() => performanceCycles.id, { onDelete: "cascade" }),
	reviewId: int("review_id").notNull().references(() => performanceReviews.id, { onDelete: "cascade" }),
},
(table) => [
	index("idx_cycle_reviews_review").on(table.reviewId),
	primaryKey({ columns: [table.cycleId, table.reviewId], name: "cycle_reviews_pk"}),
]);
export type CycleReview = typeof cycleReviews.$inferSelect;
export type NewCycleReview = typeof cycleReviews.$inferInsert;

export const documents = mysqlTable("documents", {
	id: int().autoincrement().notNull(),
	type: mysqlEnum(["file", "folder"]).default("file").notNull(),
	title: varchar({ length: 200 }).notNull(),
	filePath: varchar("file_path", { length: 255 }),
	uploadedBy: int("uploaded_by").references(() => employees.id, { onDelete: "set null" } ),
	isActive: boolean("is_active").default(true),
	category: varchar({ length: 30 }),
	sizeBytes: bigint("size_bytes", { mode: "number" }),
	isPinned: boolean("is_pinned").default(false),
    parentId: int("parent_id").references((): AnyMySqlColumn => documents.id, {
		onDelete: "cascade",
    }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: "date" }).defaultNow().onUpdateNow().notNull(),
},
	
(table) => [
	index("uploaded_by").on(table.uploadedBy),
	primaryKey({ columns: [table.id], name: "documents_id"}),
]);
export type Documents = typeof documents.$inferSelect;
export type NewDocuments = typeof documents.$inferInsert;

// export const policyAcknowledgements = mysqlTable("policy_acknowledgements", {
// 	id: int().autoincrement().notNull(),
// 	policyId: int("policy_id").notNull().references(() => policies.id, { onDelete: "cascade" } ),
// 	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
// 	signedFilePath: varchar("signed_file_path", { length: 255 }).notNull(),
// 	status: mysqlEnum(['pending','approved','rejected']).default('pending'),
// 	rejectionReason: text("rejection_reason"),
// 	submittedAt: timestamp("submitted_at", { mode: 'date' }).defaultNow(),
// 	reviewedBy: int("reviewed_by").references(() => employees.id, { onDelete: "set null" } ),
// 	reviewedAt: timestamp("reviewed_at", { mode: 'date' }),
// },
// (table) => [
// 	index("employee_id").on(table.employeeId),
// 	index("reviewed_by").on(table.reviewedBy),
// 	index("idx_policy_ack_status").on(table.status),
// 	primaryKey({ columns: [table.id], name: "policy_acknowledgements_id"}),
// 	unique("unique_policy_employee").on(table.policyId, table.employeeId),
// ]);
// export type PolicyAcknowledgement = typeof policyAcknowledgements.$inferSelect;
// export type NewPolicyAcknowledgement = typeof policyAcknowledgements.$inferInsert;

export const projectAssignments = mysqlTable("project_assignments", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	// Values are a permission tier ('admin' | 'member' | 'viewer'), enforced
	// in project.service.ts/issue.service.ts — not a DB-level enum since this
	// column predates that meaning and widening it later should stay cheap.
	// Named admin/member, not lead/contributor: this app's global employee
	// role already has a 'lead' value with real company-wide power, so a
	// project-scoped tier can't reuse that word without implying it too.
	role: varchar({ length: 100 }).default('member').notNull(),
	assignedAt: timestamp("assigned_at", { mode: 'date' }).defaultNow(),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "project_assignments_id"}),
	unique("unique_assignment").on(table.projectId, table.employeeId),
]);
export type ProjectAssignment = typeof projectAssignments.$inferSelect;
export type NewProjectAssignment = typeof projectAssignments.$inferInsert;

export const projectServices = mysqlTable("project_services", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	serviceKey: varchar("service_key", { length: 50 }).notNull(),
	assignedAt: timestamp("assigned_at", { mode: 'date' }).defaultNow(),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "project_services_id"}),
	unique("unique_project_service").on(table.projectId, table.serviceKey),
]);
export type ProjectService = typeof projectServices.$inferSelect;
export type NewProjectService = typeof projectServices.$inferInsert;

export const issues = mysqlTable("issues", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	status: mysqlEnum(['backlog','todo','in_progress','done','cancelled']).default('backlog').notNull(),
	priority: mysqlEnum(['urgent','high','medium','low','none']).default('none').notNull(),
	assigneeId: int("assignee_id").references(() => employees.id, { onDelete: "set null" } ),
	moduleId: int("module_id").references(() => modules.id, { onDelete: "set null" } ),
	// TEMPORARY: see the `milestones` table comment — dropped once issues are backfilled onto moduleId.
	milestoneId: int("milestone_id").references(() => milestones.id, { onDelete: "set null" } ),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	dueDate: date("due_date", { mode: 'string' }),
	sortOrder: int("sort_order").default(0).notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
	type: mysqlEnum(['epic','story','task','bug','subtask']).default('task').notNull(),
	// Epics have no parent; subtasks require one (parent must be story/task/bug);
	// story/task/bug may optionally sit under an epic. Enforced in the service
	// layer, not here, since MySQL can't express a cross-column-depends-on-row-type rule.
	parentIssueId: int("parent_issue_id").references(() => issues.id, { onDelete: "set null" } ),
	// Per-project sequence number (QA-1, QA-2, ...) assigned atomically from
	// projects.issue_counter at creation time — never computed with MAX()+1.
	sequenceNumber: int("sequence_number").default(0).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }),
	// Set/cleared automatically by the service layer when status transitions
	// into/out of 'done' — never user-settable directly, same as Jira's resolutiondate.
	completedAt: timestamp("completed_at", { mode: 'date' }),
},
(table) => [
	index("idx_issues_project_id").on(table.projectId),
	index("idx_issues_status").on(table.status),
	index("idx_issues_assignee_id").on(table.assigneeId),
	index("idx_issues_company_id").on(table.companyId),
	index("idx_issues_parent_issue_id").on(table.parentIssueId),
	primaryKey({ columns: [table.id], name: "issues_id"}),
]);
export type Issue = typeof issues.$inferSelect;
export type NewIssue = typeof issues.$inferInsert;

export const issueLabels = mysqlTable("issue_labels", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	name: varchar({ length: 50 }).notNull(),
	color: varchar({ length: 20 }).default('#6b7280').notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("idx_issue_labels_project_id").on(table.projectId),
	primaryKey({ columns: [table.id], name: "issue_labels_id"}),
	unique("unique_project_label_name").on(table.projectId, table.name),
]);
export type IssueLabel = typeof issueLabels.$inferSelect;
export type NewIssueLabel = typeof issueLabels.$inferInsert;

export const issueLabelLinks = mysqlTable("issue_label_links", {
	issueId: int("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	labelId: int("label_id").notNull().references(() => issueLabels.id, { onDelete: "cascade" } ),
},
(table) => [
	index("idx_issue_label_links_label_id").on(table.labelId),
	primaryKey({ columns: [table.issueId, table.labelId], name: "issue_label_links_pk"}),
]);
export type IssueLabelLink = typeof issueLabelLinks.$inferSelect;
export type NewIssueLabelLink = typeof issueLabelLinks.$inferInsert;

// Directional relationship between two issues (blocks / relates_to / duplicates),
// mirroring Jira's link-type pairs. Stored once per direction; the inverse
// label ("is blocked by", etc.) is resolved in the service layer when an
// issue's links are listed from the other side.
export const issueLinks = mysqlTable("issue_links", {
	id: int().autoincrement().notNull(),
	issueId: int("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	linkedIssueId: int("linked_issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	linkType: mysqlEnum("link_type", ['blocks','relates_to','duplicates']).notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("idx_issue_links_issue_id").on(table.issueId),
	index("idx_issue_links_linked_issue_id").on(table.linkedIssueId),
	primaryKey({ columns: [table.id], name: "issue_links_id"}),
	unique("unique_issue_link").on(table.issueId, table.linkedIssueId, table.linkType),
]);
export type IssueLink = typeof issueLinks.$inferSelect;
export type NewIssueLink = typeof issueLinks.$inferInsert;

export const issueComments = mysqlTable("issue_comments", {
	id: int().autoincrement().notNull(),
	issueId: int("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	body: text().notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("idx_issue_comments_issue_id").on(table.issueId),
	primaryKey({ columns: [table.id], name: "issue_comments_id"}),
]);
export type IssueComment = typeof issueComments.$inferSelect;
export type NewIssueComment = typeof issueComments.$inferInsert;

// File lives in MinIO (bucket ISSUE_ATTACHMENTS_BUCKET) under objectKey —
// this row is just the pointer + display metadata, no bytes in MySQL.
export const issueAttachments = mysqlTable("issue_attachments", {
	id: int().autoincrement().notNull(),
	issueId: int("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	objectKey: varchar("object_key", { length: 255 }).notNull(),
	fileName: varchar("file_name", { length: 255 }).notNull(),
	mimeType: varchar("mime_type", { length: 100 }).notNull(),
	fileSize: int("file_size").notNull(),
	uploadedBy: int("uploaded_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	companyId: int("company_id").default(1).notNull(),
},
(table) => [
	index("idx_issue_attachments_issue_id").on(table.issueId),
	primaryKey({ columns: [table.id], name: "issue_attachments_id"}),
]);
export type IssueAttachment = typeof issueAttachments.$inferSelect;
export type NewIssueAttachment = typeof issueAttachments.$inferInsert;

export const issueActivity = mysqlTable("issue_activity", {
	id: int().autoincrement().notNull(),
	issueId: int("issue_id").notNull().references(() => issues.id, { onDelete: "cascade" } ),
	actorId: int("actor_id").references(() => employees.id, { onDelete: "set null" } ),
	verb: varchar({ length: 20 }).notNull(),
	field: varchar({ length: 50 }),
	oldValue: text("old_value"),
	newValue: text("new_value"),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("idx_issue_activity_issue_id").on(table.issueId),
	primaryKey({ columns: [table.id], name: "issue_activity_id"}),
]);
export type IssueActivity = typeof issueActivity.$inferSelect;
export type NewIssueActivity = typeof issueActivity.$inferInsert;

export const projectTodos = mysqlTable("project_todos", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").notNull().references(() => projects.id, { onDelete: "cascade" } ),
	title: varchar({ length: 200 }).notNull(),
	description: text(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	deadline: date({ mode: 'string' }),
	isComplete: tinyint("is_complete").default(0).notNull(),
	sortOrder: int("sort_order").default(0).notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
},
(table) => [
	index("project_id").on(table.projectId),
	index("created_by").on(table.createdBy),
	index("updated_by").on(table.updatedBy),
	primaryKey({ columns: [table.id], name: "project_todos_id"}),
]);
export type ProjectTodo = typeof projectTodos.$inferSelect;
export type NewProjectTodo = typeof projectTodos.$inferInsert;

export const projects = mysqlTable("projects", {
	id: int().autoincrement().notNull(),
	name: varchar({ length: 150 }).notNull(),
	description: text(),
	repoUrl: varchar("repo_url", { length: 255 }),
	docsUrl: varchar("docs_url", { length: 255 }),
	status: mysqlEnum(['active','archived','on_hold']).default('active'),
	roadmapKey: varchar("roadmap_key", { length: 50 }),
	roadmapLabel: varchar("roadmap_label", { length: 100 }),
	publicLink: varchar("public_link", { length: 255 }),
	// Plane's own project UUID, if this project's issues were migrated in from Plane.
	planeProjectId: varchar("plane_project_id", { length: 36 }),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	startDate: date("start_date", { mode: 'string' }),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	expectedEndDate: date("expected_end_date", { mode: 'string' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
	// Single-tenant today (always 1) — mirrors trackerSegment.ts's companyId
	// so tenant scoping doesn't require a backfill once this becomes multi-tenant.
	companyId: int("company_id").default(1).notNull(),
	// Short uppercase code used to build human-readable issue keys (e.g. QA-1).
	// Immutable once set — changing it would invalidate every key anyone's
	// already referenced elsewhere. Distinct from roadmap_key above, which is
	// an unrelated public-roadmap grouping field.
	code: varchar({ length: 10 }),
	// Per-project atomic counter for issues.sequence_number — incremented inside
	// a transaction at issue-creation time, never read-then-written outside one.
	issueCounter: int("issue_counter").default(0).notNull(),
},
(table) => [
	index("idx_projects_status").on(table.status),
	index("idx_projects_company_id").on(table.companyId),
	primaryKey({ columns: [table.id], name: "projects_id"}),
	unique("unique_project_code").on(table.code),
]);
export type Project = typeof projects.$inferSelect;
export type NewProject = typeof projects.$inferInsert;

// schema_migrations is the tracking table for the legacy hand-written
// src/db/migrations/*.sql runner (src/db/migrate.ts) — intentionally not
// managed by drizzle-kit so it never shows up as a drop/alter candidate.

export const servers = mysqlTable("servers", {
	id: int().autoincrement().notNull(),
	projectId: int("project_id").references(() => projects.id, { onDelete: "set null" } ),
	name: varchar({ length: 100 }).notNull(),
	environment: mysqlEnum(['development','staging','production']).notNull(),
	ipAddress: varchar("ip_address", { length: 45 }),
	domain: varchar({ length: 255 }),
	sshUser: varchar("ssh_user", { length: 100 }),
	notes: text(),
	isSensitive: boolean("is_sensitive").default(false),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("project_id").on(table.projectId),
	primaryKey({ columns: [table.id], name: "servers_id"}),
]);
export type Server = typeof servers.$inferSelect;
export type NewServer = typeof servers.$inferInsert;

export const serviceCredentials = mysqlTable("service_credentials", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	serviceName: varchar("service_name", { length: 100 }).notNull(),
	username: varchar({ length: 255 }),
	password: varchar({ length: 255 }),
	notes: text(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("created_by").on(table.createdBy),
	index("updated_by").on(table.updatedBy),
	primaryKey({ columns: [table.id], name: "service_credentials_id"}),
	unique("unique_employee_service").on(table.employeeId, table.serviceName),
]);
export type ServiceCredentialRow = typeof serviceCredentials.$inferSelect;
export type NewServiceCredential = typeof serviceCredentials.$inferInsert;

export const standups = mysqlTable("standups", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	workedOn: text(),
	completed: text(),
	inProgress: text(),
	nextUp: text(),
	blockers: text(),
	links: text(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	standupDate: date("standup_date", { mode: 'string' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("idx_standups_date").on(table.standupDate),
	primaryKey({ columns: [table.id], name: "standups_id"}),
	unique("unique_employee_standup_date").on(table.employeeId, table.standupDate),
]);
export type Standup = typeof standups.$inferSelect;
export type NewStandup = typeof standups.$inferInsert;

export const trustedDevices = mysqlTable("trusted_devices", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	tokenHash: varchar("token_hash", { length: 255 }).notNull(),
	ipAddress: varchar("ip_address", { length: 45 }),
	userAgent: varchar("user_agent", { length: 500 }),
	expiresAt: timestamp("expires_at", { mode: 'date' }).notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	lastUsedAt: timestamp("last_used_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	index("idx_trusted_devices_employee").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "trusted_devices_id"}),
	unique("uq_trusted_devices_token_hash").on(table.tokenHash),
]);
export type TrustedDevice = typeof trustedDevices.$inferSelect;
export type NewTrustedDevice = typeof trustedDevices.$inferInsert;

export const twoFactorEmailTokens = mysqlTable("two_factor_email_tokens", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	codeHash: varchar("code_hash", { length: 255 }).notNull(),
	expiresAt: timestamp("expires_at", { mode: 'date' }).notNull(),
	usedAt: timestamp("used_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	index("idx_two_factor_email_tokens_employee").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "two_factor_email_tokens_id"}),
]);
export type TwoFactorEmailToken = typeof twoFactorEmailTokens.$inferSelect;
export type NewTwoFactorEmailToken = typeof twoFactorEmailTokens.$inferInsert;

export const weeklyReports = mysqlTable("weekly_reports", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	title: varchar({ length: 255 }).notNull(),
	// you can use { mode: 'date' }, if you want to have Date as type for this column
	weekStartDate: date("week_start_date", { mode: 'string' }).notNull(),
	fileName: varchar("file_name", { length: 255 }).notNull(),
	filePath: varchar("file_path", { length: 500 }).notNull(),
	fileSize: int("file_size"),
	notes: text(),
	submittedAt: timestamp("submitted_at", { mode: 'date' }).defaultNow(),
},
(table) => [
	index("employee_id").on(table.employeeId),
	primaryKey({ columns: [table.id], name: "weekly_reports_id"}),
]);
export type WeeklyReport = typeof weeklyReports.$inferSelect;
export type NewWeeklyReport = typeof weeklyReports.$inferInsert;

export const employeeOffboarding = mysqlTable("employee_offboarding", {
	id: int().autoincrement().notNull(),
	empId: int("emp_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	exitType: mysqlEnum("exit_type", ['resignation','termination','end_of_contract','non_renewal']).notNull(),
	reason: text(),
	noticeDate: date("notice_date", { mode: 'string' }).notNull(),
	lastWorkingDay: date("last_working_day", { mode: 'string' }).notNull(),
	status: mysqlEnum(['in_progress','completed','cancelled']).default('in_progress').notNull(),
	previousStatus: varchar("previous_status", { length: 20 }).notNull(),
	relievingLetterPath: varchar("relieving_letter_path", { length: 255 }),
	completedAt: timestamp("completed_at", { mode: 'date' }),
	cancelledAt: timestamp("cancelled_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).onUpdateNow(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	index("idx_employee_offboarding_emp_id").on(table.empId),
	primaryKey({ columns: [table.id], name: "employee_offboarding_id"}),
]);
export type EmployeeOffboarding = typeof employeeOffboarding.$inferSelect;
export type NewEmployeeOffboarding = typeof employeeOffboarding.$inferInsert;

export const employeeOffboardingTasks = mysqlTable("employee_offboarding_tasks", {
	id: int().autoincrement().notNull(),
	offboardingId: int("offboarding_id").notNull(),
	category: mysqlEnum(['hr','it','finance','manager']).notNull(),
	title: varchar({ length: 150 }).notNull(),
	status: mysqlEnum(['pending','completed','not_applicable']).default('pending').notNull(),
	notes: text(),
	completedBy: int("completed_by").references(() => employees.id, { onDelete: "set null" } ),
	completedAt: timestamp("completed_at", { mode: 'date' }),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).onUpdateNow(),
	createdBy: int("created_by"),
	updatedBy: int("updated_by"),
},
(table) => [
	index("idx_employee_offboarding_tasks_offboarding_id").on(table.offboardingId),
	foreignKey({
			columns: [table.offboardingId],
			foreignColumns: [employeeOffboarding.id],
			name: "employee_offboarding_tasks_offboarding_id_fk"
		}).onDelete("cascade"),
	primaryKey({ columns: [table.id], name: "employee_offboarding_tasks_id"}),
]);
export type EmployeeOffboardingTask = typeof employeeOffboardingTasks.$inferSelect;
export type NewEmployeeOffboardingTask = typeof employeeOffboardingTasks.$inferInsert;

// Per-user settings that follow the user across devices, one row per key.
// e.g. key 'reports.starred' → ["leave-balance", "headcount"].
export const userPreferences = mysqlTable("user_preferences", {
	id: int().autoincrement().notNull(),
	employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" } ),
	prefKey: varchar("pref_key", { length: 64 }).notNull(),
	value: json("value").notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
	primaryKey({ columns: [table.id], name: "user_preferences_id"}),
	unique("uq_user_preferences_employee_key").on(table.employeeId, table.prefKey),
]);
export type UserPreference = typeof userPreferences.$inferSelect;
export type NewUserPreference = typeof userPreferences.$inferInsert;

// "Ask for a report" on the Reports hub — requests for a report that doesn't exist yet,
// reviewed by admins.
export const reportRequests = mysqlTable("report_requests", {
	id: int().autoincrement().notNull(),
	requestedBy: int("requested_by").references(() => employees.id, { onDelete: "set null" } ),
	title: varchar({ length: 150 }).notNull(),
	description: text().notNull(),
	status: mysqlEnum(['open','planned','done','declined']).default('open').notNull(),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
	updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow().notNull(),
	updatedBy: int("updated_by").references(() => employees.id, { onDelete: "set null" } ),
},
(table) => [
	primaryKey({ columns: [table.id], name: "report_requests_id"}),
	index("idx_report_requests_status").on(table.status, table.createdAt),
]);
export type ReportRequest = typeof reportRequests.$inferSelect;
export type NewReportRequest = typeof reportRequests.$inferInsert;

// Email domains whose accounts may sign in (Settings → Sign-in). Login refuses any other domain.
export const signInDomains = mysqlTable("sign_in_domains", {
	domain: varchar({ length: 253 }).notNull(),
	createdBy: int("created_by").references(() => employees.id, { onDelete: "set null" } ),
	createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
},
(table) => [
	primaryKey({ columns: [table.domain], name: "sign_in_domains_domain"}),
]);
export type SignInDomain = typeof signInDomains.$inferSelect;

// Performance 360 reviews — AI-synthesised, manager-finalised drafts.
export const performance360Reviews = mysqlTable("performance_360_reviews", {
  id: int().autoincrement().notNull(),
  employeeId: int("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  initiatedBy: int("initiated_by").notNull().references(() => employees.id, { onDelete: "cascade" }),
  periodStart: date("period_start", { mode: 'string' }).notNull(),
  periodEnd: date("period_end", { mode: 'string' }).notNull(),
  snapshot: json("snapshot").notNull().$type<Record<string, unknown>>(),
  aiDraft: json("ai_draft").$type<AIDraft>(),
  biasFlags: json("bias_flags").$type<BiasFlag[]>(),
  finalDraft: text("final_draft"),
  status: mysqlEnum(['pending', 'generated', 'editing', 'finalised']).default('pending').notNull(),
  modelUsed: varchar("model_used", { length: 100 }),
  tokensUsed: int("tokens_used"),
  createdAt: timestamp("created_at", { mode: 'date' }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { mode: 'date' }).defaultNow().onUpdateNow().notNull(),
},
(table) => [
  primaryKey({ columns: [table.id], name: "performance_360_reviews_id" }),
  index("idx_p360_employee").on(table.employeeId),
  index("idx_p360_status").on(table.status),
]);

export interface AIDraft {
  summary: string;
  strengths: string[];
  areas_for_growth: string[];
  notable_patterns: string;
  suggested_goals: string[];
  data_confidence: 'high' | 'medium' | 'low';
}

export interface BiasFlag {
  type: 'recency' | 'thin_data' | 'new_employee';
  message: string;
  module?: string;
}

export type Performance360Review = typeof performance360Reviews.$inferSelect;
export type NewPerformance360Review = typeof performance360Reviews.$inferInsert;

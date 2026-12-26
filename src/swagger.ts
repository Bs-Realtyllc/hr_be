import swaggerJsdoc from "swagger-jsdoc";

const ERR401 = {
  description: "Missing or invalid Bearer token",
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
};
const ERR403 = {
  description: "Caller's role is not allowed (admin only)",
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
};

const ERR = (description: string) => ({
  description,
  content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
});

// ?from=&to= on the /api/clock date-range endpoints.
const CLOCK_RANGE_PARAMS = [
  {
    name: "from",
    in: "query",
    required: true,
    schema: { type: "string", format: "date" },
    description: "Inclusive lower bound on clockDate (YYYY-MM-DD).",
  },
  {
    name: "to",
    in: "query",
    required: true,
    schema: { type: "string", format: "date" },
    description: "Inclusive upper bound on clockDate (YYYY-MM-DD).",
  },
];

const CLOCK_SCOPE_PARAM = {
  name: "scope",
  in: "query",
  required: false,
  schema: { type: "string", enum: ["me"] },
  description: "Send `me` to get only your own time. Matters for admin and lead, who otherwise get everyone.",
};

const DAILY_ATTENDANCE_PARAMS = [
  ...CLOCK_RANGE_PARAMS,
  {
    name: "status",
    in: "query",
    required: false,
    schema: { type: "string", enum: ["active", "inactive", "on_leave", "absent"] },
  },
  { name: "sortDir", in: "query", required: false, schema: { type: "string", enum: ["asc", "desc"], default: "desc" }, description: "By date." },
  { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, default: 1 } },
  { name: "limit", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 31 } },
];

const DAILY_ATTENDANCE_RULES =
  "Days off are included, with a status and a note saying why; future days and days before the person joined are left out. " +
  "Several shifts on one day are combined. The range can be at most 366 days.";

const DAILY_ATTENDANCE_RESPONSES = {
  200: {
    description: "Attendance days",
    content: {
      "application/json": {
        schema: {
          type: "object",
          properties: {
            data: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  employee_id: { type: "integer", description: "Numeric employee id.", example: 7 },
                  employee_code: { type: "string", nullable: true, description: "Company employee ID.", example: "GITGI-007" },
                  name: { type: "string", example: "Sita Sharma" },
                  department: { type: "string", nullable: true, example: "Engineering" },
                  date: { type: "string", format: "date", example: "2026-12-01" },
                  clock_in: { type: "string", format: "date-time", nullable: true, description: "The day's first clock-in." },
                  clock_out: { type: "string", format: "date-time", nullable: true, description: "The day's last clock-out; null while still clocked in." },
                  break_count: { type: "integer", example: 2 },
                  break_minutes: { type: "integer", example: 60 },
                  active_minutes: { type: "integer", example: 480 },
                  overtime_minutes: { type: "integer", description: "Approved overtime for the day; already part of active_minutes.", example: 60 },
                  total_minutes: { type: "integer", description: "active_minutes + break_minutes.", example: 540 },
                  is_late: { type: "boolean" },
                  status: {
                    type: "string",
                    enum: ["active", "inactive", "on_leave", "absent"],
                    description:
                      "active = clocked in that day; on_leave = approved leave; absent = a past working day with no clock-in and no leave; inactive = weekly day off, public holiday, or no clock-in yet today.",
                  },
                  note: { type: "string", nullable: true, description: "Why there is no clock-in, when known.", example: "Holiday (Dashain)" },
                },
              },
            },
            pagination: { $ref: "#/components/schemas/AttendancePagination" },
          },
        },
      },
    },
  },
  400: ERR("Missing or invalid from/to or filter, or a range over 366 days"),
  401: ERR("Unauthenticated"),
};

// ?from=&to= on the calendar lists (calendar events, meetings): exact
// instants, so "a day" or "a month" is the viewer's own (the frontend sends
// its local boundaries). Items overlapping [from, to) are returned.
const RANGE_PARAMS = [
  {
    name: "from",
    in: "query",
    required: false,
    description:
      "Start of the range, ISO 8601 with a timezone. Items that end after this instant. URL-encode a + offset as %2B (an unencoded + is also accepted).",
    schema: { type: "string", format: "date-time", example: "2026-11-01T00:00:00+05:45" },
  },
  {
    name: "to",
    in: "query",
    required: false,
    description: "End of the range (not included), ISO 8601 with a timezone. Items that start before this instant.",
    schema: { type: "string", format: "date-time", example: "2026-12-01T00:00:00+05:45" },
  },
];

const ID_PARAM = { name: "id", in: "path", required: true, schema: { type: "integer" } };

// Calendar times (meetings, calendar events) are exact instants.
const INSTANT_OUT = {
  type: "string",
  format: "date-time",
  description: "Exact instant, always returned in UTC. Show it in the viewer's own timezone.",
  example: "2026-11-28T04:15:00.000Z",
};
const TIME_ZONE_OUT = {
  type: "string",
  nullable: true,
  description: "IANA zone the times were entered in (null for older items). Times are exact either way; this lets an edit form reopen in that zone.",
  example: "America/New_York",
};

const INSTANT_IN = {
  type: "string",
  format: "date-time",
  description:
    "Exact instant, ISO 8601 with a timezone (Z or ±HH:MM). A time without a zone is refused (400).",
};

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "HR Platform API",
      version: "1.0.0",
      description:
        "Internal HR management platform — auth, employees, leaves, standups, projects, servers, payroll, profile, reports, and integrations (Google Calendar, Discord, generic webhooks).",
    },
    servers: [
      { url: "http://localhost:6002", description: "Local development" },
    ],
    tags: [
      { name: "Health", description: "Service health check" },
      {
        name: "Auth",
        description: "Login, password change/reset, login history",
      },
      { name: "Employees", description: "Employee profiles and directory" },
      { name: "Leaves", description: "Leave requests and balances" },
      { name: "Standups", description: "Async daily standup feed" },
      {
        name: "Projects",
        description: "Projects, assignments, modules, and services",
      },
      {
        name: "Issues",
        description:
          "Native in-house issue tracker scoped to a project: issues, labels, comments, activity log, links, and attachments.",
      },
      { name: "Servers", description: "Server and environment configs" },
      {
        name: "Events",
        description: "Culture events — birthdays, anniversaries, milestones",
      },
      {
        name: "Payroll",
        description:
          "Salary, pay-frequency, and tax-profile management (admin/lead)",
      },
      {
        name: "Overtime",
        description: "Overtime requests, pay calculation, and approval",
      },
      {
        name: "Goals",
        description: "Individual, team, and company goals / KPI tracking",
      },
      {
        name: "Performance",
        description: "Performance review cycles and ratings",
      },
      {
        name: "Feedback",
        description: "Peer, manager, and public recognition feedback notes",
      },
      { name: "Profile", description: "The logged-in employee's own profile" },
      {
        name: "Documents",
        description: "Company documents page: files (PDF) and folders, organised as a tree via parentId",
      },
      { name: "Departments", description: "Active departments" },
      { name: "Designations", description: "Active designations" },
      { name: "Org Chart", description: "Reporting structure for the org chart page" },
      { name: "Reports", description: "Monthly report file submissions" },
      { name: "Dashboard", description: "Aggregate stats and trends" },
      {
        name: "Google Calendar",
        description: "Google OAuth connection and calendar sync",
      },
      {
        name: "Meetings",
        description: "Scheduled meetings backed by Google Calendar",
      },
      {
        name: "Calendar Events",
        description: "Company events on the calendar page (team lunch, town hall…). Admins manage them; everyone can view.",
      },
      {
        name: "Discord",
        description: "Discord bot / Webhook Events integration for standups",
      },
      {
        name: "Email Settings",
        description: "Per-employee SMTP configuration for leave notifications",
      },
      {
        name: "Service Credentials",
        description: "Per-employee third-party service credentials",
      },
      {
        name: "Webhooks",
        description: "Generic inbound webhook endpoint for external services",
      },
      {
        name: "FormLayout",
        description: "Dynamic onboarding form field configuration",
      },
      {
        name: "Onboard",
        description: "Public onboarding applications and contract review",
      },
      {
        name: "Offboarding",
        description:
          "Exit process initiation, checklist tasks, completion, and cancellation (admin/lead)",
      },
      {
        name: "Clock",
        description:
          "Daily clock-in/out, pause/resume tracking, today's team status, and paginated attendance history.",
      },
      {
        name: "Notifications",
        description: "Per-employee toggles for which email/security notifications to receive",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description:
            "Obtained from POST /api/auth/login. Send as `Authorization: Bearer <token>`.",
        },
      },
      schemas: {
        EmployeeRole: {
          type: "string",
          enum: ["admin", "lead", "employee", "intern"],
        },

        EmployeeStatus: {
          type: "string",
          enum: ["onboarding", "active", "on_leave", "probation", "offboarding", "terminated"],
        },

        SuccessResponse: {
          type: "object",
          properties: { success: { type: "boolean", example: true } },
        },
        PolicyAcknowledgement: {
          type: "object",
          description:
            "A policy acknowledgement row plus policy details. Only employee_id, policy_id, and the three policy_* fields are known from the query; id and acknowledged_at are guessed (see note).",
          properties: {
            id: { type: "integer", example: 31 },
            employee_id: { type: "integer", example: 7 },
            policy_id: { type: "integer", example: 3 },
            acknowledged_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            policy_title: { type: "string", example: "Code of Conduct" },
            policy_type: { type: "string", example: "company" },
            policy_category: { type: "string", example: "HR" },
          },
        },

        Document: {
          type: "object",
          description:
            "A row on the /documents page: either a PDF file or a folder. Items form a tree through parentId (null = top level).",
          properties: {
            id: { type: "integer", example: 12 },
            type: { type: "string", enum: ["file", "folder"], example: "file" },
            title: { type: "string", example: "Code of Conduct" },
            filePath: {
              type: "string",
              nullable: true,
              description: "Stored file name; null for folders.",
              example: "Code_of_Conduct-1794713986605-124611939.pdf",
            },
            uploadedBy: { type: "integer", nullable: true, example: 1 },
            isActive: { type: "boolean", example: true },
            category: { type: "string", nullable: true, example: "HR" },
            sizeBytes: { type: "integer", nullable: true, example: 183204 },
            isPinned: { type: "boolean", example: false },
            parentId: {
              type: "integer",
              nullable: true,
              description: "Id of the containing folder, or null at the top level.",
              example: null,
            },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
            uploaded_by_name: {
              type: "string",
              nullable: true,
              description: "Name of the uploader (only in the list response).",
              example: "Sita Sharma",
            },
          },
        },
        EmployeeDocument: {
          type: "object",
          description:
            "One uploaded employee document (ID, PAN, certificate, contract, ...) from employee_documents.",
          properties: {
            id: { type: "integer", example: 41 },
            empId: { type: "integer", example: 7 },
            url: {
              type: "string",
              nullable: true,
              description:
                "Signed preview link valid for 15 minutes. Omitted when the document name is not a known upload type.",
              example:
                "http://localhost:6002/api/profile/employee-docs/41/file?token=eyJhbGciOi...",
            },
            name: {
              type: "string",
              description:
                "Field name without the underscore, e.g. idFront, panBack, educationCertificate0, experienceLetter1, contract, otherDocument2.",
              example: "idFront",
            },
            filename: { type: "string", example: "idFront-1794713986605-124611939.jpeg" },
          },
        },

        Employee: {
          type: "object",
          properties: {
            id: { type: "integer", example: 7 },
            name: { type: "string", example: "Sita Sharma" },
            email: { type: "string", format: "email" },
            secondary_email: {
              type: "string",
              format: "email",
              nullable: true,
            },
            phone: { type: "string", nullable: true },
            designation_id: { type: "integer", nullable: true },
            designation: {
              type: "string",
              nullable: true,
              example: "Software Engineer",
            },
            department_id: { type: "integer", nullable: true },
            department: {
              type: "string",
              nullable: true,
              example: "Engineering",
            },
            manager_id: { type: "integer", nullable: true },
            manager_name: { type: "string", nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            dob: { type: "string", format: "date", nullable: true },
            gender: { type: "string", nullable: true },
            github_url: { type: "string", nullable: true },
            address: { type: "string", nullable: true },
            discord_username: { type: "string", nullable: true },
            panNo: { type: "string", nullable: true },
            role: { $ref: "#/components/schemas/EmployeeRole" },
            status: { $ref: "#/components/schemas/EmployeeStatus" },
            employee_id: { type: "string", nullable: true, description: "Company employee ID.", example: "GITGI-007" },
            employee_type: {
              type: "string",
              enum: ["full-time", "part-time", "intern"],
              description: "`intern` whenever role is `intern`.",
            },
            internship_days: { type: "integer", minimum: 1, maximum: 730, nullable: true, description: "Null = the default 90." },
            internship_status: { type: "string", enum: ["active", "completed", "converted", "terminated"], nullable: true, description: "Null for someone who was never an intern." },
            profile_picture: {
              type: "string",
              nullable: true,
              description: "Filename of the uploaded document.",
            },
            id_front: {
              type: "string",
              nullable: true,
              description: "Filename of the uploaded document.",
            },
            id_back: {
              type: "string",
              nullable: true,
              description: "Filename of the uploaded document.",
            },
          },
        },

        EmployeeNameItem: {
          type: "object",
          properties: {
            id: { type: "integer", example: 7 },
            name: { type: "string", example: "Sita Sharma" },
          },
        },

        EmployeeCreateRequest: {
          type: "object",
          required: ["name", "email"],
          description:
            "Department and designation are given by name and are created if they don't exist yet.",
          properties: {
            name: { type: "string" },
            email: { type: "string", format: "email" },
            secondary_email: {
              type: "string",
              format: "email",
              nullable: true,
            },
            manager_id: { type: "integer", minimum: 1, nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            designation: { type: "string", nullable: true },
            department: { type: "string", nullable: true },
            status: {
              type: "string",
              enum: ["active", "inactive", "onboarding"],
              default: "active",
              description: "`inactive` is stored as `terminated`: the person cannot log in and gets no welcome email.",
            },
            employee_type: {
              type: "string",
              enum: ["full-time", "part-time", "intern"],
              description: "Defaults to `full-time`, or `intern` when role is `intern`. Sending `intern` without a role sets the role to `intern`.",
            },
            internship_days: { type: "integer", minimum: 1, maximum: 730, nullable: true, description: "Interns only; ignored for other roles. Empty = 90." },
            role: {
              $ref: "#/components/schemas/EmployeeRole",
              description: "Defaults to `employee`.",
            },
            gender: { type: "string", nullable: true },
            github_url: { type: "string", nullable: true },
          },
        },

        EmployeeCreatedResponse: {
          type: "object",
          properties: {
            id: {
              type: "object",
              description:
                "Currently holds the whole created employee, not a bare id (see note).",
              properties: {
                id: { type: "integer" },
                name: { type: "string" },
                email: { type: "string", format: "email" },
                role: { $ref: "#/components/schemas/EmployeeRole" },
              },
            },
          },
        },

        EmployeeUpdateRequest: {
          type: "object",
          minProperties: 1,
          description:
            "Send only the fields to change. An empty body returns 400.",
          properties: {
            name: { type: "string" },
            role: { $ref: "#/components/schemas/EmployeeRole" },
            status: {
              type: "string",
              enum: ["active", "inactive"],
              description: "Admin only, and not for yourself. `inactive` is stored and returned as `terminated`; `active` brings the person back.",
            },
            employee_type: {
              type: "string",
              enum: ["full-time", "part-time", "intern"],
              description: "To make someone an intern (or stop being one), send the matching `role` too.",
            },
            internship_days: { type: "integer", minimum: 1, maximum: 730, nullable: true, description: "Admin only. Raise it to extend the internship; null = the default 90." },
            internship_status: { type: "string", enum: ["active", "completed", "converted", "terminated"], nullable: true, description: "Admin only." },
            email: { type: "string", format: "email" },
            secondary_email: {
              type: "string",
              format: "email",
              nullable: true,
            },
            phone: { type: "string", nullable: true },
            dob: { type: "string", format: "date", nullable: true },
            gender: { type: "string", nullable: true },
            address: { type: "string", nullable: true },
            github_url: { type: "string", nullable: true },
            discord_username: { type: "string", nullable: true },
            manager_id: {
              type: "integer",
              minimum: 1,
              nullable: true,
              description: "Rejected if it would create a reporting cycle.",
            },
            start_date: { type: "string", format: "date", nullable: true },
            designation: {
              type: "string",
              nullable: true,
              description: "Title; created if new.",
            },
            department: {
              type: "string",
              nullable: true,
              description: "Name; created if new.",
            },
            education_level: { type: "string", nullable: true },
            institution_name: { type: "string", nullable: true },
            field_of_study: { type: "string", nullable: true },
            graduation_date: { type: "string", format: "date", nullable: true },
            previous_experience: { type: "string", nullable: true },
            areas_of_interest: { type: "string", nullable: true },
            linkedin_url: { type: "string", nullable: true },
            portfolio_url: { type: "string", nullable: true },
          },
        },

        EmployeeBulkRow: {
          type: "object",
          additionalProperties: false,
          required: ["name", "email", "start_date", "department", "designation", "employee_type", "status"],
          description:
            "One row = the single Add Employee form. Any other column is rejected. Role comes from employee_type (intern → intern, otherwise employee).",
          properties: {
            name: { type: "string" },
            email: { type: "string", format: "email", description: "Work email; becomes the login. Must not already exist." },
            start_date: { type: "string", format: "date" },
            department: { type: "string", description: "Name of an existing active department (case-insensitive)." },
            designation: { type: "string", description: "Title of an existing active job title (case-insensitive)." },
            employee_type: { type: "string", enum: ["full-time", "part-time", "intern"] },
            status: { type: "string", enum: ["onboarding", "active", "inactive"], description: "`inactive` is stored as `terminated`." },
            manager_email: { type: "string", format: "email", nullable: true, description: "Work email of a current employee; blank for none." },
          },
        },

        EmployeeBulkCreateRequest: {
          type: "object",
          required: ["employeesToAdd"],
          properties: {
            employeesToAdd: {
              type: "array",
              minItems: 1,
              items: { $ref: "#/components/schemas/EmployeeBulkRow" },
            },
          },
        },

        EmployeeBulkCreateResponse: {
          type: "object",
          properties: {
            data: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "integer" },
                  name: { type: "string" },
                  email: { type: "string", format: "email" },
                  role: { $ref: "#/components/schemas/EmployeeRole" },
                },
              },
            },
          },
        },

        PayrollAdjustmentItem: {
          type: "object",
          properties: {
            title: {
              type: "string",
              example: "Leave Deduction — 2 day(s) beyond sick balance",
            },
            type: {
              type: "string",
              enum: ["overtime_pay", "leave_deduction", "leave_bonus"],
              description:
                "Other adjustment types may exist; only these three are summed.",
            },
            amount: {
              type: "number",
              description: "Negative for deductions.",
              example: -3000,
            },
          },
        },

        PayrollSummary: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            designation: { type: "string", nullable: true },
            department: { type: "string", nullable: true },
            salary: {
              type: "string",
              nullable: true,
              description:
                "Current salary (decimal string). null if none is set.",
            },
            pay_frequency: {
              type: "string",
              enum: ["monthly", "biweekly", "weekly"],
              nullable: true,
            },
            start_date: { type: "string", format: "date", nullable: true },
            working_days_this_month: {
              type: "integer",
              description: "Mon-Fri days in the current month.",
              example: 22,
            },
            leave_days_this_month: {
              type: "integer",
              description: "Approved leave on weekdays in the current month.",
              example: 2,
            },
            present_days: { type: "integer", example: 20 },
            daily_rate: {
              type: "integer",
              description: "salary / working days, rounded.",
              example: 2273,
            },
            expected_pay: { type: "integer", example: 45455 },
            overtime_pay: { type: "integer", example: 0 },
            leave_deduction: { type: "integer", example: 0 },
            leave_bonus: { type: "integer", example: 0 },
            net_pay: {
              type: "integer",
              description:
                "expected_pay + overtime_pay + leave_deduction + leave_bonus.",
              example: 45455,
            },
            adjustments: {
              type: "array",
              items: { $ref: "#/components/schemas/PayrollAdjustmentItem" },
            },
          },
        },
        LeaveRequest: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string" },
            leave_type: { type: "string", description: "Key of a leave type (see Settings → Leave Policy).", example: "sick" },
            start_date: { type: "string", format: "date" },
            end_date: { type: "string", format: "date" },
            half_day: { type: "boolean", description: "Half a day off; only for a one-day request. Counts as 0.5 days." },
            unpaid_days: { type: "number", description: "Set on approval: days not covered by the balance or allowance. They are deducted from salary." },
            reason: { type: "string" },
            status: {
              type: "string",
              enum: ["pending", "approved", "rejected"],
            },
            reviewer_name: { type: "string", nullable: true },
            reviewed_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            created_at: { type: "string", format: "date-time" },
          },
        },
        LeaveUpdateInput: {
          type: "object",
          properties: {
            leave_type: { type: "string", description: "Key of a leave type (see Settings → Leave Policy).", example: "sick" },
            start_date: { type: "string", format: "date" },
            end_date: { type: "string", format: "date" },
            half_day: { type: "boolean", description: "Half a day off; only for a one-day request. Counts as 0.5 days." },
            reason: { type: "string" },
          },
        },
        LeaveBalance: {
          type: "object",
          properties: {
            leave_type: { type: "string", description: "Key of a leave type (see Settings → Leave Policy).", example: "sick" },
            total: { type: "number", description: "Available so far: carried over + adjustments + earned to date." },
            taken: { type: "number" },
            remaining: { type: "number", description: "total − taken." },
            carried_over: { type: "number", description: "Unused days brought from last year." },
            adjusted: { type: "number", description: "Starting balance and manual corrections by an admin (can be negative)." },
            year_total: { type: "number", description: "What it will be by December." },
            year: { type: "integer" },
          },
        },
        LeaveReportRow: {
          type: "object",
          properties: {
            employee_id: { type: "integer", example: 7 },
            employee_name: { type: "string", example: "Sita Sharma" },
            total_leaves: {
              type: "number",
              description:
                "Total allocated leave days for the current year, summed across leave types.",
              example: 105,
            },
            taken_previous_month: {
              type: "integer",
              description:
                "Approved leave days that fall in the previous calendar month.",
              example: 2,
            },
            taken_this_month: {
              type: "integer",
              description:
                "Approved leave days that fall in the current calendar month.",
              example: 1,
            },
            remaining_leaves: {
              type: "number",
              description:
                "total_leaves minus total taken for the current year.",
              example: 98,
            },
          },
        },

        StandupCreateRequest: {
          type: "object",
          required: [
            "workedOn",
            "completed",
            "inProgress",
            "nextUp",
            "blockers",
            "links",
          ],
          properties: {
            employee_id: {
              type: "integer",
              minimum: 1,
              example: 7,
              description: "Coerced to a number server-side.",
            },
            workedOn: {
              type: "string",
              minLength: 1,
              example: "Onboarding form validation",
            },
            completed: {
              type: "string",
              minLength: 1,
              example: "Draft lookup endpoint",
            },
            inProgress: {
              type: "string",
              minLength: 1,
              example: "Swagger docs for onboarding",
            },
            nextUp: {
              type: "string",
              minLength: 1,
              example: "Leave module docs",
            },
            blockers: {
              type: "string",
              minLength: 1,
              example: "none",
              description: 'Use "none" if there are no blockers.',
            },
            links: {
              type: "string",
              minLength: 1,
              example: "none",
              description: 'Use "none" if there are no links or references.',
            },
            standup_date: {
              type: "string",
              format: "date",
              nullable: true,
              description: "Optional.",
            },
          },
        },

        Standup: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string", nullable: true },
            workedOn: { type: "string" },
            completed: { type: "string" },
            inProgress: { type: "string" },
            nextUp: { type: "string" },
            blockers: { type: "string" },
            links: { type: "string" },
            standup_date: { type: "string", format: "date" },
            created_at: { type: "string", format: "date-time" },
          },
        },
        Project: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string", example: "Gitgi Platform" },
            description: { type: "string" },
            repo_url: {
              type: "array",
              items: { type: "string", format: "uri" },
            },
            docs_url: {
              type: "array",
              items: { type: "string", format: "uri" },
            },
            status: { type: "string", enum: ["active", "archived", "on_hold"] },
            code: {
              type: "string",
              nullable: true,
              example: "QA",
              description:
                "Short uppercase code used to build human-readable issue keys (e.g. QA-1). Auto-derived from the name if not supplied at creation; immutable afterward.",
            },
            start_date: { type: "string", format: "date", nullable: true },
            expected_end_date: {
              type: "string",
              format: "date",
              nullable: true,
            },
            created_at: { type: "string", format: "date-time" },
          },
        },
        ProjectByEmployee: {
          allOf: [
            { $ref: "#/components/schemas/Project" },
            {
              type: "object",
              properties: {
                assigned_role: {
                  type: "string",
                  enum: ["admin", "member", "viewer"],
                },
                modules: {
                  type: "array",
                  items: { $ref: "#/components/schemas/Module" },
                },
              },
            },
          ],
        },
        Module: {
          type: "object",
          description: "Replaces the old Milestone — a module has real ownership (lead_id) and its own subset of the team (see /projects/{id}/modules/{mid}/members), not just a label with a deadline.",
          properties: {
            id: { type: "integer" },
            project_id: { type: "integer" },
            name: { type: "string" },
            description: { type: "string", nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            target_date: { type: "string", format: "date" },
            status: {
              type: "string",
              enum: ["backlog", "planned", "in_progress", "completed", "cancelled"],
            },
            lead_id: { type: "integer", nullable: true },
            lead_name: { type: "string", nullable: true },
          },
        },
        Assignment: {
          type: "object",
          properties: {
            id: { type: "integer" },
            project_id: { type: "integer" },
            employee_id: { type: "integer" },
            name: { type: "string" },
            designation: { type: "string" },
            profile_picture: { type: "string", nullable: true },
            role: {
              type: "string",
              description: "Permission tier (not the person's HR-wide role) — admin can manage this project's team/modules without a global HR admin; viewer cannot write issues.",
              enum: ["admin", "member", "viewer"],
            },
            timezone: { type: "string" },
          },
        },
        IssueLabel: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            color: { type: "string", example: "#6b7280" },
          },
        },
        Issue: {
          type: "object",
          properties: {
            id: { type: "integer" },
            project_id: { type: "integer" },
            project_name: { type: "string", description: "Only present on GET /issues/mine, which spans multiple projects." },
            sequence_number: { type: "integer", description: "Per-project counter, assigned atomically at creation." },
            issue_key: { type: "string", example: "QA-1", description: "project.code + '-' + sequence_number. Only present on GET /issues (list), not create/update responses." },
            title: { type: "string" },
            description: { type: "string", nullable: true },
            status: {
              type: "string",
              enum: ["backlog", "todo", "in_progress", "done", "cancelled"],
            },
            priority: {
              type: "string",
              enum: ["urgent", "high", "medium", "low", "none"],
            },
            type: {
              type: "string",
              enum: ["epic", "story", "task", "bug", "subtask"],
              description:
                "Epics never have a parent_issue_id; subtasks always require one pointing at a story/task/bug; story/task/bug may optionally point at an epic.",
            },
            parent_issue_id: { type: "integer", nullable: true },
            assignee_id: { type: "integer", nullable: true },
            assignee_name: { type: "string", nullable: true },
            module_id: { type: "integer", nullable: true },
            due_date: { type: "string", format: "date", nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            completed_at: {
              type: "string",
              format: "date-time",
              nullable: true,
              description:
                "Read-only. Set automatically when status transitions to done, cleared when reopened — never settable via the request body.",
            },
            sort_order: { type: "integer" },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time" },
            labels: {
              type: "array",
              items: { $ref: "#/components/schemas/IssueLabel" },
            },
          },
        },
        IssueComment: {
          type: "object",
          properties: {
            id: { type: "integer" },
            issue_id: { type: "integer" },
            body: { type: "string" },
            created_by: { type: "integer", nullable: true },
            created_by_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        IssueActivity: {
          type: "object",
          properties: {
            id: { type: "integer" },
            issue_id: { type: "integer" },
            actor_id: { type: "integer", nullable: true },
            actor_name: { type: "string", nullable: true },
            verb: { type: "string", example: "updated" },
            field: { type: "string", nullable: true },
            old_value: { type: "string", nullable: true },
            new_value: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        IssueLink: {
          type: "object",
          properties: {
            id: { type: "integer" },
            link_type: {
              type: "string",
              enum: ["blocks", "relates_to", "duplicates"],
            },
            label: {
              type: "string",
              description:
                "Human-readable label resolved for whichever side this issue is on, e.g. 'blocks' vs 'is blocked by'.",
              example: "is blocked by",
            },
            other_issue_id: { type: "integer" },
            other_issue_title: { type: "string" },
            other_issue_status: { type: "string" },
            created_at: { type: "string", format: "date-time" },
          },
        },
        IssueAttachment: {
          type: "object",
          properties: {
            id: { type: "integer" },
            issue_id: { type: "integer" },
            file_name: { type: "string" },
            mime_type: { type: "string" },
            file_size: { type: "integer", description: "Bytes" },
            uploaded_by: { type: "integer", nullable: true },
            uploaded_by_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        Server: {
          type: "object",
          properties: {
            id: { type: "integer" },
            project_id: { type: "integer", nullable: true },
            project_name: { type: "string", nullable: true },
            name: { type: "string", example: "prod-api-01" },
            environment: {
              type: "string",
              enum: ["development", "staging", "production"],
            },
            ip_address: {
              type: "string",
              example: "192.168.1.10",
              description:
                "Masked as •••••••• when is_sensitive=true and show_sensitive is not requested",
            },
            domain: {
              type: "string",
              example: "api.company.com",
              nullable: true,
            },
            ssh_user: {
              type: "string",
              example: "deploy",
              description:
                "Masked as •••••••• when is_sensitive=true and show_sensitive is not requested",
            },
            notes: { type: "string", nullable: true },
            is_sensitive: { type: "boolean" },
          },
        },
        CultureEvent: {
          type: "object",
          properties: {
            id: { type: "integer" },
            title: { type: "string", example: "Jane's Birthday" },
            event_type: {
              type: "string",
              enum: ["birthday", "anniversary", "team_event", "milestone"],
            },
            employee_id: { type: "integer", nullable: true },
            employee_name: { type: "string", nullable: true },
            event_date: { type: "string", format: "date" },
            description: { type: "string", nullable: true },
          },
        },

        Overtime: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string", nullable: true },
            project_id: { type: "integer", nullable: true },
            project_name: { type: "string", nullable: true },
            work_date: { type: "string", format: "date" },
            hours: { type: "string", example: "3.50" },
            reason: { type: "string" },
            approved_by_name: { type: "string" },
            status: { type: "string", enum: ["pending", "approved", "rejected"], nullable: true },
            reviewed_by: { type: "integer", nullable: true },
            reviewer_name: { type: "string", nullable: true },
            reviewed_at: { type: "string", format: "date-time", nullable: true },
            hourly_rate: { type: "string", nullable: true },
            overtime_rate: { type: "string", nullable: true, description: "hourly_rate × 1.5" },
            amount: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        OvertimeCreateInput: {
          type: "object",
          required: ["employee_id", "work_date", "hours", "reason", "approved_by_name"],
          properties: {
            employee_id: { type: "integer" },
            project_id: { type: "integer", nullable: true },
            work_date: { type: "string", format: "date" },
            hours: { type: "number", minimum: 0, maximum: 16, example: 3.5 },
            reason: { type: "string" },
            approved_by_name: { type: "string", description: "Name of the person who verbally/manually pre-approved this overtime" },
          },
        },
        OvertimeUpdateInput: {
          type: "object",
          required: ["work_date", "hours", "reason", "approved_by_name"],
          properties: {
            project_id: { type: "integer", nullable: true },
            work_date: { type: "string", format: "date" },
            hours: { type: "number", minimum: 0, maximum: 16 },
            reason: { type: "string" },
            approved_by_name: { type: "string" },
          },
        },

        LoginRequest: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: {
              type: "string",
              format: "email",
              description: "Must be on an allowed organization domain",
            },
            password: { type: "string", format: "password" },
            company: { type: "string", description: "Only to answer a `requiresCompany` response: the slug that was picked" },
          },
        },
        UserSummary: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            role: { type: "string", enum: ["admin", "lead", "employee"] },
            designation: { type: "string" },
            department: { type: "string" },
          },
        },
        LoginResponse: {
          type: "object",
          properties: {
            token: { type: "string", description: "JWT, valid for 7 days" },
            user: { $ref: "#/components/schemas/UserSummary" },
          },
        },
        RequiresTwoFactorResponse: {
          type: "object",
          description:
            "Returned instead of LoginResponse when the account has 2FA enabled and the request isn't from a trusted device. Pass tempToken to one of the /2fa/*/verify endpoints to finish signing in.",
          properties: {
            requiresTwoFactor: { type: "boolean", example: true },
            tempToken: {
              type: "string",
              description:
                "Short-lived (5 min) token identifying the pending login",
            },
          },
        },
        ChangePasswordRequest: {
          type: "object",
          required: ["new_password"],
          properties: {
            current_password: {
              type: "string",
              format: "password",
              description: "Required if the account already has a password set",
            },
            new_password: { type: "string", format: "password", minLength: 6 },
          },
        },
        ForgotPasswordRequest: {
          type: "object",
          required: ["email"],
          properties: { email: { type: "string", format: "email" } },
        },
        ResetPasswordRequest: {
          type: "object",
          required: ["token", "new_password"],
          properties: {
            token: {
              type: "string",
              description: "Token from the reset-password email link",
            },
            new_password: { type: "string", format: "password", minLength: 6 },
          },
        },
        MessageResponse: {
          type: "object",
          properties: { message: { type: "string" } },
        },
        LoginHistoryEntry: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer", nullable: true },
            employee_name: {
              type: "string",
              nullable: true,
              description: "Only present on the admin, all-employees listing",
            },
            email: { type: "string", format: "email" },
            ip_address: { type: "string", nullable: true },
            user_agent: { type: "string", nullable: true },
            success: { type: "boolean" },
            failure_reason: {
              type: "string",
              nullable: true,
              enum: ["user_not_found", "no_password_set", "invalid_password"],
            },
            created_at: { type: "string", format: "date-time" },
          },
        },
        PaginatedLoginHistory: {
          type: "object",
          properties: {
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/LoginHistoryEntry" },
            },
            meta: {
              type: "object",
              properties: {
                total: { type: "integer" },
                page: { type: "integer" },
                pageSize: { type: "integer" },
                totalPages: { type: "integer" },
              },
            },
          },
        },

        WelcomeStatus: {
          type: "object",
          properties: {
            seen: { type: "boolean" },
            seen_at: { type: "string", format: "date-time", nullable: true },
          },
        },
        TwoFactorStatus: {
          type: "object",
          properties: {
            enabled: { type: "boolean" },
            backupCodesRemaining: { type: "integer" },
            should_prompt: {
              type: "boolean",
              description: "True when 2FA is off and \"Setup later\" wasn't clicked in the last 30 days — the frontend shows the 2FA setup screen after login only then.",
            },
            prompt_dismissed_at: { type: "string", format: "date-time", nullable: true },
          },
        },
        TwoFactorSetup: {
          type: "object",
          properties: {
            secret: {
              type: "string",
              description:
                "Base32 TOTP secret — pass back unchanged to POST /2fa/enable",
            },
            otpauthUrl: { type: "string", format: "uri" },
            qrDataUrl: {
              type: "string",
              description:
                "data: URL of a QR code encoding otpauthUrl, ready to render in an <img> tag",
            },
          },
        },
        TwoFactorEnableInput: {
          type: "object",
          required: ["code", "secret"],
          properties: {
            code: {
              type: "string",
              description:
                "6-digit code from the authenticator app, to confirm the secret was scanned correctly",
            },
            secret: {
              type: "string",
              description: "The secret returned by POST /2fa/setup",
            },
          },
        },
        BackupCodesResponse: {
          type: "object",
          properties: {
            backupCodes: {
              type: "array",
              items: { type: "string", example: "A1B2C3-D4E5F6" },
              description:
                "Shown once — each code can be used in place of an authenticator code exactly one time",
            },
          },
        },
        TwoFactorDisableInput: {
          type: "object",
          required: ["password", "code"],
          properties: {
            password: { type: "string", format: "password" },
            code: { type: "string", description: "6-digit authenticator code" },
          },
        },
        TwoFactorCodeInput: {
          type: "object",
          required: ["code"],
          properties: {
            code: { type: "string", description: "6-digit authenticator code" },
          },
        },
        TrustedDevice: {
          type: "object",
          properties: {
            id: { type: "integer" },
            ip_address: { type: "string", nullable: true },
            user_agent: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
            last_used_at: { type: "string", format: "date-time" },
            expires_at: { type: "string", format: "date-time" },
          },
        },
        TempTokenInput: {
          type: "object",
          required: ["tempToken"],
          properties: {
            tempToken: {
              type: "string",
              description: "tempToken returned by POST /auth/login",
            },
          },
        },
        RevokedCount: {
          type: "object",
          properties: { revokedCount: { type: "integer" } },
        },
        TempTokenWithCodeInput: {
          type: "object",
          required: ["tempToken", "code"],
          properties: {
            tempToken: {
              type: "string",
              description: "tempToken returned by POST /auth/login",
            },
            code: {
              type: "string",
              description:
                "Authenticator code (/2fa/verify), backup code (/2fa/backup/verify), or emailed code (/2fa/email-otp/verify)",
            },
            rememberDevice: {
              type: "boolean",
              default: false,
              description:
                "If true, sets a 30-day trustedDevice cookie so future logins from this browser skip 2FA",
            },
          },
        },

        DashboardStats: {
          type: "object",
          properties: {
            total_active: { type: "integer" },
            on_leave_today: { type: "integer" },
            present_today: { type: "integer" },
            new_hires_month: { type: "integer" },
            pending_leaves: { type: "integer" },
            standups_today: { type: "integer" },
            active_projects: { type: "integer" },
          },
        },
        TrendPoint: {
          type: "object",
          properties: {
            date: { type: "string", format: "date" },
            count: { type: "integer" },
          },
        },

        PayrollEmployee: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            designation: { type: "string" },
            department: { type: "string" },
            role: { type: "string", enum: ["admin", "lead", "employee"] },
            salary: { type: "number", nullable: true },
            pay_frequency: {
              type: "string",
              enum: ["monthly", "biweekly", "weekly"],
              nullable: true,
            },
          },
        },
        SalaryUpdateInput: {
          type: "object",
          properties: {
            salary: { type: "number", nullable: true },
            pay_frequency: {
              type: "string",
              enum: ["monthly", "biweekly", "weekly"],
              default: "monthly",
            },
          },
        },
        AdminPasswordResetInput: {
          type: "object",
          required: ["password"],
          properties: {
            password: { type: "string", format: "password", minLength: 6 },
          },
        },
        PayrollTaxEmployee: {
          type: "object",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            designation: { type: "string" },
            department: { type: "string" },
            role: { type: "string", enum: ["admin", "lead", "employee"] },
            salary: { type: "number", nullable: true },
            pay_frequency: {
              type: "string",
              enum: ["monthly", "biweekly", "weekly"],
              nullable: true,
            },
            tax_id: { type: "string", nullable: true },
            country: { type: "string" },
            filing_status: {
              type: "string",
              enum: ["single", "married", "head_of_household"],
            },
            tax_regime: { type: "string", enum: ["old", "new"] },
            exemptions: { type: "number" },
            additional_withholding: { type: "number" },
            notes: { type: "string", nullable: true },
            annual_salary: { type: "number" },
            taxable_income: { type: "number" },
            estimated_annual_tax: { type: "number" },
            estimated_monthly_tax: { type: "number" },
            effective_rate: {
              type: "number",
              description: "Estimated effective tax rate as a percentage",
            },
          },
        },
        TaxProfileInput: {
          type: "object",
          properties: {
            tax_id: { type: "string" },
            country: { type: "string", default: "Nepal" },
            filing_status: {
              type: "string",
              enum: ["single", "married", "head_of_household"],
              default: "single",
            },
            tax_regime: {
              type: "string",
              enum: ["old", "new"],
              default: "new",
            },
            exemptions: { type: "number", default: 0 },
            additional_withholding: { type: "number", default: 0 },
            notes: { type: "string" },
          },
        },

        Goal: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string" },
            department: { type: "string" },
            title: { type: "string" },
            description: { type: "string", nullable: true },
            category: {
              type: "string",
              enum: ["individual", "team", "company"],
            },
            metric_unit: { type: "string", example: "%" },
            target_value: { type: "number" },
            current_value: { type: "number" },
            weight: { type: "integer", minimum: 1, maximum: 5 },
            status: {
              type: "string",
              enum: [
                "not_started",
                "in_progress",
                "at_risk",
                "completed",
                "missed",
              ],
            },
            start_date: { type: "string", format: "date", nullable: true },
            due_date: { type: "string", format: "date", nullable: true },
            created_by_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        GoalInput: {
          type: "object",
          required: ["title"],
          properties: {
            employee_id: {
              type: "integer",
              description: "Admin/lead only — defaults to self",
            },
            title: { type: "string" },
            description: { type: "string" },
            category: {
              type: "string",
              enum: ["individual", "team", "company"],
              default: "individual",
            },
            metric_unit: { type: "string", default: "%" },
            target_value: { type: "number", default: 100 },
            current_value: { type: "number", default: 0 },
            weight: { type: "integer", default: 3 },
            status: {
              type: "string",
              enum: [
                "not_started",
                "in_progress",
                "at_risk",
                "completed",
                "missed",
              ],
            },
            start_date: { type: "string", format: "date" },
            due_date: { type: "string", format: "date" },
          },
        },
        GoalProgressInput: {
          type: "object",
          properties: {
            current_value: { type: "number" },
            status: {
              type: "string",
              enum: [
                "not_started",
                "in_progress",
                "at_risk",
                "completed",
                "missed",
              ],
            },
          },
        },
        GoalSummary: {
          type: "object",
          properties: {
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            total_goals: { type: "integer" },
            completed_goals: { type: "integer" },
            at_risk_goals: { type: "integer" },
            avg_progress: {
              type: "number",
              nullable: true,
              description: "Average completion percentage across goals",
            },
          },
        },

        PerformanceReview: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string" },
            department: { type: "string" },
            reviewer_id: { type: "integer", nullable: true },
            reviewer_name: { type: "string", nullable: true },
            review_period: { type: "string", example: "2026-H1" },
            overall_rating: {
              type: "number",
              nullable: true,
              minimum: 1,
              maximum: 5,
            },
            category_ratings: {
              type: "object",
              additionalProperties: { type: "number" },
              example: {
                technical: 4,
                communication: 5,
                teamwork: 4,
                ownership: 4,
              },
            },
            strengths: { type: "string", nullable: true },
            improvements: { type: "string", nullable: true },
            manager_comments: { type: "string", nullable: true },
            employee_comments: { type: "string", nullable: true },
            status: {
              type: "string",
              enum: ["draft", "submitted", "acknowledged"],
            },
            submitted_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            acknowledged_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            created_at: { type: "string", format: "date-time" },
          },
        },
        PerformanceReviewInput: {
          type: "object",
          required: ["employee_id", "review_period"],
          properties: {
            employee_id: { type: "integer" },
            review_period: { type: "string", example: "2026-H1" },
            overall_rating: { type: "number", minimum: 1, maximum: 5 },
            category_ratings: {
              type: "object",
              additionalProperties: { type: "number" },
            },
            strengths: { type: "string" },
            improvements: { type: "string" },
            manager_comments: { type: "string" },
          },
        },
        PerformanceAcknowledgeInput: {
          type: "object",
          properties: { employee_comments: { type: "string" } },
        },
        RatingTrendPoint: {
          type: "object",
          properties: {
            review_period: { type: "string" },
            overall_rating: { type: "number" },
          },
        },

        FeedbackNote: {
          type: "object",
          properties: {
            id: { type: "integer" },
            from_employee_id: { type: "integer" },
            from_name: { type: "string" },
            from_designation: { type: "string" },
            to_employee_id: { type: "integer" },
            to_name: { type: "string" },
            to_designation: { type: "string" },
            feedback_type: {
              type: "string",
              enum: ["praise", "constructive", "peer", "manager"],
            },
            visibility: { type: "string", enum: ["public", "private"] },
            message: { type: "string" },
            project_id: { type: "integer", nullable: true },
            project_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time" },
          },
        },
        FeedbackInput: {
          type: "object",
          required: ["to_employee_id", "message"],
          properties: {
            to_employee_id: { type: "integer" },
            feedback_type: {
              type: "string",
              enum: ["praise", "constructive", "peer", "manager"],
              default: "praise",
            },
            visibility: {
              type: "string",
              enum: ["public", "private"],
              default: "public",
            },
            message: { type: "string" },
            project_id: { type: "integer" },
          },
        },
        FeedbackSummary: {
          type: "object",
          properties: {
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            total_received: { type: "integer" },
            praise_count: { type: "integer" },
            constructive_count: { type: "integer" },
          },
        },

        Profile: {
          type: "object",
          properties: {
            id: { type: "integer", example: 1 },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            phone: { type: "string", nullable: true },
            secondary_email: {
              type: "string",
              format: "email",
              nullable: true,
            },
            designation_id: { type: "integer", nullable: true },
            designation: { type: "string", nullable: true },
            department_id: { type: "integer", nullable: true },
            department: { type: "string", nullable: true },
            manager_id: { type: "integer", nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            dob: { type: "string", format: "date", nullable: true },
            gender: {
              type: "string",
              enum: ["male", "female", "other"],
              nullable: true,
            },
            github_url: { type: "string", format: "uri", nullable: true },
            address: { type: "string", nullable: true },
            discord_username: { type: "string", nullable: true },
            panNo: { type: "string", nullable: true },
            role: { type: "string", enum: ["admin", "lead", "employee"] },
            status: { type: "string", example: "active" },
            profile_picture: {
              type: "string",
              nullable: true,
              description: "Stored filename, not a URL",
              example: "1792056880927_ibbowzmnkwb.jpeg",
            },
            id_front: {
              type: "string",
              nullable: true,
              description: "Stored filename",
            },
            id_back: {
              type: "string",
              nullable: true,
              description: "Stored filename",
            },
          },
        },
        ProfileUpdateInput: {
          type: "object",
          properties: {
            name: { type: "string", minLength: 1, maxLength: 100 },
            email: { type: "string", format: "email" },
            secondary_email: {
              type: "string",
              format: "email",
              nullable: true,
            },
            phone: { type: "string", nullable: true, example: "9800000000" },
            dob: { type: "string", format: "date", nullable: true },
            gender: {
              type: "string",
              enum: ["male", "female", "other"],
              nullable: true,
            },
            address: { type: "string", maxLength: 255, nullable: true },
            profile_picture: {
              type: "string",
              nullable: true,
              description: "Stored filename, not a URL",
            },
            designation: { type: "string", maxLength: 100, nullable: true },
            department: { type: "string", maxLength: 100, nullable: true },
            department_id: { type: "integer", nullable: true },
            manager_id: { type: "integer", nullable: true },
            start_date: { type: "string", format: "date", nullable: true },
            github_url: { type: "string", format: "uri", nullable: true },
            discord_username: { type: "string", nullable: true },
          },
        },
        UploadResponse: {
          type: "object",
          properties: { filename: { type: "string" } },
        },

        MonthlyReport: {
          type: "object",
          properties: {
            id: { type: "integer" },
            employee_id: { type: "integer" },
            employee_name: { type: "string" },
            designation: { type: "string" },
            department: { type: "string" },
            title: { type: "string" },
            month: { type: "integer", minimum: 1, maximum: 12 },
            year: { type: "integer" },
            file_name: { type: "string" },
            file_size: { type: "integer" },
            notes: { type: "string", nullable: true },
            submitted_at: { type: "string", format: "date-time" },
          },
        },

        GoogleAuthUrl: {
          type: "object",
          properties: { url: { type: "string", format: "uri" } },
        },
        GoogleStatus: {
          type: "object",
          properties: {
            connected: { type: "boolean" },
            webhookActive: { type: "boolean" },
          },
        },
        GoogleSyncResult: {
          type: "object",
          properties: { synced: { type: "integer" } },
        },
        Meeting: {
          type: "object",
          properties: {
            id: { type: "integer" },
            title: { type: "string" },
            description: { type: "string", nullable: true },
            start_datetime: INSTANT_OUT,
            end_datetime: INSTANT_OUT,
            attendees: {
              type: "array",
              items: { type: "string", format: "email" },
            },
            google_event_id: { type: "string", nullable: true },
            meet_link: { type: "string", format: "uri", nullable: true },
            time_zone: TIME_ZONE_OUT,
            status: { type: "string", enum: ["scheduled", "cancelled"] },
            created_by: { type: "integer", nullable: true },
            creator_name: { type: "string", nullable: true },
          },
        },
        MeetingInput: {
          type: "object",
          required: ["title", "start_datetime", "end_datetime"],
          properties: {
            title: { type: "string" },
            description: { type: "string", nullable: true },
            start_datetime: { ...INSTANT_IN, example: "2026-11-28T10:00:00+05:45" },
            end_datetime: { ...INSTANT_IN, example: "2026-11-28T10:30:00+05:45" },
            attendees: {
              type: "array",
              items: { type: "string", format: "email" },
            },
            time_zone: {
              type: "string",
              nullable: true,
              description:
                "IANA zone the times were entered in. Stored, and sets which zone Google shows the event in (attendees still see their own local time; Google falls back to APP_TIMEZONE).",
              example: "America/New_York",
            },
          },
        },
        CalendarEvent: {
          type: "object",
          properties: {
            id: { type: "integer" },
            title: { type: "string" },
            description: { type: "string", nullable: true },
            start_datetime: INSTANT_OUT,
            end_datetime: INSTANT_OUT,
            event_type: { type: "string", enum: ["in-person", "online"] },
            location: { type: "string", nullable: true, description: "Set for in-person events only" },
            meet_link: { type: "string", nullable: true, description: "Set for online events only" },
            attendees: {
              type: "array",
              items: { type: "string", format: "email" },
              description: "Lower-cased, unique",
            },
            time_zone: TIME_ZONE_OUT,
            created_by: { type: "integer", nullable: true },
            creator_name: { type: "string", nullable: true },
            created_at: { type: "string", format: "date-time", nullable: true },
            updated_at: { type: "string", format: "date-time", nullable: true },
          },
        },
        CalendarEventInput: {
          type: "object",
          required: ["title", "start_datetime", "end_datetime", "event_type"],
          description:
            "end_datetime must be after start_datetime. location is required when event_type is in-person; only the field matching event_type is kept (location for in-person, meet_link for online).",
          properties: {
            title: { type: "string", maxLength: 255, example: "Team lunch" },
            description: { type: "string", nullable: true },
            start_datetime: { ...INSTANT_IN, example: "2026-11-28T13:00:00+05:45" },
            end_datetime: { ...INSTANT_IN, example: "2026-11-28T14:00:00+05:45" },
            event_type: { type: "string", enum: ["in-person", "online"] },
            location: { type: "string", maxLength: 255, nullable: true, example: "Pokhara" },
            meet_link: { type: "string", maxLength: 500, nullable: true },
            attendees: {
              type: "array",
              items: { type: "string", format: "email" },
            },
            time_zone: {
              type: "string",
              nullable: true,
              maxLength: 64,
              description: "IANA zone the times were entered in. Stored so the edit form reopens in it.",
              example: "Asia/Kathmandu",
            },
          },
        },

        EmailSettings: {
          type: "object",
          properties: {
            smtp_host: { type: "string" },
            smtp_port: { type: "integer" },
            smtp_user: { type: "string" },
            smtp_from: { type: "string" },
            default_to: { type: "string", nullable: true },
            default_cc: { type: "string", nullable: true },
            default_bcc: { type: "string", nullable: true },
          },
        },
        EmailSettingsInput: {
          type: "object",
          required: ["smtp_host", "smtp_user"],
          properties: {
            smtp_host: { type: "string" },
            smtp_port: { type: "integer", default: 587 },
            smtp_user: { type: "string" },
            smtp_pass: {
              type: "string",
              format: "password",
              description:
                "Required on initial setup; omit to keep the stored password unchanged",
            },
            smtp_from: { type: "string" },
            default_to: { type: "string" },
            default_cc: { type: "string" },
            default_bcc: { type: "string" },
          },
        },

        ServiceCredential: {
          type: "object",
          properties: {
            service_name: { type: "string", example: "AWS Console" },
            username: { type: "string" },
            notes: { type: "string", nullable: true },
            updated_at: { type: "string", format: "date-time" },
          },
        },
        ServiceCredentialInput: {
          type: "object",
          required: ["service_name"],
          properties: {
            service_name: { type: "string" },
            username: { type: "string" },
            password: {
              type: "string",
              format: "password",
              description: "Left unchanged if omitted/blank on update",
            },
            notes: { type: "string" },
          },
        },
        FormLayoutField: {
          type: "object",
          required: ["name", "required"],
          properties: {
            name: { type: "string", example: "dob" },
            required: { type: "boolean", example: true },
          },
        },
        FormLayoutSections: {
          type: "object",
          description:
            "One key per forms_layout row: `<intern|employee>_onboard_<personal|educational|experience|emergency|documents|other>`. All keys in a request must share the same type; only the sections sent are saved.",
          additionalProperties: {
            type: "array",
            items: { $ref: "#/components/schemas/FormLayoutField" },
          },
          example: {
            intern_onboard_personal: [
              { name: "dob", required: true },
              { name: "phone", required: false },
            ],
            intern_onboard_educational: [
              { name: "institutionName", required: true },
            ],
          },
        },
        ContractTemplateInfo: {
          type: "object",
          nullable: true,
          properties: {
            filename: { type: "string" },
            originalName: { type: "string", example: "intern_contract.pdf" },
          },
        },
        FormLayoutResponse: {
          type: "object",
          properties: {
            data: {
              allOf: [{ $ref: "#/components/schemas/FormLayoutSections" }],
              description:
                "Configured sections keyed by forms_layout.name, plus `contractTemplate`.",
            },
            contractTemplate: { $ref: "#/components/schemas/ContractTemplateInfo" },
          },
        },
        OnboardProfile: {
          type: "object",
          properties: {
            id: { type: "integer", example: 12 },
            name: { type: "string", example: "Sita Sharma" },
            email: { type: "string", format: "email" },
            gender: { type: "string", example: "female" },
            dob: { type: "string", format: "date", nullable: true },
            phone: { type: "string", nullable: true },
            current_address: { type: "string", nullable: true },
            emergency_contact: { type: "string", nullable: true },
            github_url: { type: "string", nullable: true },
            linkedin_url: { type: "string", nullable: true },
            designation: { type: "string", nullable: true },
            role: { type: "string", enum: ["intern", "employee", "admin"] },
            tech_stack: {
              type: "array",
              items: { type: "string" },
              nullable: true,
            },
            previous_experience: { type: "string", nullable: true },
            nda_path: { type: "string", nullable: true },
            citizenship_front_path: { type: "string", nullable: true },
            citizenship_back_path: { type: "string", nullable: true },
            pan_path: { type: "string", nullable: true },
            passout_certificate_path: { type: "string", nullable: true },
            photo_path: { type: "string", nullable: true },
            source: {
              type: "string",
              nullable: true,
              description: "Origin of a seeded draft, e.g. the job portal.",
            },
            source_application_id: { type: "string", nullable: true },
            is_active: { type: "boolean", description: "false once approved." },
          },
        },
        OnboardDraft: {
          type: "object",
          description: "Limited, pre-auth view of a job-portal-seeded draft.",
          properties: {
            name: { type: "string" },
            linkedin_url: { type: "string", nullable: true },
            github_url: { type: "string", nullable: true },
            previous_experience: { type: "string", nullable: true },
            role: {
              type: "string",
              enum: ["intern", "employee", "admin"],
              description:
                "Used by the frontend to warn if the wrong form is being filled.",
            },
          },
        },

        OnboardDraftResponse: {
          type: "object",
          required: ["found"],
          properties: {
            found: { type: "boolean" },
            data: { $ref: "#/components/schemas/OnboardDraft" },
          },
        },

        // employee_onboarding_profile.role
        OnboardRole: {
          type: "string",
          enum: ["intern", "employee", "admin"],
        },

        OnboardPayload: {
          type: "object",
          description:
            "JSON object sent as a string in the multipart `payload` field. Align with your employeeOnboardingProfile model.",
          required: ["name", "email", "role"],
          properties: {
            name: { type: "string" },
            email: { type: "string", format: "email" },
            gender: { type: "string" },
            dob: { type: "string", format: "date" },
            phone: { type: "string" },
            current_address: { type: "string" },
            emergency_contact: { type: "string" },
            github_url: { type: "string" },
            linkedin_url: { type: "string" },
            designation: { type: "string" },
            role: { $ref: "#/components/schemas/OnboardRole" },
            tech_stack: { type: "array", items: { type: "string" } },
            previous_experience: { type: "string" },
          },
        },

        OnboardSubmitRequest: {
          type: "object",
          required: [
            "payload",
            "contract",
            "citizenshipFront",
            "citizenshipBack",
            "panCard",
            "passoutCertificate",
            "passportPhoto",
          ],
          properties: {
            payload: {
              type: "string",
              description: "JSON-stringified OnboardPayload. `role` must be `intern` or `employee`; anything else is rejected with 400 (admin access goes through POST /onboard/request-access).",
              example:
                '{"name":"Sita Sharma","email":"sita@example.com","role":"intern"}',
            },
            contract: {
              type: "string",
              format: "binary",
              description: "Signed NDA/contract.",
            },
            citizenshipFront: { type: "string", format: "binary" },
            citizenshipBack: { type: "string", format: "binary" },
            panCard: { type: "string", format: "binary" },
            passoutCertificate: { type: "string", format: "binary" },
            passportPhoto: { type: "string", format: "binary" },
          },
        },
        ClockStatus: {
          type: "string",
          enum: ["idle", "running", "paused", "done"],
          description:
            "idle = no clock-in record for the date, running = clocked in, paused = a pause has no resume yet, done = clocked out.",
        },

        ClockRecord: {
          type: "object",
          description:
            "A row from employee_daily_clock. Confirm columns against your drizzle model.",
          properties: {
            id: { type: "integer", example: 101 },
            employeeId: { type: "integer", example: 7 },
            clockDate: {
              type: "string",
              format: "date",
              example: "2026-10-20",
            },
            clockIn: { type: "string", format: "date-time" },
            clockOut: { type: "string", format: "date-time", nullable: true },
          },
        },

        ClockPause: {
          type: "object",
          description:
            "A row from employee_clock_pauses. Confirm columns against your drizzle model.",
          properties: {
            id: { type: "integer", example: 55 },
            clockId: { type: "integer", example: 101 },
            pause: { type: "string", format: "date-time" },
            resume: {
              type: "string",
              format: "date-time",
              nullable: true,
              description: "null while the clock is still paused.",
            },
            reason: { type: "string", nullable: true, example: "Lunch break" },
            createdAt: { type: "string", format: "date-time" },
          },
        },

        ClockPauseReasonRequest: {
          type: "object",
          required: ["reason"],
          properties: {
            reason: {
              type: "string",
              minLength: 1,
              example: "Lunch break",
              description: "Must not be blank.",
            },
          },
        },

        ClockInResponse: {
          type: "object",
          properties: {
            message: { type: "string", example: "clock in sucessfull" },
            clockInTime: { type: "string", format: "date-time" },
          },
        },

        ClockOutResponse: {
          type: "object",
          properties: {
            message: { type: "string", example: "clock out sucessfull" },
            result: { $ref: "#/components/schemas/ClockRecord" },
          },
        },

        ClockPauseEntry: {
          type: "object",
          description: "Pause entry inside the current user's clock summary.",
          properties: {
            id: {
              type: "integer",
              nullable: true,
              description:
                "null when the day has no pauses (see note on GET /clock).",
            },
            pause: { type: "string", format: "date-time", nullable: true },
            resume: { type: "string", format: "date-time", nullable: true },
            reason: { type: "string", nullable: true },
            pauseDuration: {
              type: "integer",
              nullable: true,
              description:
                "Seconds. Measured to the resume time, or to clock-out if never resumed. null while still paused and not clocked out.",
            },
          },
        },

        ClockSummary: {
          type: "object",
          properties: {
            status: { $ref: "#/components/schemas/ClockStatus" },
            clockIn: { type: "string", format: "date-time", nullable: true },
            clockOut: { type: "string", format: "date-time", nullable: true },
            totalPauseDuration: {
              type: "integer",
              description: "Total paused seconds for the date.",
              example: 1800,
            },
            employeeId: { type: "integer", nullable: true },
            pauses: {
              type: "array",
              items: { $ref: "#/components/schemas/ClockPauseEntry" },
            },
          },
        },

        ClockSummaryResponse: {
          type: "object",
          properties: { result: { $ref: "#/components/schemas/ClockSummary" } },
        },

        ClockPauseListResponse: {
          type: "object",
          properties: {
            message: { type: "string", example: "Clock Paused Sucessfully" },
            result: {
              type: "array",
              items: { $ref: "#/components/schemas/ClockPause" },
              description: "All pause rows for the day's clock record.",
            },
          },
        },

        ClockResumeResponse: {
          type: "object",
          properties: {
            result: {
              type: "array",
              items: { $ref: "#/components/schemas/ClockPause" },
              description: "All pause rows for the day's clock record.",
            },
          },
        },

        ClockTodayPause: {
          type: "object",
          description:
            "Pause entry in the team view. pauseDuration is not included here.",
          properties: {
            pause: { type: "string", format: "date-time" },
            resume: { type: "string", format: "date-time", nullable: true },
            reason: { type: "string", nullable: true },
          },
        },

        ClockTodayEntry: {
          type: "object",
          properties: {
            employeeId: { type: "integer" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            address: { type: "string", nullable: true },
            profilePicture: { type: "string", nullable: true },
            phone: { type: "string", nullable: true },
            clockId: { type: "integer" },
            clockIn: { type: "string", format: "date-time" },
            clockOut: { type: "string", format: "date-time", nullable: true },
            clockDate: { type: "string", format: "date" },
            pauses: {
              type: "array",
              items: { $ref: "#/components/schemas/ClockTodayPause" },
            },
            status: { type: "string", enum: ["running", "paused", "done"] },
          },
        },

        ClockTodayResponse: {
          type: "object",
          properties: {
            result: {
              type: "array",
              items: { $ref: "#/components/schemas/ClockTodayEntry" },
            },
          },
        },

        AttendancePause: {
          type: "object",
          properties: {
            clockId: { type: "integer" },
            pause: { type: "string", format: "date-time" },
            resume: { type: "string", format: "date-time", nullable: true },
            reason: { type: "string", nullable: true },
            pauseDuration: {
              type: "integer",
              nullable: true,
              description: "Seconds.",
            },
          },
        },

        AttendanceRecord: {
          type: "object",
          properties: {
            clockId: { type: "integer" },
            employeeId: { type: "integer" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            address: { type: "string", nullable: true },
            profilePicture: { type: "string", nullable: true },
            phone: { type: "string", nullable: true },
            clockIn: { type: "string", format: "date-time" },
            clockOut: { type: "string", format: "date-time", nullable: true },
            clockDate: { type: "string", format: "date" },
            pauses: {
              type: "array",
              items: { $ref: "#/components/schemas/AttendancePause" },
            },
            totalPauseDuration: {
              type: "integer",
              description: "Sum of pauseDuration in seconds.",
              example: 1800,
            },
          },
        },

        AttendancePagination: {
          type: "object",
          properties: {
            page: { type: "integer", example: 1 },
            limit: { type: "integer", example: 20 },
            total: {
              type: "integer",
              description: "Total matching clock records.",
              example: 134,
            },
            totalPages: { type: "integer", example: 7 },
          },
        },

        AttendanceResponse: {
          type: "object",
          properties: {
            data: {
              type: "array",
              items: { $ref: "#/components/schemas/AttendanceRecord" },
            },
            pagination: { $ref: "#/components/schemas/AttendancePagination" },
          },
        },

        AdminAccessRequest: {
          type: "object",
          required: ["name", "email", "role"],
          properties: {
            name: { type: "string", example: "Ram Thapa" },
            email: { type: "string", format: "email" },
            role: { type: "string", enum: ["admin"] },
            gender: {
              type: "string",
              description: "Defaults to prefer_not_to_say.",
              example: "prefer_not_to_say",
            },
          },
        },

        OffboardingTask: {
          type: "object",
          description:
            "One checklist item on an offboarding record. The full checklist (8 fixed items across hr/it/finance/manager) is created automatically when offboarding is initiated.",
          properties: {
            id: { type: "integer", example: 12 },
            offboarding_id: { type: "integer", example: 4 },
            category: {
              type: "string",
              enum: ["hr", "it", "finance", "manager"],
            },
            title: {
              type: "string",
              example: "Revoke system access, email, and 2FA/trusted devices",
            },
            status: {
              type: "string",
              enum: ["pending", "completed", "not_applicable"],
              default: "pending",
            },
            notes: { type: "string", nullable: true },
            completed_by: {
              type: "integer",
              nullable: true,
              description: "Null unless status is completed or not_applicable.",
            },
            completed_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time", nullable: true },
            created_by: { type: "integer", nullable: true },
            updated_by: { type: "integer", nullable: true },
          },
        },

        OffboardingRecord: {
          type: "object",
          properties: {
            id: { type: "integer", example: 4 },
            emp_id: { type: "integer", example: 19 },
            exit_type: {
              type: "string",
              enum: [
                "resignation",
                "termination",
                "end_of_contract",
                "non_renewal",
              ],
            },
            reason: { type: "string", nullable: true },
            notice_date: { type: "string", format: "date" },
            last_working_day: { type: "string", format: "date" },
            status: {
              type: "string",
              enum: ["in_progress", "completed", "cancelled"],
              default: "in_progress",
            },
            previous_status: {
              type: "string",
              description:
                "The employee's status before offboarding started (e.g. active, probation) — restored on cancel.",
              example: "active",
            },
            relieving_letter_path: { type: "string", nullable: true },
            completed_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            cancelled_at: {
              type: "string",
              format: "date-time",
              nullable: true,
            },
            created_at: { type: "string", format: "date-time" },
            updated_at: { type: "string", format: "date-time", nullable: true },
            created_by: { type: "integer", nullable: true },
            updated_by: { type: "integer", nullable: true },
          },
        },

        OffboardingWithTasks: {
          allOf: [
            { $ref: "#/components/schemas/OffboardingRecord" },
            {
              type: "object",
              properties: {
                tasks: {
                  type: "array",
                  items: { $ref: "#/components/schemas/OffboardingTask" },
                },
              },
            },
          ],
        },

        OffboardingInitiateRequest: {
          type: "object",
          required: ["employee_id", "exit_type", "notice_date", "last_working_day"],
          properties: {
            employee_id: { type: "integer", example: 19 },
            exit_type: {
              type: "string",
              enum: [
                "resignation",
                "termination",
                "end_of_contract",
                "non_renewal",
              ],
            },
            reason: { type: "string", nullable: true },
            notice_date: {
              type: "string",
              format: "date",
              description: "YYYY-MM-DD.",
            },
            last_working_day: {
              type: "string",
              format: "date",
              description: "YYYY-MM-DD. Must not be before notice_date.",
            },
          },
        },

        OffboardingTaskUpdateRequest: {
          type: "object",
          required: ["status"],
          properties: {
            status: {
              type: "string",
              enum: ["pending", "completed", "not_applicable"],
            },
            notes: { type: "string", nullable: true },
          },
        },

        Error: {
          type: "object",
          properties: { error: { type: "string" } },
        },
        Created: {
          type: "object",
          properties: { id: { type: "integer" } },
        },
        Success: {
          type: "object",
          properties: { success: { type: "boolean", example: true } },
        },

        NotificationPreference: {
          type: "object",
          description:
            "One row per notification type relevant to the caller's role. `group` controls which UI section a type belongs to: `security` (login/password alerts) or `email` (everything else). Full type → label → group → audience mapping: new_login_detected → \"New Login Detected\" (security, all roles); password_changed → \"Password Changed\" (security, all roles); employee_updates → \"Role, Department & Salary Changes\" (email, all roles — fires whenever the caller's own designation, department, or salary/pay details are updated by an admin, every time, not just the first time); leave_request → \"Leave Request Status\" (email, employee/intern — fires when their own leave request is approved/rejected); overtime_request → \"Overtime Request Status\" (email, employee/intern — same, for overtime); documents_signature → \"Signed Document Rejected\" (email, employee/intern — fires only when a signed document they submitted is rejected; there is no separate \"ready to sign\" notification); onboarding_updated → \"Onboarding Updated\" (email, employee/intern — fires on onboarding approval); offboarding_updated → \"Offboarding Updated\" (email, employee/intern — fires on both offboarding start and completion); leave_request_submitted → \"New Leave Request to Review\" (email, lead only — fires when any employee/intern submits a leave request, sent to every lead regardless of reporting chain); overtime_request_submitted → \"New Overtime Request to Review\" (email, lead only — same, for overtime). So admin sees only the 2 security types + employee_updates; lead additionally sees the 2 *_submitted types; employee/intern see security + employee_updates + the 5 requester types. Note: even when `enabled` is true, no email is actually sent unless the server's MAIL_HOST is configured — this flag only controls whether a configured mail server is used for that recipient/type.",
          properties: {
            type: {
              type: "string",
              enum: [
                "new_login_detected",
                "password_changed",
                "employee_updates",
                "leave_request",
                "overtime_request",
                "documents_signature",
                "onboarding_updated",
                "offboarding_updated",
                "leave_request_submitted",
                "overtime_request_submitted",
              ],
            },
            group: { type: "string", enum: ["security", "email"] },
            label: { type: "string", example: "New Login Detected" },
            description: {
              type: "string",
              description: "Plain-language explanation of what triggers this notification, meant for a UI tooltip.",
              example: "Email me when my account is signed into from a device or location not seen before.",
            },
            enabled: { type: "boolean" },
          },
          example: {
            type: "leave_request",
            group: "email",
            label: "Leave Request Status",
            description: "Email me when a leave request I submitted is approved or rejected.",
            enabled: true,
          },
        },
        NotificationPreferencesUpdateInput: {
          type: "object",
          required: ["preferences"],
          properties: {
            preferences: {
              type: "array",
              items: {
                type: "object",
                required: ["type", "enabled"],
                properties: {
                  type: {
                    type: "string",
                    description:
                      "Must be a type relevant to the caller's role (see the NotificationPreference schema for the full type/role mapping). A type that doesn't exist, or belongs to a different role, fails the whole request with a 400.",
                    enum: [
                      "new_login_detected",
                      "password_changed",
                      "employee_updates",
                      "leave_request",
                      "overtime_request",
                      "documents_signature",
                      "onboarding_updated",
                      "offboarding_updated",
                      "leave_request_submitted",
                      "overtime_request_submitted",
                    ],
                    example: "leave_request",
                  },
                  enabled: { type: "boolean" },
                },
              },
              example: [
                { type: "leave_request", enabled: false },
                { type: "employee_updates", enabled: true },
              ],
            },
          },
        },
        CompanySettings: {
          type: "object",
          description: "Singleton company profile. All fields are null until an admin saves it for the first time.",
          properties: {
            name: { type: "string", nullable: true, example: "GITGI" },
            email: { type: "string", format: "email", nullable: true, example: "hello@gitgi.com" },
            website: { type: "string", nullable: true, example: "https://gitgi.com" },
            updated_at: { type: "string", format: "date-time", nullable: true },
          },
        },
        CompanySettingsSaveInput: {
          type: "object",
          required: ["name", "email", "website"],
          properties: {
            name: { type: "string", example: "GITGI" },
            email: { type: "string", format: "email", example: "hello@gitgi.com" },
            website: { type: "string", example: "https://gitgi.com" },
          },
        },
        TeamAccessMember: {
          type: "object",
          description: "Read-only — every non-terminated employee. There is no revoke/grant action yet; this only lists who currently has an account.",
          properties: {
            id: { type: "integer" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            designation: { type: "string", nullable: true },
            role: { type: "string", enum: ["admin", "lead", "employee", "intern"] },
            status: { type: "string", enum: ["onboarding", "active", "on_leave", "probation", "offboarding", "terminated"] },
            start_date: { type: "string", format: "date", nullable: true },
          },
        },
      },
    },
    paths: {
      "/api/health": {
        get: {
          tags: ["Health"],
          summary: "Health check",
          responses: {
            200: {
              description: "Server is up",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      status: { type: "string" },
                      timestamp: { type: "string" },
                    },
                  },
                },
              },
            },
          },
        },
      },

      "/api/company/public": {
        get: {
          tags: ["Company"],
          summary: "Whose site this is",
          description: "No login needed; the login page shows it. `is_gitgi` is false for companies added through multi-tenant. When all companies share one address the company comes from the login token or `?company=`; without either, `name` is null and `shared` is true.",
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      name: { type: "string", nullable: true, example: "Demo Company" },
                      is_gitgi: { type: "boolean" },
                      slug: { type: "string", description: "Only when all companies share one address" },
                      shared: { type: "boolean" },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/company": {
        get: {
          tags: ["Company"],
          summary: "Get company profile",
          description: "Available to every authenticated role as read-only. All fields are null until an admin saves this for the first time.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/CompanySettings" } },
              },
            },
          },
        },
        put: {
          tags: ["Company"],
          summary: "Update company profile",
          description: "Admin only. Upserts the singleton company_settings row — there is only ever one.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/CompanySettingsSaveInput" } },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } },
            },
            400: {
              description: "Missing or invalid name/email/website",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            403: {
              description: "Insufficient permissions",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
          },
        },
      },

      "/api/company/team-access": {
        get: {
          tags: ["Company"],
          summary: "List employees who currently have platform access",
          description: "Admin only. Read-only snapshot of every non-terminated employee — there is no revoke/grant endpoint yet.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: "#/components/schemas/TeamAccessMember" } },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
          },
        },
      },

      "/api/notifications/preferences": {
        get: {
          tags: ["Notifications"],
          summary: "Get the logged-in employee's notification preferences",
          description:
            "Returns only the notification types relevant to the caller's role (see the NotificationPreference schema description for the full type/label/role mapping), each with its current on/off state. Types with no stored row default to enabled. Even when enabled, delivery still requires the server's MAIL_HOST to be configured.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: "#/components/schemas/NotificationPreference" } },
                  example: [
                    { type: "new_login_detected", group: "security", label: "New Login Detected", description: "Email me when my account is signed into from a device or location not seen before.", enabled: true },
                    { type: "password_changed", group: "security", label: "Password Changed", description: "Email me a confirmation whenever my account password is changed.", enabled: true },
                    { type: "employee_updates", group: "email", label: "Role, Department & Salary Changes", description: "Email me whenever my own designation, department, or salary/pay details are updated by an admin.", enabled: true },
                    { type: "leave_request", group: "email", label: "Leave Request Status", description: "Email me when a leave request I submitted is approved or rejected.", enabled: true },
                    { type: "overtime_request", group: "email", label: "Overtime Request Status", description: "Email me when an overtime request I submitted is approved or rejected.", enabled: false },
                    { type: "documents_signature", group: "email", label: "Signed Document Rejected", description: "Email me if a signed document I submitted gets rejected and needs to be corrected.", enabled: true },
                    { type: "onboarding_updated", group: "email", label: "Onboarding Updated", description: "Email me when there is an update to my onboarding process.", enabled: true },
                    { type: "offboarding_updated", group: "email", label: "Offboarding Updated", description: "Email me when there is an update to my offboarding process.", enabled: true },
                  ],
                },
              },
            },
          },
        },
        put: {
          tags: ["Notifications"],
          summary: "Update one or more notification preferences",
          description:
            "Upserts the on/off state for one or more notification types. Each type must be relevant to the caller's role (see the NotificationPreference schema) — an unknown type, or one belonging to a different role, fails the whole request with a 400. Even when enabled, delivery still requires the server's MAIL_HOST to be configured.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/NotificationPreferencesUpdateInput" },
                example: {
                  preferences: [
                    { type: "leave_request", enabled: false },
                    { type: "employee_updates", enabled: true },
                  ],
                },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Success" } },
              },
            },
            400: {
              description: "Unknown notification type, or a type that doesn't apply to the caller's role",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                  example: { error: "Unknown notification type(s): attendance_alerts" },
                },
              },
            },
          },
        },
      },

      "/api/overtime": {
        get: {
          tags: ["Overtime"],
          summary: "List overtime requests",
          description: "Employees see only their own requests; admins/leads see all and may filter by employee_id.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "employee_id", in: "query", schema: { type: "integer" } },
            { name: "status", in: "query", schema: { type: "string", enum: ["pending", "approved", "rejected"] } },
          ],
          responses: {
            200: {
              description: "Array of overtime requests",
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: "#/components/schemas/Overtime" } },
                },
              },
            },
          },
        },
        post: {
          tags: ["Overtime"],
          summary: "Submit an overtime request",
          description:
            "Emails every employee with role 'lead' an overtime_request_submitted notification if they have that preference enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/OvertimeCreateInput" } } },
          },
          responses: {
            201: {
              description: "Created",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } },
            },
          },
        },
      },
      "/api/overtime/{id}": {
        put: {
          tags: ["Overtime"],
          summary: "Edit a pending overtime request",
          description: 'Only the owning employee may edit, and only while status is still "pending".',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { $ref: "#/components/schemas/OvertimeUpdateInput" } } },
          },
          responses: {
            200: {
              description: "Updated",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } },
            },
            400: {
              description: "Not pending",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            403: {
              description: "Not the owner",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            404: { description: "Not found" },
          },
        },
        delete: {
          tags: ["Overtime"],
          summary: "Cancel a pending overtime request",
          description: 'Only the owning employee may cancel, and only while status is still "pending". Permanently deletes the row.',
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          responses: {
            200: {
              description: "Cancelled",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } },
            },
            400: {
              description: "Not pending",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            403: {
              description: "Not the owner",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/overtime/{id}/approve": {
        put: {
          tags: ["Overtime"],
          summary: "Approve an overtime request",
          description:
            "Admin/lead only (leads cannot approve their own request). Calculates hourly/overtime pay from the employee's configured salary and records a payroll adjustment. Fails if the employee's salary isn't set yet. Emails the requester an overtime_request notification if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          responses: {
            200: {
              description: "Approved",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: { success: { type: "boolean" }, amount: { type: "number" } },
                  },
                },
              },
            },
            400: {
              description: "Not pending, or employee salary not configured",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            403: {
              description: "Insufficient permissions, or leads cannot approve their own request",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/overtime/{id}/reject": {
        put: {
          tags: ["Overtime"],
          summary: "Reject an overtime request",
          description:
            "Admin/lead only (leads cannot reject their own request). Emails the requester an overtime_request notification if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          responses: {
            200: {
              description: "Rejected",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } },
            },
            400: {
              description: "Not pending",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            403: {
              description: "Insufficient permissions, or leads cannot reject their own request",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            404: { description: "Not found" },
          },
        },
      },

      "/api/auth/login": {
        post: {
          tags: ["Auth"],
          summary: "Log in with company email and password",
          description:
            "Restricted to allowed organization email domains. Returns a JWT valid for 7 days, or a RequiresTwoFactorResponse if the account has 2FA enabled and this isn't a trusted device (trustedDevice cookie). On a successful login from an IP/device combination not seen before (or any completed 2FA login), emails a new_login_detected alert if that preference is enabled (see /api/notifications/preferences).",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LoginRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Authenticated, or a pending 2FA challenge",
              content: {
                "application/json": {
                  schema: {
                    oneOf: [
                      { $ref: "#/components/schemas/LoginResponse" },
                      {
                        $ref: "#/components/schemas/RequiresTwoFactorResponse",
                      },
                      {
                        type: "object",
                        description: "Several companies have this email and password: log in again with one of these as `company`.",
                        properties: {
                          requiresCompany: { type: "boolean" },
                          companies: {
                            type: "array",
                            items: { type: "object", properties: { slug: { type: "string" }, name: { type: "string" } } },
                          },
                        },
                      },
                    ],
                  },
                },
              },
            },
            400: {
              description: "Missing email or password",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Invalid credentials",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Email domain not allowed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/password": {
        put: {
          tags: ["Auth"],
          summary: "Change the logged-in user's password",
          description: "On success, emails a password_changed confirmation if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ChangePasswordRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            400: {
              description: "Password too short",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Current password incorrect / not authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/forgot-password": {
        post: {
          tags: ["Auth"],
          summary: "Request a password reset email",
          description:
            "Always responds with the same message regardless of whether the email exists, to prevent enumeration.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ForgotPasswordRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Request accepted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
          },
        },
      },
      "/api/auth/reset-password": {
        post: {
          tags: ["Auth"],
          summary: "Reset password using a token from the reset email",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ResetPasswordRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Password reset",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            400: {
              description: "Invalid/expired token or bad password",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/auth/login-history": {
        get: {
          tags: ["Auth"],
          summary: "Get own login history",
          description:
            "Returns a paginated list of sign-in attempts (successful and failed) for the currently authenticated employee, sorted newest first. Available to every role, including admin — this always returns only the caller's own sessions. For the company-wide list, see GET /api/auth/admin/login-history.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "page",
              in: "query",
              schema: { type: "integer", default: 1, minimum: 1 },
            },
            {
              name: "pageSize",
              in: "query",
              schema: {
                type: "integer",
                default: 20,
                minimum: 1,
                maximum: 100,
              },
            },
          ],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/PaginatedLoginHistory",
                  },
                },
              },
            },
          },
        },
      },
      "/api/auth/admin/login-history": {
        get: {
          tags: ["Auth"],
          summary: "Get login history for all employees",
          description:
            "Admin only. Returns every employee's sign-in attempts, including the admin's own, with employee_name/email attached to each row. To see just the caller's own sessions, use GET /api/auth/login-history instead.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "page",
              in: "query",
              schema: { type: "integer", default: 1, minimum: 1 },
            },
            {
              name: "pageSize",
              in: "query",
              schema: {
                type: "integer",
                default: 20,
                minimum: 1,
                maximum: 100,
              },
            },
          ],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/PaginatedLoginHistory",
                  },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/admin/employees/{employeeId}/login-history": {
        get: {
          tags: ["Auth"],
          summary: "Get login history for a specific employee",
          description: "Admin only. Same shape as GET /api/auth/login-history, but scoped to the given employeeId instead of the caller.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "page",
              in: "query",
              schema: { type: "integer", default: 1, minimum: 1 },
            },
            {
              name: "limit",
              in: "query",
              schema: {
                type: "integer",
                default: 20,
                minimum: 1,
                maximum: 100,
              },
            },
          ],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/PaginatedLoginHistory",
                  },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Employee not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/auth/welcome": {
        get: {
          tags: ["Auth"],
          summary: "Has the caller already seen the post-login welcome page?",
          description: "The frontend shows /welcome after login only while `seen` is false.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/WelcomeStatus" },
                },
              },
            },
          },
        },
      },
      "/api/auth/welcome/seen": {
        post: {
          tags: ["Auth"],
          summary: "Mark the post-login welcome page as seen",
          description: "Idempotent — the first-seen time is kept on repeat calls.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/WelcomeStatus" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/status": {
        get: {
          tags: ["Auth"],
          summary: "Get own 2FA status",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TwoFactorStatus" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/prompt/dismiss": {
        post: {
          tags: ["Auth"],
          summary: "\"Setup later\" — hide the post-login 2FA setup prompt for 30 days",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK — the updated status",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TwoFactorStatus" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/setup": {
        post: {
          tags: ["Auth"],
          summary: "Start enabling 2FA — generates a TOTP secret and QR code",
          description:
            "Scan the QR code (or enter the secret manually) in an authenticator app, then confirm with POST /2fa/enable. Fails if 2FA is already enabled.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/TwoFactorSetup" },
                },
              },
            },
            400: {
              description: "2FA is already enabled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/enable": {
        post: {
          tags: ["Auth"],
          summary: "Confirm setup and turn 2FA on",
          description:
            "Verifies the code against the secret from POST /2fa/setup, then enables 2FA and generates one-time backup codes.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TwoFactorEnableInput" },
              },
            },
          },
          responses: {
            200: {
              description: "2FA enabled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BackupCodesResponse" },
                },
              },
            },
            400: {
              description: "2FA already enabled, or invalid verification code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/disable": {
        delete: {
          tags: ["Auth"],
          summary: "Turn 2FA off",
          description:
            "Requires both the account password and a current authenticator code. Also revokes all trusted devices.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TwoFactorDisableInput" },
              },
            },
          },
          responses: {
            200: {
              description: "2FA disabled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            400: {
              description: "2FA not enabled, or invalid authenticator code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Invalid password",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/backup-codes/regenerate": {
        post: {
          tags: ["Auth"],
          summary: "Invalidate existing backup codes and generate a fresh set",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TwoFactorCodeInput" },
              },
            },
          },
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/BackupCodesResponse" },
                },
              },
            },
            400: {
              description: "2FA not enabled, or invalid authenticator code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/trusted-devices": {
        get: {
          tags: ["Auth"],
          summary: "List own trusted (2FA-skip) devices",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/TrustedDevice" },
                  },
                },
              },
            },
          },
        },
        delete: {
          tags: ["Auth"],
          summary: "Revoke all trusted devices",
          description:
            "Future logins from any device will require a 2FA code again.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "OK",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/RevokedCount" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/trusted-devices/{deviceId}": {
        delete: {
          tags: ["Auth"],
          summary: "Revoke a single trusted device",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "deviceId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Trusted device removed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            404: {
              description: "Trusted device not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/verify": {
        post: {
          tags: ["Auth"],
          summary: "Complete login with a TOTP authenticator code",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TempTokenWithCodeInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/LoginResponse" },
                },
              },
            },
            400: {
              description: "Invalid authenticator code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Invalid or expired temp token",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/backup/verify": {
        post: {
          tags: ["Auth"],
          summary: "Complete login with a one-time backup code",
          description: "Each backup code can only be used once.",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TempTokenWithCodeInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/LoginResponse" },
                },
              },
            },
            400: {
              description: "Invalid backup code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Invalid or expired temp token",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/email-otp/request": {
        post: {
          tags: ["Auth"],
          summary: "Email a one-time verification code as a 2FA fallback",
          description:
            "Code expires in 10 minutes. Requires the tempToken from the initial login attempt.",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TempTokenInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Code sent",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            401: {
              description: "Invalid or expired temp token",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/auth/2fa/email-otp/verify": {
        post: {
          tags: ["Auth"],
          summary: "Complete login with the emailed one-time code",
          security: [],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TempTokenWithCodeInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Authenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/LoginResponse" },
                },
              },
            },
            400: {
              description: "Invalid or expired verification code",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Invalid or expired temp token",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/dashboard/stats": {
        get: {
          tags: ["Dashboard"],
          summary: "Aggregate headcount, leave, and project stats",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Stats",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/DashboardStats" },
                },
              },
            },
          },
        },
      },
      "/api/dashboard/standup-trend": {
        get: {
          tags: ["Dashboard"],
          summary: "Standup submission counts for the last 30 days",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of daily counts",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/TrendPoint" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/dashboard/leave-trend": {
        get: {
          tags: ["Dashboard"],
          summary: "Leave request submission counts for the last 30 days",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of daily counts",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/TrendPoint" },
                  },
                },
              },
            },
          },
        },
      },

      "/employees": {
        get: {
          tags: ["Employees"],
          summary: "List employees",
          description:
            "Any authenticated user. Returns everyone except terminated employees (onboarding employees are included), sorted by name. Always paginated. Use `status` to get inactive (terminated) employees too. Admins, leads and the employee themselves get the full record; everyone else gets only the public fields (id, name, email, profile_picture, designation, designation_id, department, department_id, manager_id, manager_name, start_date, role, status, employee_id, employee_type, github_url, discord_username). PAN, date of birth, gender, phone, personal email, addresses and ID card images are left out.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "status",
              in: "query",
              required: false,
              schema: { type: "string", enum: ["active", "inactive", "all"], default: "active" },
              description: "`active` = everyone except terminated employees. `inactive` = terminated only. `inactive` and `all` are for admin and lead.",
            },
            { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, default: 1 } },
            { name: "pageSize", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
          ],
          responses: {
            200: {
              description: "Employees",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      data: { type: "array", items: { $ref: "#/components/schemas/Employee" } },
                      meta: {
                        type: "object",
                        properties: {
                          total: { type: "integer" },
                          page: { type: "integer" },
                          pageSize: { type: "integer" },
                          totalPages: { type: "integer" },
                        },
                      },
                    },
                  },
                },
              },
            },
            400: ERR("Unknown status"),
            403: ERR("`inactive` or `all` requested by an employee or intern"),
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        post: {
          tags: ["Employees"],
          summary: "Create an employee",
          description:
            "Admin or lead; only an admin may set `role: admin` (403 otherwise). Assigns the employee ID (GITGI-001 style), seeds this year's leave balances and sends a welcome email if MAIL_HOST is configured.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EmployeeCreateRequest" },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/EmployeeCreatedResponse",
                  },
                },
              },
            },
            400: {
              description: "Invalid body (e.g. bad manager_id, or employee_type and role disagree about intern)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin or lead only; role admin needs an admin)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/names": {
        get: {
          tags: ["Employees"],
          summary: "List employee names",
          description:
            "Any authenticated user. Id and name of every non-terminated employee, sorted by name.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Names",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/EmployeeNameItem" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/names/staff": {
        get: {
          tags: ["Employees"],
          summary: "List staff names (admin, lead, employee)",
          description:
            "Any authenticated user. Id and name of every non-terminated user whose role is `admin`, `lead` or `employee` (interns excluded), sorted by name.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Names",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/EmployeeNameItem" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/onboarding": {
        get: {
          tags: ["Employees"],
          summary: "List employees pending approval",
          description: "Admin only. Employees whose status is `onboarding`.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Pending employees",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Employee" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/bulkAdd": {
        post: {
          tags: ["Employees"],
          summary: "Create employees in bulk",
          description:
            "Admin or lead. At most 500 rows, each matching the single Add Employee form. Every row is checked first: fields, existing department and job title, manager email, and that every email is new. The 400 lists every problem by spreadsheet row (row 1 is the header). Rows are inserted in one transaction, so one bad row rejects the whole batch. Assigns employee IDs, seeds leave balances and sends one BCC welcome email.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/EmployeeBulkCreateRequest",
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/EmployeeBulkCreateResponse",
                  },
                },
              },
            },
            400: {
              description:
                "Empty list, row validation errors (one per line in the message), or a row includes manager_id / designation_id / department_id",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: ERR("Forbidden (admin or lead only)"),
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/{id}": {
        get: {
          tags: ["Employees"],
          summary: "Get an employee",
          description: "Any authenticated user. Admins, leads and the employee themselves get the full record; everyone else gets only the public fields (id, name, email, profile_picture, designation, designation_id, department, department_id, manager_id, manager_name, start_date, role, status, employee_id, employee_type, github_url, discord_username). PAN, date of birth, gender, phone, personal email, addresses and ID card images are left out.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Employee",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Employee" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        put: {
          tags: ["Employees"],
          summary: "Update an employee",
          description:
            "If designation or department changes, emails the employee an employee_updates notification if that preference is enabled (see /api/notifications/preferences). Admin or lead for most fields — partial update, department and designation are set by name (created if new). The `role` field is stricter: it's admin-only even though the rest of this endpoint is open to leads, and a caller can never change their own role — not even an admin — to prevent accidental self-lockout. `status` follows the same two rules, and can't be used on someone who is still onboarding (approve or reject them).",
            security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EmployeeUpdateRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SuccessResponse" },
                },
              },
            },
            400: {
              description: "Nothing to update, own-manager, reporting cycle, an attempt to change your own role or status, a status change on an onboarding employee, or employee_type and role disagree about intern",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden — caller isn't admin/lead, or a lead attempted to change role or status (admin-only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        delete: {
          tags: ["Employees"],
          summary: "Deactivate an employee",
          description:
            "Admin only. Sets status to `terminated` (soft delete). The employee then disappears from lists and can't log in.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deactivated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SuccessResponse" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/{id}/payroll-summary": {
        get: {
          tags: ["Employees"],
          summary: "Current-month payroll summary",
          description:
            "Admin or lead. Working days, approved leave, expected pay, and adjustments for the current month.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Summary",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/PayrollSummary" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Employee not found or terminated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/{id}/approve": {
        put: {
          tags: ["Employees"],
          summary: "Approve an onboarding employee",
          description:
            "Admin only. Only employees with status `onboarding`. Sets status to `active`, generates a temporary password, and emails it (or logs it if MAIL_HOST is unset).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Approved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SuccessResponse" },
                },
              },
            },
            400: {
              description: "Employee is not in onboarding status",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/employees/{id}/reject": {
        put: {
          tags: ["Employees"],
          summary: "Reject an onboarding employee",
          description:
            "Admin only. Only employees with status `onboarding`. Permanently deletes the employee row, with an optional rejection email.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "send_mail",
              in: "query",
              required: false,
              schema: { type: "boolean", default: false },
              description:
                "Send a rejection email. Only the exact value `true` enables it.",
            },
          ],
          responses: {
            200: {
              description: "Rejected and deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/SuccessResponse" },
                },
              },
            },
            400: {
              description: "Employee is not in onboarding status",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/employees/{id}/acknowledgements": {
        get: {
          tags: ["Employees"],
          summary: "List an employee's policy acknowledgements",
          description:
            "Admin only. Returns every policy acknowledgement recorded for the employee, with each policy's title, type, and category. Returns an empty array if there are none.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
              description: "Employee id",
            },
          ],
          responses: {
            200: {
              description: "Acknowledgements",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      $ref: "#/components/schemas/PolicyAcknowledgement",
                    },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/leaves": {
        get: {
          tags: ["Leaves"],
          summary: "List leave requests",
          description:
            "Employees see only their own requests; admins/leads see all and may filter by employee_id.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "employee_id", in: "query", schema: { type: "integer" } },
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["pending", "approved", "rejected"],
              },
            },
          ],
          responses: {
            200: {
              description: "Array of leave requests",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/LeaveRequest" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Leaves"],
          summary: "Submit a leave request",
          description:
            "Emails every employee with role 'lead' a leave_request_submitted notification if they have that preference enabled (see /api/notifications/preferences) — independent of the ad-hoc 'to'/'cc'/'bcc' notification below.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: [
                    "employee_id",
                    "leave_type",
                    "start_date",
                    "end_date",
                  ],
                  properties: {
                    employee_id: { type: "integer" },
                    leave_type: { type: "string", description: "Key of a leave type (see Settings → Leave Policy).", example: "sick" },
                    start_date: { type: "string", format: "date" },
                    end_date: { type: "string", format: "date" },
                    half_day: { type: "boolean", description: "Half a day off; only for a one-day request. Counts as 0.5 days." },
                    reason: { type: "string" },
                    to: {
                      type: "string",
                      format: "email",
                      description:
                        "If provided, sends a notification email via the employee's configured SMTP settings",
                    },
                    cc: { type: "string" },
                    bcc: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
          },
        },
      },
      "/api/leaves/{id}": {
        put: {
          tags: ["Leaves"],
          summary: "Edit a pending leave request",
          description:
            'Only the owning employee may edit, and only while status is still "pending".',
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LeaveUpdateInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Not pending",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Not the owner",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
        delete: {
          tags: ["Leaves"],
          summary: "Cancel a pending leave request",
          description:
            'Only the owning employee may cancel, and only while status is still "pending". Permanently deletes the row.',
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Cancelled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Not pending",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Not the owner",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/leaves/out/today": {
        get: {
          tags: ["Leaves"],
          summary: "Employees on approved leave today",
          responses: {
            200: {
              description: "Array of employees out today",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string" },
                        designation: { type: "string" },
                        profile_picture: { type: "string", nullable: true },
                        leave_type: { type: "string" },
                        end_date: { type: "string", format: "date" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/leaves/out/week": {
        get: {
          tags: ["Leaves"],
          summary: "Employees on approved leave this week (Mon–Fri)",
          responses: {
            200: {
              description: "Array of employees out this week",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string" },
                        designation: { type: "string" },
                        leave_type: { type: "string" },
                        start_date: { type: "string", format: "date" },
                        end_date: { type: "string", format: "date" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/analytics/leave-balance": {
        get: {
          tags: ["Leaves"],
          summary: "Leave balance report",
          description: "Admins see everyone, leads their team, anyone else only themselves.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" } },
        },
      },
      "/api/analytics/leave-monthly": {
        get: {
          tags: ["Leaves"],
          summary: "Monthly leave sheet for one leave type",
          description: "Days off per month, paid and unpaid, with the balance. Same visibility as the leave balance report.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
            { name: "leaveType", in: "query", schema: { type: "string" }, description: "Defaults to the first type that keeps a balance." },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" } },
        },
      },
      "/api/analytics/headcount": {
        get: {
          tags: ["Reports"],
          summary: "Headcount now and per month",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "months", in: "query", schema: { type: "integer", minimum: 3, maximum: 36 }, description: "Months of history, ending with the current one. Defaults to 12." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/attendance-summary": {
        get: {
          tags: ["Reports"],
          summary: "Attendance per employee for a date range",
          description: "Admins see everyone, leads themselves and their direct reports. Without from and to, the given year and month are used. Counted through yesterday at most.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "from", in: "query", schema: { type: "string", format: "date" }, description: "First day; give it together with to." },
            { name: "to", in: "query", schema: { type: "string", format: "date" }, description: "Last day." },
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 }, description: "Defaults to the current month." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/department-breakdown": {
        get: {
          tags: ["Reports"],
          summary: "Headcount, joiners and leavers per department",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "from", in: "query", schema: { type: "string", format: "date" }, description: "First day; give it together with to." },
            { name: "to", in: "query", schema: { type: "string", format: "date" }, description: "Last day." },
            { name: "months", in: "query", schema: { type: "integer", minimum: 3, maximum: 36 }, description: "Months of history, ending with the current one. Defaults to 12." },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/tenure": {
        get: {
          tags: ["Reports"],
          summary: "How long people have been here",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/hires-exits": {
        get: {
          tags: ["Reports"],
          summary: "Joiners and leavers",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "from", in: "query", schema: { type: "string", format: "date" }, description: "First day; give it together with to." },
            { name: "to", in: "query", schema: { type: "string", format: "date" }, description: "Last day." },
            { name: "months", in: "query", schema: { type: "integer", minimum: 3, maximum: 36 }, description: "Months of history, ending with the current one. Defaults to 12." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/appraisal-results": {
        get: {
          tags: ["Reports"],
          summary: "Performance review results",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "period", in: "query", schema: { type: "string" }, description: "Review period, e.g. 2026-H1. Every period when left out." },
            { name: "includeDrafts", in: "query", schema: { type: "string", enum: ["true", "false"] }, description: "Defaults to false." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/goal-status": {
        get: {
          tags: ["Reports"],
          summary: "Goals per half year by status",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "category", in: "query", schema: { type: "string", enum: ["individual", "team", "company"] } },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/overtime": {
        get: {
          tags: ["Reports"],
          summary: "Overtime hours against the monthly cap",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 }, description: "Defaults to the current month." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/timesheet": {
        get: {
          tags: ["Reports"],
          summary: "Punches, hours and days off per employee",
          description: "Admins see everyone, leads themselves and their direct reports. At most 62 days; defaults to the current month.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "from", in: "query", schema: { type: "string", format: "date" }, description: "First day; give it together with to." },
            { name: "to", in: "query", schema: { type: "string", format: "date" }, description: "Last day." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/intern-duration": {
        get: {
          tags: ["Reports"],
          summary: "Days completed and remaining per intern",
          description: "Admins see everyone, leads themselves and their direct reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/salary-distribution": {
        get: {
          tags: ["Reports"],
          summary: "Spread of monthly salaries",
          description: "Admins only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/salary-sheet": {
        get: {
          tags: ["Reports"],
          summary: "Salary, deductions and net pay for a month",
          description: "Admins only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 }, description: "Defaults to the current month." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
            { name: "employmentType", in: "query", schema: { type: "string", enum: ["staff", "intern"] } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/analytics/tax-summary": {
        get: {
          tags: ["Reports"],
          summary: "TDS per employee for a month, with PAN",
          description: "Admins only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "year", in: "query", schema: { type: "integer" }, description: "Defaults to the current year." },
            { name: "month", in: "query", schema: { type: "integer", minimum: 1, maximum: 12 }, description: "Defaults to the current month." },
            { name: "departmentId", in: "query", schema: { type: "integer" } },
          ],
          responses: { 200: { description: "Report" }, 400: { description: "Invalid query" }, 403: { description: "Not allowed for this role" } },
        },
      },
      "/api/preferences/{key}": {
        get: {
          tags: ["Reports"],
          summary: "Your own saved setting",
          description: "value is null when you never set it. The only key today is reports.starred (report ids).",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "key", in: "path", required: true, schema: { type: "string", enum: ["reports.starred"] } }],
          responses: { 200: { description: "{ key, value }" }, 404: { description: "Unknown key" } },
        },
        put: {
          tags: ["Reports"],
          summary: "Save your own setting",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "key", in: "path", required: true, schema: { type: "string", enum: ["reports.starred"] } }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["value"], properties: { value: { type: "array", maxItems: 50, items: { type: "string" } } } } } },
          },
          responses: { 200: { description: "{ key, value }" }, 400: { description: "Invalid value" }, 404: { description: "Unknown key" } },
        },
      },
      "/api/report-requests": {
        get: {
          tags: ["Reports"],
          summary: "Requests for new reports",
          description: "Admins see all of them, leads only their own. Newest first.",
          security: [{ bearerAuth: [] }],
          responses: { 200: { description: "Requests" }, 403: { description: "Admins and leads only" } },
        },
        post: {
          tags: ["Reports"],
          summary: "Ask for a report",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["title", "description"], properties: { title: { type: "string", minLength: 3, maxLength: 150 }, description: { type: "string", minLength: 10, maxLength: 2000 } } } } },
          },
          responses: { 201: { description: "The request" }, 400: { description: "Invalid body" }, 403: { description: "Admins and leads only" } },
        },
      },
      "/api/report-requests/{id}": {
        patch: {
          tags: ["Reports"],
          summary: "Change a report request's status",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" } }],
          requestBody: {
            required: true,
            content: { "application/json": { schema: { type: "object", required: ["status"], properties: { status: { type: "string", enum: ["open", "planned", "done", "declined"] } } } } },
          },
          responses: { 200: { description: "The request" }, 403: { description: "Admins only" }, 404: { description: "Not found" } },
        },
      },
      "/api/leaves/balances/{employeeId}": {
        get: {
          tags: ["Leaves"],
          summary: "Your own leave balances, as of today",
          description: "One row per active type that keeps a balance (earned monthly or yearly).",
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Balance per leave type",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/LeaveBalance" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/leaves/{id}/approve": {
        put: {
          tags: ["Leaves"],
          summary: "Approve a leave request",
          description:
            "Admin/lead only (leads cannot approve their own request). Deducts the leave days from the employee balance. Fails if the leave's dates have already passed. Emails the requester a leave_request notification if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { reviewed_by: { type: "integer" } },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Approved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Dates already passed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/leaves/{id}/reject": {
        put: {
          tags: ["Leaves"],
          summary: "Reject a leave request",
          description:
            "Admin/lead only (leads cannot reject their own request). Fails if the leave's dates have already passed. Emails the requester a leave_request notification if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: { reviewed_by: { type: "integer" } },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Rejected",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Dates already passed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/leaves/report": {
        get: {
          tags: ["Leaves"],
          summary: "Leave report for all employees",
          description:
            "Admin only. For the current year, returns each employee's total allocated leaves, days taken in the previous and current month (approved leaves only, clipped to month boundaries), and remaining leaves.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Report rows, one per employee with a leave balance",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/LeaveReportRow" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/standups": {
        get: {
          tags: ["Standups"],
          summary: "List standups",
          description:
            "Employees see only their own standups; admins/leads see all and may filter by employee_id. Capped at 200 rows.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "date",
              in: "query",
              schema: { type: "string", format: "date" },
              description: "Exact date filter (YYYY-MM-DD)",
            },
            {
              name: "start_date",
              in: "query",
              schema: { type: "string", format: "date" },
              description: "Ignored if `date` is set",
            },
            {
              name: "end_date",
              in: "query",
              schema: { type: "string", format: "date" },
              description: "Ignored if `date` is set",
            },
            { name: "employee_id", in: "query", schema: { type: "integer" } },
          ],
          responses: {
            200: {
              description: "Array of standups",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Standup" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Standups"],
          summary: "Submit a standup",
          description:
            "Upserts — submitting again for the same day overwrites the previous entry. Also mirrors the standup to Discord if DISCORD_BOT_URL is configured.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/StandupCreateRequest" },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
          },
        },
      },
      "/api/standups/today": {
        get: {
          tags: ["Standups"],
          summary: "All standups submitted today (own only unless admin/lead)",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of today's standups",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Standup" },
                  },
                },
              },
            },
          },
        },
      },

      "/api/projects/by-employee/{empId}": {
        get: {
          tags: ["Projects"],
          summary:
            "Projects an employee is assigned to (with role and modules)",
          parameters: [
            {
              name: "empId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of projects",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ProjectByEmployee" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/projects": {
        get: {
          tags: ["Projects"],
          summary: "List all projects",
          parameters: [
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["active", "archived", "on_hold"],
              },
            },
          ],
          responses: {
            200: {
              description: "Array of projects",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Project" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Projects"],
          summary: "Create a project",
          description:
            "code is optional — if omitted, it's auto-derived from name (mirrors how Jira suggests a project key) and guaranteed unique. If supplied, it must itself be unique or the request is rejected rather than silently modified. Immutable once set.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    name: { type: "string" },
                    description: { type: "string" },
                    repo_url: {
                      type: "array",
                      items: { type: "string", format: "uri" },
                    },
                    docs_url: {
                      type: "array",
                      items: { type: "string", format: "uri" },
                    },
                    status: {
                      type: "string",
                      enum: ["active", "archived", "on_hold"],
                      default: "active",
                    },
                    code: { type: "string", example: "QA", description: "2-10 uppercase letters/digits; auto-derived from name if omitted" },
                    start_date: { type: "string", format: "date" },
                    expected_end_date: { type: "string", format: "date" },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            400: {
              description: "An explicitly supplied code is already in use",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
          },
        },
      },
      "/api/projects/{id}": {
        put: {
          tags: ["Projects"],
          summary: "Update project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Project" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Nothing to update",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/projects/{id}/assignments": {
        get: {
          tags: ["Projects"],
          summary: "Get team assignments for a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of assignments",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Assignment" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Projects"],
          summary: "Assign an employee to a project",
          description:
            "Upserts — re-assigning the same employee updates their role.",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["employee_id", "role"],
                  properties: {
                    employee_id: { type: "integer" },
                    role: {
                      type: "string",
                      enum: [
                        "lead",
                        "backend",
                        "frontend",
                        "ui_ux",
                        "qa",
                        "devops",
                      ],
                    },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Assigned",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
          },
        },
      },
      "/api/projects/{id}/assignments/{empId}": {
        delete: {
          tags: ["Projects"],
          summary: "Remove an employee from a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "empId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Removed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
          },
        },
      },
      "/api/projects/{id}/modules": {
        get: {
          tags: ["Projects"],
          summary: "Get modules for a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of modules",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Module" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Projects"],
          summary: "Create a module in a project",
          description: "Requires a project admin or global HR admin/lead.",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "target_date"],
                  properties: {
                    name: { type: "string" },
                    description: { type: "string", nullable: true },
                    start_date: { type: "string", format: "date", nullable: true },
                    target_date: { type: "string", format: "date" },
                    status: {
                      type: "string",
                      enum: ["backlog", "planned", "in_progress", "completed", "cancelled"],
                      default: "backlog",
                    },
                    lead_id: { type: "integer", nullable: true },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            403: ERR403,
          },
        },
      },
      "/api/projects/{id}/modules/{mid}": {
        put: {
          tags: ["Projects"],
          summary: "Update a module",
          description:
            "Fields are updated only if provided (COALESCE against existing values). Requires a project admin or global HR admin/lead.",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "mid",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    description: { type: "string", nullable: true },
                    start_date: { type: "string", format: "date", nullable: true },
                    target_date: { type: "string", format: "date" },
                    status: {
                      type: "string",
                      enum: ["backlog", "planned", "in_progress", "completed", "cancelled"],
                    },
                    lead_id: { type: "integer", nullable: true },
                  },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: ERR403,
          },
        },
      },
      "/api/projects/{id}/modules/{mid}/members": {
        get: {
          tags: ["Projects"],
          summary: "List a module's members",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "mid",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: { description: "Array of module members" },
          },
        },
        post: {
          tags: ["Projects"],
          summary: "Add a member to a module",
          description: "Requires a project admin or global HR admin/lead.",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "mid",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["employee_id"],
                  properties: { employee_id: { type: "integer" } },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Added",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: ERR403,
          },
        },
      },
      "/api/projects/{id}/modules/{mid}/members/{empId}": {
        delete: {
          tags: ["Projects"],
          summary: "Remove a member from a module",
          description: "Requires a project admin or global HR admin/lead.",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "mid",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "empId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Removed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: ERR403,
          },
        },
      },
      "/api/projects/{id}/services": {
        get: {
          tags: ["Projects"],
          summary: "List linked service keys for a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of service keys",
              content: {
                "application/json": {
                  schema: { type: "array", items: { type: "string" } },
                },
              },
            },
          },
        },
        post: {
          tags: ["Projects"],
          summary: "Link a service to a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["service_key"],
                  properties: { service_key: { type: "string" } },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Linked (idempotent)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "service_key required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/projects/{id}/services/{serviceKey}": {
        delete: {
          tags: ["Projects"],
          summary: "Unlink a service from a project",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "serviceKey",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            200: {
              description: "Unlinked",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
          },
        },
      },

      "/api/issues/mine": {
        get: {
          tags: ["Issues"],
          summary: "My work across every project",
          description: "Every open (not done/cancelled) issue assigned to the caller, across every project they're on — unlike every other issue endpoint, not scoped to one project. Each issue carries project_name since the caller's own board context doesn't apply here.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of the caller's open issues across all projects",
              content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Issue" } } } },
            },
            401: ERR401,
          },
        },
      },
      "/api/projects/{id}/issues": {
        get: {
          tags: ["Issues"],
          summary: "List issues in a project",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" }],
          responses: {
            200: {
              description: "Array of issues, each with its resolved labels. Capped at 500 rows as a safety limit, not pagination — use GET .../issues/count to detect when a project has more than that.",
              content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/Issue" } } } },
            },
            401: ERR401,
          },
        },
        post: {
          tags: ["Issues"],
          summary: "Create an issue",
          description:
            "Caller must be a project member, or admin/lead. Hierarchy rules are enforced server-side: epics cannot have a parent_issue_id; subtasks require one pointing at a story/task/bug; story/task/bug may optionally point at an epic. assignee_id must be an existing, non-terminated employee. start_date cannot be after due_date when both are set. Creating an issue already set to status 'done' requires an assignee_id. Assigning the issue sends the assignee an issue_assigned notification (subject to their notification preference), skipped if they're also the creator.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title"],
                  properties: {
                    title: { type: "string", maxLength: 200 },
                    description: { type: "string" },
                    status: { type: "string", enum: ["backlog", "todo", "in_progress", "done", "cancelled"], default: "backlog" },
                    priority: { type: "string", enum: ["urgent", "high", "medium", "low", "none"], default: "none" },
                    type: { type: "string", enum: ["epic", "story", "task", "bug", "subtask"], default: "task" },
                    parent_issue_id: { type: "integer" },
                    assignee_id: { type: "integer" },
                    module_id: { type: "integer" },
                    due_date: { type: "string", format: "date" },
                    start_date: { type: "string", format: "date" },
                    label_ids: { type: "array", items: { type: "integer" } },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } } },
            400: {
              description: "Validation failure, an invalid hierarchy, an unknown/terminated assignee, start_date after due_date, or status 'done' with no assignee",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            401: ERR401,
            403: { description: "Not a project member and not admin/lead", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/issues/count": {
        get: {
          tags: ["Issues"],
          summary: "Total issue count for a project",
          description: "Lets the frontend tell whether GET .../issues (capped at 500 rows) is actually showing everything.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" }],
          responses: {
            200: {
              description: "Total number of issues in the project",
              content: { "application/json": { schema: { type: "object", properties: { total: { type: "integer" } } } } },
            },
            401: ERR401,
          },
        },
      },
      "/api/projects/{id}/issues/{iid}": {
        put: {
          tags: ["Issues"],
          summary: "Update an issue",
          description:
            "All fields optional — only supplied fields are changed. Every changed field is recorded to the activity log. completed_at is never settable here; it's derived automatically from a status change into/out of done. assignee_id (if sent) must be an existing, non-terminated employee, and start_date cannot end up after due_date given the resolved combination of this update and the issue's current values. Transitioning status into 'done' requires the issue to already have (or be given in the same request) an assignee, and requires every sub-issue to already be done or cancelled — every other status transition is unrestricted. Changing the assignee or the status notifies the (new) assignee (issue_assigned / issue_status_changed preferences), skipped when the assignee is also the one making the change.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    title: { type: "string", maxLength: 200 },
                    description: { type: "string", nullable: true },
                    status: { type: "string", enum: ["backlog", "todo", "in_progress", "done", "cancelled"] },
                    priority: { type: "string", enum: ["urgent", "high", "medium", "low", "none"] },
                    type: { type: "string", enum: ["epic", "story", "task", "bug", "subtask"] },
                    parent_issue_id: { type: "integer", nullable: true },
                    assignee_id: { type: "integer", nullable: true },
                    module_id: { type: "integer", nullable: true },
                    due_date: { type: "string", format: "date", nullable: true },
                    start_date: { type: "string", format: "date", nullable: true },
                    label_ids: { type: "array", items: { type: "integer" } },
                  },
                },
              },
            },
          },
          responses: {
            200: { description: "Updated", content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } } },
            400: { description: "Validation failure, an invalid hierarchy, an unknown/terminated assignee, start_date after due_date, or an invalid 'done' transition (no assignee, or open sub-issues remain)", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
            404: { description: "Issue not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
        delete: {
          tags: ["Issues"],
          summary: "Delete an issue",
          description: "Cascades to its comments, activity log, label links, and attachments.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          responses: {
            200: { description: "Deleted", content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } } },
            401: ERR401,
            404: { description: "Issue not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/comments": {
        get: {
          tags: ["Issues"],
          summary: "List comments on an issue",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          responses: {
            200: { description: "Array of comments, oldest first", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/IssueComment" } } } } },
            401: ERR401,
          },
        },
        post: {
          tags: ["Issues"],
          summary: "Add a comment",
          description:
            "mentioned_employee_ids (optional) sends each listed employee an issue_mentioned notification, subject to their own preference — every id must be an existing employee or the whole request is rejected. The issue's current assignee also gets an issue_commented notification if they didn't write the comment themselves.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["body"],
                  properties: {
                    body: { type: "string" },
                    mentioned_employee_ids: { type: "array", items: { type: "integer" } },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } } },
            400: { description: "Comment body is required, or one or more mentioned_employee_ids don't exist", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/activity": {
        get: {
          tags: ["Issues"],
          summary: "Get the change/activity log for an issue",
          description: "Newest first. Every create, field update, comment, link, and label change is recorded.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          responses: {
            200: { description: "Array of activity entries", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/IssueActivity" } } } } },
            401: ERR401,
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/links": {
        get: {
          tags: ["Issues"],
          summary: "List an issue's links (both directions)",
          description: "Includes links where this issue is the source and links where it's the target — the label is resolved for whichever side this issue is on, e.g. 'blocks' vs 'is blocked by'.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          responses: {
            200: { description: "Array of links", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/IssueLink" } } } } },
            401: ERR401,
            404: { description: "Issue not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
        post: {
          tags: ["Issues"],
          summary: "Link this issue to another",
          description: "Cross-project links are allowed. An issue cannot be linked to itself, and the same (issue, linked issue, link_type) triple cannot be created twice.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["linked_issue_id", "link_type"],
                  properties: {
                    linked_issue_id: { type: "integer" },
                    link_type: { type: "string", enum: ["blocks", "relates_to", "duplicates"] },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } } },
            400: { description: "Self-link, or the linked issue doesn't exist", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
            409: { description: "That exact link already exists", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/links/{lid}": {
        delete: {
          tags: ["Issues"],
          summary: "Remove a link",
          description: "Can be called from either side of the link (the issue in the URL just has to be one end of it).",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
            { name: "lid", in: "path", required: true, schema: { type: "integer" }, description: "Link id" },
          ],
          responses: {
            200: { description: "Removed", content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } } },
            401: ERR401,
            404: { description: "Link not found on this issue", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/attachments": {
        get: {
          tags: ["Issues"],
          summary: "List attachments on an issue",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          responses: {
            200: { description: "Array of attachments, newest first", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/IssueAttachment" } } } } },
            401: ERR401,
          },
        },
        post: {
          tags: ["Issues"],
          summary: "Upload an attachment",
          description:
            "Stored in MinIO, not on local disk — only a pointer + metadata is kept in MySQL. Allowed types: images, PDF, text/CSV, Word/Excel, zip. Max 20 MB.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
          ],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file"],
                  properties: { file: { type: "string", format: "binary" } },
                },
              },
            },
          },
          responses: {
            201: { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } } },
            400: { description: "No file sent, file type not allowed, or file too large", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/attachments/{aid}/download": {
        get: {
          tags: ["Issues"],
          summary: "Download an attachment",
          description: "Streams the file straight from MinIO with its original Content-Type and filename.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
            { name: "aid", in: "path", required: true, schema: { type: "integer" }, description: "Attachment id" },
          ],
          responses: {
            200: { description: "File stream", content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } } },
            401: ERR401,
            404: { description: "Attachment not found on this issue", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/issues/{iid}/attachments/{aid}": {
        delete: {
          tags: ["Issues"],
          summary: "Delete an attachment",
          description: "Removes both the DB row and the underlying MinIO object.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "iid", in: "path", required: true, schema: { type: "integer" }, description: "Issue id" },
            { name: "aid", in: "path", required: true, schema: { type: "integer" }, description: "Attachment id" },
          ],
          responses: {
            200: { description: "Deleted", content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } } },
            401: ERR401,
            404: { description: "Attachment not found on this issue", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/projects/{id}/labels": {
        get: {
          tags: ["Issues"],
          summary: "List labels available in a project",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" }],
          responses: {
            200: { description: "Array of labels", content: { "application/json": { schema: { type: "array", items: { $ref: "#/components/schemas/IssueLabel" } } } } },
            401: ERR401,
          },
        },
        post: {
          tags: ["Issues"],
          summary: "Create a label (admin)",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name"],
                  properties: {
                    name: { type: "string", maxLength: 50 },
                    color: { type: "string", example: "#6b7280", description: "Hex color, defaults to #6b7280" },
                  },
                },
              },
            },
          },
          responses: {
            201: { description: "Created", content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } } },
            400: { description: "Name is required", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
            403: ERR403,
          },
        },
      },
      "/api/projects/{id}/labels/{lid}": {
        delete: {
          tags: ["Issues"],
          summary: "Delete a label (admin)",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Project id" },
            { name: "lid", in: "path", required: true, schema: { type: "integer" }, description: "Label id" },
          ],
          responses: {
            200: { description: "Deleted", content: { "application/json": { schema: { $ref: "#/components/schemas/Success" } } } },
            401: ERR401,
            403: ERR403,
            404: { description: "Label not found on this project", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },

      "/api/servers": {
        get: {
          tags: ["Servers"],
          summary: "List servers",
          parameters: [
            { name: "project_id", in: "query", schema: { type: "integer" } },
            {
              name: "show_sensitive",
              in: "query",
              schema: { type: "boolean" },
              description: "Reveal masked sensitive fields (lead/admin only)",
            },
          ],
          responses: {
            200: {
              description: "Array of servers",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Server" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Servers"],
          summary: "Register a server",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name", "environment"],
                  properties: {
                    project_id: { type: "integer", nullable: true },
                    name: { type: "string" },
                    environment: {
                      type: "string",
                      enum: ["development", "staging", "production"],
                    },
                    ip_address: { type: "string" },
                    domain: { type: "string" },
                    ssh_user: { type: "string" },
                    notes: { type: "string" },
                    is_sensitive: { type: "boolean", default: false },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
          },
        },
      },
      "/api/servers/{id}": {
        put: {
          tags: ["Servers"],
          summary: "Update server details",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/Server" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
          },
        },
        delete: {
          tags: ["Servers"],
          summary: "Delete a server record",
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
          },
        },
      },

      "/api/events": {
        get: {
          tags: ["Events"],
          summary: "List all culture events (latest 50)",
          responses: {
            200: {
              description: "Array of events",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/CultureEvent" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Events"],
          summary: "Create a culture event",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["title", "event_type", "event_date"],
                  properties: {
                    title: { type: "string" },
                    event_type: {
                      type: "string",
                      enum: [
                        "birthday",
                        "anniversary",
                        "team_event",
                        "milestone",
                      ],
                    },
                    employee_id: { type: "integer", nullable: true },
                    event_date: { type: "string", format: "date" },
                    description: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
          },
        },
      },
      "/api/events/upcoming": {
        get: {
          tags: ["Events"],
          summary: "Events in the next 30 days",
          responses: {
            200: {
              description: "Array of upcoming events",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/CultureEvent" },
                  },
                },
              },
            },
          },
        },
      },

      "/api/calendar-events": {
        get: {
          tags: ["Calendar Events"],
          summary: "List calendar events",
          description:
            "Events that overlap [from, to), earliest first — an event past the viewer's midnight shows on each day it touches. Without from/to, all events.",
          security: [{ bearerAuth: [] }],
          parameters: RANGE_PARAMS,
          responses: {
            200: {
              description: "Array of events",
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: "#/components/schemas/CalendarEvent" } },
                },
              },
            },
            400: ERR("from/to not an ISO date-time with a timezone, or from not before to"),
            401: ERR401,
          },
        },
        post: {
          tags: ["Calendar Events"],
          summary: "Create a calendar event (admin)",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/CalendarEventInput" } },
            },
          },
          responses: {
            201: {
              description: "The saved event",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/CalendarEvent" } },
              },
            },
            400: ERR("Invalid body (e.g. location missing for an in-person event)"),
            401: ERR401,
            403: ERR403,
          },
        },
      },
      "/api/calendar-events/{id}": {
        get: {
          tags: ["Calendar Events"],
          summary: "Get one calendar event",
          security: [{ bearerAuth: [] }],
          parameters: [ID_PARAM],
          responses: {
            200: {
              description: "The event",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/CalendarEvent" } },
              },
            },
            401: ERR401,
            404: ERR("Event not found"),
          },
        },
        put: {
          tags: ["Calendar Events"],
          summary: "Edit a calendar event (admin)",
          description: "Takes the full body, same as create.",
          security: [{ bearerAuth: [] }],
          parameters: [ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/CalendarEventInput" } },
            },
          },
          responses: {
            200: {
              description: "The updated event",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/CalendarEvent" } },
              },
            },
            400: ERR("Invalid body"),
            401: ERR401,
            403: ERR403,
            404: ERR("Event not found"),
          },
        },
        delete: {
          tags: ["Calendar Events"],
          summary: "Delete a calendar event (admin)",
          description: "Removes the row for good.",
          security: [{ bearerAuth: [] }],
          parameters: [ID_PARAM],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": { schema: { $ref: "#/components/schemas/Success" } },
              },
            },
            401: ERR401,
            403: ERR403,
            404: ERR("Event not found"),
          },
        },
      },

      "/api/payroll": {
        get: {
          tags: ["Payroll"],
          summary: "List payroll data",
          description:
            "Admins/leads see all active employees; other roles see only their own record.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of payroll records",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PayrollEmployee" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/payroll/{id}/salary": {
        put: {
          tags: ["Payroll"],
          summary: "Update an employee's salary and pay frequency",
          description:
            "Admin only. When setting a non-null salary, emails the employee an employee_updates notification if that preference is enabled (see /api/notifications/preferences).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/SalaryUpdateInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/payroll/{id}/reset-password": {
        put: {
          tags: ["Payroll"],
          summary: "Admin-initiated password reset for an employee",
          description: "Admin only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/AdminPasswordResetInput",
                },
              },
            },
          },
          responses: {
            200: {
              description: "Reset",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            400: {
              description: "Password too short",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/payroll/taxes": {
        get: {
          tags: ["Payroll"],
          summary:
            "List payroll tax profiles with estimated tax computed from salary",
          description:
            "Admins/leads see all active employees; other roles see only their own record. Tax is a simplified estimate based on Nepal's individual/couple income tax slabs (NPR), not a substitute for a real tax engine.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of tax records",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PayrollTaxEmployee" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/payroll/{id}/tax-profile": {
        put: {
          tags: ["Payroll"],
          summary: "Create or update an employee's tax profile",
          description: "Admin only. Upserts on employee_id.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/TaxProfileInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/MessageResponse" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/goals": {
        get: {
          tags: ["Goals"],
          summary: "List goals",
          description:
            "Employees see only their own goals; admins/leads see all and may filter by employee_id.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "employee_id", in: "query", schema: { type: "integer" } },
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: [
                  "not_started",
                  "in_progress",
                  "at_risk",
                  "completed",
                  "missed",
                ],
              },
            },
            {
              name: "category",
              in: "query",
              schema: {
                type: "string",
                enum: ["individual", "team", "company"],
              },
            },
          ],
          responses: {
            200: {
              description: "Array of goals",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Goal" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Goals"],
          summary: "Create a goal",
          description:
            "Employees may only create goals for themselves; admins/leads may assign to anyone.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/GoalInput" },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/goals/summary": {
        get: {
          tags: ["Goals"],
          summary: "Aggregate goal completion stats per employee",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of per-employee summaries",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/GoalSummary" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/goals/{id}": {
        put: {
          tags: ["Goals"],
          summary: "Update a goal's details",
          description: "Owner, or admin/lead.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/GoalInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
        delete: {
          tags: ["Goals"],
          summary: "Delete a goal",
          description: "Owner, or admin/lead.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/goals/{id}/progress": {
        put: {
          tags: ["Goals"],
          summary: "Update a goal's progress value and status",
          description: "Owner, or admin/lead.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/GoalProgressInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },

      "/api/performance": {
        get: {
          tags: ["Performance"],
          summary: "List performance reviews",
          description:
            "Employees see only their own reviews; admins/leads see all and may filter by employee_id.",
          security: [{ bearerAuth: [] }],
          parameters: [
            { name: "employee_id", in: "query", schema: { type: "integer" } },
            {
              name: "status",
              in: "query",
              schema: {
                type: "string",
                enum: ["draft", "submitted", "acknowledged"],
              },
            },
          ],
          responses: {
            200: {
              description: "Array of reviews",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/PerformanceReview" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Performance"],
          summary: "Create a draft performance review",
          description:
            "Admin/lead only. review_period must be unique per employee.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PerformanceReviewInput" },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            400: {
              description: "A review for this period already exists",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/performance/trend/{employeeId}": {
        get: {
          tags: ["Performance"],
          summary:
            "Rating history for an employee across submitted/acknowledged review periods",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of rating points",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/RatingTrendPoint" },
                  },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/performance/{id}": {
        put: {
          tags: ["Performance"],
          summary: "Edit a draft review",
          description: 'Admin/lead only, and only while status is "draft".',
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/PerformanceReviewInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Only draft reviews can be edited",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
        delete: {
          tags: ["Performance"],
          summary: "Delete a draft review",
          description: 'Admin/lead only, and only while status is "draft".',
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Only draft reviews can be deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/performance/{id}/submit": {
        put: {
          tags: ["Performance"],
          summary: "Submit a draft review to the employee",
          description: "Admin/lead only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Submitted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Review has already been submitted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },
      "/api/performance/{id}/acknowledge": {
        put: {
          tags: ["Performance"],
          summary: "Acknowledge a submitted review",
          description:
            'Only the reviewed employee may acknowledge, and only while status is "submitted".',
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/PerformanceAcknowledgeInput",
                },
              },
            },
          },
          responses: {
            200: {
              description: "Acknowledged",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Only submitted reviews can be acknowledged",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Not the reviewed employee",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },

      "/api/feedback": {
        get: {
          tags: ["Feedback"],
          summary: "List feedback notes",
          description:
            "`scope=public` returns the company recognition feed; `scope=received`/`scope=sent` default to the caller's own notes (admins/leads may pass employee_id to view another employee's).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "scope",
              in: "query",
              schema: {
                type: "string",
                enum: ["public", "received", "sent"],
                default: "public",
              },
            },
            { name: "employee_id", in: "query", schema: { type: "integer" } },
            {
              name: "type",
              in: "query",
              schema: {
                type: "string",
                enum: ["praise", "constructive", "peer", "manager"],
              },
            },
          ],
          responses: {
            200: {
              description: "Array of feedback notes",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/FeedbackNote" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Feedback"],
          summary: "Send a feedback note to another employee",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/FeedbackInput" },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            400: {
              description: "Missing message or sending feedback to yourself",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/feedback/summary": {
        get: {
          tags: ["Feedback"],
          summary:
            "Recognition leaderboard — feedback received counts per employee",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Array of per-employee summaries",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/FeedbackSummary" },
                  },
                },
              },
            },
          },
        },
      },
      "/api/feedback/{id}": {
        delete: {
          tags: ["Feedback"],
          summary: "Delete a feedback note",
          description: "Only the sender, or an admin/lead.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: { description: "Not found" },
          },
        },
      },

      "/api/departments": {
        get: {
          tags: ["Departments"],
          summary: "List active departments",
          description: "Any logged-in user. Only rows with is_active = true, sorted by name.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "List of departments",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer", example: 1 },
                        name: { type: "string", example: "Engineering" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/designations": {
        get: {
          tags: ["Designations"],
          summary: "List active designations",
          description: "Any logged-in user. Only rows with is_active = true, sorted by name.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "List of designations",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        id: { type: "integer", example: 1 },
                        name: { type: "string", example: "Software Engineer" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "/api/org-chart": {
        get: {
          tags: ["Org Chart"],
          summary: "List everyone on the org chart",
          description:
            "Any logged-in user. Returns a flat list; the client builds the tree from manager_id. " +
            "Excludes terminated and onboarding employees, and returns only non-sensitive fields. " +
            "manager_id is cleaned so the list always forms a valid tree: it is null when the " +
            "manager is not on the chart, and a reporting cycle in old data is broken.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "People on the org chart, sorted by name",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      required: ["id", "name", "manager_id", "status"],
                      properties: {
                        id: { type: "integer", example: 4 },
                        name: { type: "string", example: "Sita Karki" },
                        profile_picture: {
                          type: "string",
                          nullable: true,
                          description: "File name under /uploads/profile/photo/",
                          example: "4-1731500000000.jpg",
                        },
                        designation: { type: "string", nullable: true, example: "Head of Engineering" },
                        department_id: { type: "integer", nullable: true, example: 1 },
                        department: { type: "string", nullable: true, example: "IT" },
                        manager_id: {
                          type: "integer",
                          nullable: true,
                          description: "null for people at the top of the tree",
                          example: 1,
                        },
                        status: {
                          type: "string",
                          enum: ["active", "on_leave", "probation", "offboarding"],
                          example: "active",
                        },
                      },
                    },
                  },
                },
              },
            },
            401: {
              description: "Not logged in",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/profile": {
        get: {
          tags: ["Profile"],
          summary: "Get the logged-in employee's profile",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Profile",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Profile" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        put: {
          tags: ["Profile"],
          summary: "Update editable profile fields",
          description:
            'Setting dob also upserts a "birthday" culture event for the employee.',
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ProfileUpdateInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Nothing to update",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/profile/photo": {
        post: {
          tags: ["Profile"],
          summary: "Upload/replace profile photo",
          description:
            "Multipart upload. Accepts .jpg/.jpeg/.png/.webp up to 5 MB. Deletes the previous photo file.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["photo"],
                  properties: { photo: { type: "string", format: "binary" } },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Uploaded",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/UploadResponse" },
                },
              },
            },
            400: {
              description: "No file uploaded",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/profile/employee-docs": {
        get: {
          tags: ["Profile"],
          summary: "List the logged-in employee's uploaded documents",
          description:
            "Returns every row of the caller's employee_documents. Each `url` is a signed link that expires after 15 minutes, so <img>/<a> elements can preview the file without an Authorization header. Request the list again to get fresh links. The base of the link is API_BASE_URL if set, otherwise the request's own host.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Documents with preview links",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      status: { type: "string", example: "success" },
                      files: {
                        type: "array",
                        items: { $ref: "#/components/schemas/EmployeeDocument" },
                      },
                    },
                  },
                },
              },
            },
            401: ERR401,
          },
        },
      },
      "/api/profile/employee-docs/{id}/file": {
        get: {
          tags: ["Profile"],
          summary: "Open one employee document (signed link)",
          description:
            "Streams the file inline. Not protected by the Bearer header: access is granted by the `token` query parameter taken from the `url` returned by GET /api/profile/employee-docs. The token is valid for 15 minutes and only for this document id.",
          parameters: [
            { name: "id", in: "path", required: true, schema: { type: "integer" }, description: "employee_documents id" },
            { name: "token", in: "query", required: true, schema: { type: "string" }, description: "Signed token from the document's url" },
          ],
          responses: {
            200: {
              description: "The file (content type depends on the file)",
              content: { "application/octet-stream": { schema: { type: "string", format: "binary" } } },
            },
            401: { description: "Token missing, invalid or expired", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            403: { description: "Token was issued for a different document", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            404: { description: "Document not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/profile/docs/id": profileDocsPath(
        "Upload ID (citizenship or NID) — front and/or back",
        ["idFront", "idBack"],
        "JPG, JPEG, PNG or WEBP",
      ),
      "/api/profile/docs/pan": profileDocsPath(
        "Upload PAN card — front and/or back",
        ["panFront", "panBack"],
        "JPG, JPEG, PNG or WEBP",
      ),
      "/api/profile/docs/educational": profileDocsPath(
        "Upload educational documents (up to 4)",
        ["educationCertificate_0", "educationCertificate_1", "educationCertificate_2", "educationCertificate_3"],
        "JPG, JPEG, PNG, WEBP or PDF",
      ),
      "/api/profile/docs/employment": profileDocsPath(
        "Upload previous experience letters (up to 4)",
        ["experienceLetter_0", "experienceLetter_1", "experienceLetter_2", "experienceLetter_3"],
        "JPG, JPEG, PNG, WEBP or PDF",
      ),
      "/api/profile/docs/contract": profileDocsPath(
        "Upload employment / internship contract",
        ["contract"],
        "JPG, JPEG, PNG, WEBP or PDF",
      ),
      "/api/profile/docs/other": profileDocsPath(
        "Upload other documents (up to 4)",
        ["otherDocument_0", "otherDocument_1", "otherDocument_2", "otherDocument_3"],
        "JPG, JPEG, PNG, WEBP or PDF",
      ),

      "/api/documents": {
        get: {
          tags: ["Documents"],
          summary: "List the files and folders inside one folder",
          description:
            "Returns active items directly inside `parentId`, or the top level when it is omitted or empty. Pinned items come first. Any logged-in role can read.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "parentId",
              in: "query",
              required: false,
              schema: { type: "integer", minimum: 1 },
              description: "Folder id to list. Omit for the top level.",
            },
          ],
          responses: {
            200: {
              description: "Items in the folder",
              content: {
                "application/json": {
                  schema: { type: "array", items: { $ref: "#/components/schemas/Document" } },
                },
              },
            },
            400: {
              description: "parentId is not a positive integer",
              content: {
                "application/json": {
                  schema: { type: "object", properties: { message: { type: "string", example: "Invalid parentId" } } },
                },
              },
            },
            401: ERR401,
          },
        },
        post: {
          tags: ["Documents"],
          summary: "Add a file or create a folder (admin)",
          description:
            "Multipart upload. **Send the `type` field before the `file` field**, otherwise the upload is rejected. For `type=file` a PDF (max 10 MB) is required. For `type=folder` any attached file is ignored. Set `parentId` to put the item inside a folder; leave it empty for the top level.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["type", "title"],
                  properties: {
                    type: { type: "string", enum: ["file", "folder"] },
                    title: { type: "string", example: "Code of Conduct" },
                    category: { type: "string", example: "HR" },
                    parentId: { type: "integer", description: "Containing folder id; empty = top level" },
                    file: { type: "string", format: "binary", description: "PDF, required when type=file" },
                  },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Created",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Created" } } },
            },
            400: {
              description:
                "type/title missing, invalid type, no file for type=file, non-PDF file, file too large, or `type` sent after `file`",
              content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } },
            },
            401: ERR401,
            403: ERR403,
          },
        },
      },
      "/api/documents/{id}": {
        delete: {
          tags: ["Documents"],
          summary: "Delete a file or folder (admin)",
          description:
            "Deleting a folder also deletes everything inside it (cascade). The stored PDF of a deleted file is removed from disk; PDFs of files inside a deleted folder are not.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Document id" }],
          responses: {
            200: { description: "Deleted", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessResponse" } } } },
            401: ERR401,
            403: ERR403,
            404: { description: "Document not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/documents/{id}/rename": {
        patch: {
          tags: ["Documents"],
          summary: "Rename a file or folder (admin)",
          description: "Changes the title. Must be 1-200 characters after trimming.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Document id" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["name"],
                  properties: { name: { type: "string", maxLength: 200, example: "Leave Policy 2027" } },
                },
              },
            },
          },
          responses: {
            200: { description: "Renamed", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessResponse" } } } },
            400: { description: "name missing, empty or longer than 200 characters", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
            403: ERR403,
            404: {
              description: "Document not found",
              content: { "application/json": { schema: { type: "object", properties: { success: { type: "boolean", example: false } } } } },
            },
          },
        },
      },
      "/api/documents/{id}/pin": {
        put: {
          tags: ["Documents"],
          summary: "Pin or unpin a file or folder (admin)",
          description: "Pinned items are listed first within their folder.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Document id" }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["pinned"],
                  properties: { pinned: { type: "boolean", example: true } },
                },
              },
            },
          },
          responses: {
            200: { description: "Updated", content: { "application/json": { schema: { $ref: "#/components/schemas/SuccessResponse" } } } },
            401: ERR401,
            403: ERR403,
            404: { description: "Document not found", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
      "/api/documents/{id}/file": {
        get: {
          tags: ["Documents"],
          summary: "Open a PDF inline",
          description: "Streams the stored PDF. Only items with type=file can be opened. Any logged-in role can read.",
          security: [{ bearerAuth: [] }],
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "integer" }, description: "Document id" }],
          responses: {
            200: { description: "The PDF file", content: { "application/pdf": { schema: { type: "string", format: "binary" } } } },
            400: { description: "Invalid id, or the item is a folder", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
            401: ERR401,
            404: { description: "Document not found, or the file is missing on disk", content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          },
        },
      },
            "/api/documents/{id}/move": {
        patch: {
          tags: ["Documents"],
          summary: "Move a file or folder",
          description:
            "Moves the document into the specified folder. Set `newParentId` to `null` to move it to the top level. Any authenticated user can use this endpoint.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
              description: "Document id",
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["newParentId"],
                  properties: {
                    newParentId: {
                      type: "integer",
                      nullable: true,
                      description: "Destination folder id; null moves the item to the top level.",
                      example: 5,
                    },
                  },
                },
                example: { newParentId: 5 },
              },
            },
          },
          responses: {
            200: {
              description: "Document moved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Document" },
                },
              },
            },
            400: {
              description:
                "Invalid id, document not found, document is already in the requested folder, or destination is a file",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: ERR401,
          },
        },
      },

      "/api/reports": {
        get: {
          tags: ["Reports"],
          summary: "List monthly reports",
          description:
            "Admins/leads see all submissions; other roles see only their own.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "month",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 12 },
            },
            { name: "year", in: "query", schema: { type: "integer" } },
          ],
          responses: {
            200: {
              description: "Array of reports",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/MonthlyReport" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Reports"],
          summary: "Submit a monthly report file",
          description:
            "Multipart upload. Accepts .pdf/.pptx/.ppt/.docx/.doc up to 20 MB.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: {
                  type: "object",
                  required: ["file", "employee_id", "title", "month", "year"],
                  properties: {
                    file: { type: "string", format: "binary" },
                    employee_id: { type: "integer" },
                    title: { type: "string" },
                    month: { type: "integer", minimum: 1, maximum: 12 },
                    year: { type: "integer" },
                    notes: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            201: {
              description: "Created",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Created" },
                },
              },
            },
            400: {
              description: "Missing required fields or no file",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/reports/{id}/download": {
        get: {
          tags: ["Reports"],
          summary: "Download a report file",
          description:
            "Non-privileged users may only download their own reports.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "File stream",
              content: {
                "application/octet-stream": {
                  schema: { type: "string", format: "binary" },
                },
              },
            },
            403: {
              description: "Access denied",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/reports/{id}": {
        delete: {
          tags: ["Reports"],
          summary: "Delete a report",
          description:
            "Non-privileged users may only delete their own reports. Also removes the file from disk.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Deleted",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Not the owner",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/google/auth-url": {
        get: {
          tags: ["Google Calendar"],
          summary: "Get the Google OAuth consent URL",
          description: "Admin only.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Auth URL",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GoogleAuthUrl" },
                },
              },
            },
            500: {
              description: "OAuth client not configured",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/google/callback": {
        get: {
          tags: ["Google Calendar"],
          summary: "OAuth redirect target (called by Google, not the frontend)",
          description:
            "Exchanges the auth code for tokens, stores them, registers the webhook channel when GOOGLE_WEBHOOK_URL is set, and redirects back to the admin's Profile → Integrations tab.",
          parameters: [
            {
              name: "code",
              in: "query",
              required: false,
              description: "Sent by Google when the admin allows access",
              schema: { type: "string" },
            },
            {
              name: "error",
              in: "query",
              required: false,
              description: "Sent by Google instead of code when the admin cancels (e.g. access_denied)",
              schema: { type: "string" },
            },
          ],
          responses: {
            302: {
              description:
                "Redirect to FRONTEND_URL/profile?tab=integrations&google=connected | cancelled | error",
            },
          },
        },
      },
      "/api/google/status": {
        get: {
          tags: ["Google Calendar"],
          summary: "Get Google Calendar connection status",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Status",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GoogleStatus" },
                },
              },
            },
          },
        },
      },
      "/api/google/disconnect": {
        delete: {
          tags: ["Google Calendar"],
          summary: "Disconnect Google Calendar",
          description:
            "Admin only. Stops the push-notification channel and clears stored tokens.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Disconnected",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            401: {
              description: "Google token revoked",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            503: {
              description: "Google not connected",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/google/sync": {
        post: {
          tags: ["Google Calendar"],
          summary:
            "Manually sync upcoming Google Calendar events into meetings",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Sync result",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/GoogleSyncResult" },
                },
              },
            },
            401: {
              description: "Google token revoked",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            503: {
              description: "Google not connected",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/google/webhook": {
        post: {
          tags: ["Google Calendar"],
          summary: "Google Calendar push-notification receiver",
          description:
            "Called by Google, not the frontend. No auth — responds 200 immediately, then syncs in the background.",
          parameters: [
            {
              name: "x-goog-resource-state",
              in: "header",
              schema: { type: "string" },
            },
          ],
          responses: {
            200: { description: "Acknowledged" },
          },
        },
      },

      "/api/google/meetings": {
        get: {
          tags: ["Meetings"],
          summary: "List scheduled meetings",
          description:
            "With from/to: scheduled meetings that overlap [from, to). Without either: scheduled meetings from 7 days ago onward.",
          security: [{ bearerAuth: [] }],
          parameters: RANGE_PARAMS,
          responses: {
            200: {
              description: "Array of meetings, earliest first",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/Meeting" },
                  },
                },
              },
            },
            400: ERR("from/to not an ISO date-time with a timezone, or from not before to"),
            401: ERR401,
          },
        },
        post: {
          tags: ["Meetings"],
          summary: "Create a meeting",
          description:
            "Also creates a matching Google Calendar event with a Meet link, and Google emails each attendee an invitation.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MeetingInput" },
              },
            },
          },
          responses: {
            201: {
              description: "Created — the saved meeting, same shape as the list",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Meeting" },
                },
              },
            },
            401: ERR401,
            400: {
              description: "Missing required fields, or end_datetime not after start_datetime",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            502: {
              description: "Google Calendar error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/api/google/meetings/{id}": {
        put: {
          tags: ["Meetings"],
          summary: "Edit a meeting",
          description:
            "Only the creator or an admin. Takes the full body (same as create). Updates the Google Calendar event first, keeping its Meet link, and Google emails the attendees the change; if Google fails nothing is changed.",
          security: [{ bearerAuth: [] }],
          parameters: [ID_PARAM],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/MeetingInput" },
              },
            },
          },
          responses: {
            200: {
              description: "The updated meeting",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Meeting" },
                },
              },
            },
            400: ERR("Missing required fields, or end_datetime not after start_datetime"),
            401: ERR401,
            403: ERR("Not the creator or an admin"),
            404: ERR("Not found, or already cancelled"),
            502: ERR("Google Calendar error"),
          },
        },
        delete: {
          tags: ["Meetings"],
          summary: "Cancel a meeting",
          description:
            "Only the creator or an admin may cancel. Deletes the Google Calendar event first (Google emails the attendees a cancellation; already gone on Google counts as done), then soft-deletes the row (status = cancelled). If Google fails, nothing is changed.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Cancelled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Not authorized",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: ERR401,
            404: ERR("Not found, or already cancelled"),
            502: ERR("Google Calendar error"),
          },
        },
      },

      "/api/discord/standup": {
        post: {
          tags: ["Discord"],
          summary: "Discord Webhook Events / Interactions endpoint",
          description:
            "Handles Discord PING handshakes and the /standup slash command. Requires a valid Ed25519 signature (X-Signature-Ed25519 / X-Signature-Timestamp headers) verified against DISCORD_PUBLIC_KEY.",
          parameters: [
            {
              name: "X-Signature-Ed25519",
              in: "header",
              required: true,
              schema: { type: "string" },
            },
            {
              name: "X-Signature-Timestamp",
              in: "header",
              required: true,
              schema: { type: "string" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  description: "Raw Discord interaction payload",
                },
              },
            },
          },
          responses: {
            200: {
              description:
                "Interaction response (PING ack or slash-command reply)",
            },
            204: { description: "Acknowledged, no content" },
            401: { description: "Missing or invalid signature" },
            500: { description: "DISCORD_PUBLIC_KEY not configured" },
          },
        },
      },
      "/api/discord/standup-submit": {
        post: {
          tags: ["Discord"],
          summary:
            "Internal endpoint used by the discord.js bot to record a confirmed standup",
          description:
            "Protected by a shared secret header instead of a Discord signature.",
          parameters: [
            {
              name: "X-Internal-Token",
              in: "header",
              required: true,
              schema: { type: "string" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["discordName", "yesterday", "today"],
                  properties: {
                    discordName: { type: "string" },
                    yesterday: { type: "string" },
                    today: { type: "string" },
                    blockers: { type: "string" },
                  },
                },
              },
            },
          },
          responses: {
            200: {
              description: "Saved",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      success: { type: "boolean" },
                      employee: { type: "string" },
                    },
                  },
                },
              },
            },
            400: {
              description: "Missing required fields",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Wrong internal token",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "No employee matched discordName",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/email-settings/{employeeId}": {
        get: {
          tags: ["Email Settings"],
          summary: "Get SMTP settings for an employee",
          description: "Never returns the stored password.",
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Settings (or null if not configured)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/EmailSettings" },
                },
              },
            },
          },
        },
        put: {
          tags: ["Email Settings"],
          summary: "Create or update SMTP settings for an employee",
          description:
            "smtp_pass is required on first save; omit it on later updates to keep the existing password. Test-verifies the SMTP connection asynchronously when a password is provided.",
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EmailSettingsInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Saved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "Missing required fields",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/service-credentials/{employeeId}": {
        get: {
          tags: ["Service Credentials"],
          summary: "List an employee's stored service credentials",
          description: "Never returns stored passwords.",
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Array of credentials",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/ServiceCredential" },
                  },
                },
              },
            },
          },
        },
        post: {
          tags: ["Service Credentials"],
          summary: "Create or update a service credential",
          description:
            "Upserts on (employee_id, service_name). Password is left unchanged if omitted/blank.",
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ServiceCredentialInput" },
              },
            },
          },
          responses: {
            200: {
              description: "Saved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            400: {
              description: "service_name required",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/webhooks/{service}": {
        get: {
          tags: ["Webhooks"],
          summary: "Verification handshake (Meta/WhatsApp-style)",
          description:
            "Echoes hub.challenge after optionally checking hub.verify_token against WEBHOOK_VERIFY_TOKEN_<SERVICE> in env.",
          parameters: [
            {
              name: "service",
              in: "path",
              required: true,
              schema: { type: "string" },
              description: "Labels the sender in logs",
            },
            { name: "hub.mode", in: "query", schema: { type: "string" } },
            {
              name: "hub.verify_token",
              in: "query",
              schema: { type: "string" },
            },
            {
              name: "hub.challenge",
              in: "query",
              required: true,
              schema: { type: "string" },
            },
          ],
          responses: {
            200: { description: "Challenge echoed back as plain text" },
            400: { description: "Missing hub.challenge" },
            403: { description: "Verify token mismatch" },
          },
        },
        post: {
          tags: ["Webhooks"],
          summary: "Receive an event payload from an external service",
          description:
            'Also handles Slack-style POST verification ({ type: "url_verification", challenge }). Always acknowledges with 200 immediately; processing happens after the response.',
          parameters: [
            {
              name: "service",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  description:
                    "Arbitrary event payload, or a Slack url_verification challenge",
                },
              },
            },
          },
          responses: {
            200: {
              description:
                "Acknowledged (or challenge echoed for Slack verification)",
            },
          },
        },
      },
      "/month-end-report": {
        get: {
          tags: ["Webhooks"],
          summary: "Endpoint for n8n workflow to call on month end.",
          description: "Endpoint for n8n workflow to call on month end.",
          responses: {
            200: { description: "sucessfully send data to n8n webhook" },
            502: { description: "n8n webhook returned an error" },
            503: { description: "Error in sending request to n8n workflow" },
          },
        },
      },
      "/api/form-layout": {
        get: {
          tags: ["FormLayout"],
          summary: "Get the onboarding form layout",
          parameters: [
            {
              name: "type",
              in: "query",
              required: true,
              schema: { type: "string", enum: ["intern", "employee"] },
              description: "Which onboarding form layout to fetch",
            },
          ],
          responses: {
            200: {
              description: "Form layout grouped by section",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/FormLayoutResponse" },
                },
              },
            },
          },
        },
        post: {
          tags: ["FormLayout"],
          summary: "Set the onboarding form layout",
          description: "Admin/lead only.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/FormLayoutSections" },
              },
            },
          },
          responses: {
            200: {
              description: "Layout saved",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Success" },
                },
              },
            },
            403: {
              description: "Insufficient permissions",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },
      "/onboard": {
        get: {
          tags: ["Onboard"],
          summary: "List active onboarding profiles",
          description:
            "Admin only. Returns only profiles with is_active = true.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "type",
              in: "query",
              required: false,
              schema: {
                type: "string",
                enum: ["intern", "employee", "all"],
                default: "all",
              },
              description: "Filter by role.",
            },
          ],
          responses: {
            200: {
              description: "List of onboarding profiles",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/OnboardProfile" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        post: {
          tags: ["Onboard"],
          summary: "Submit an onboarding profile with documents",
          description:
            "Public (no auth). If a draft already exists for the email, it is completed instead of creating a new row. All six files are required; uploaded files are deleted if the DB write fails.",
          requestBody: {
            required: true,
            content: {
              "multipart/form-data": {
                schema: { $ref: "#/components/schemas/OnboardSubmitRequest" },
              },
            },
          },
          responses: {
            201: {
              description: "Profile saved",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      message: {
                        type: "string",
                        example: "Onboarding data added sucessfully!",
                      },
                    },
                  },
                },
              },
            },
            400: {
              description: "Missing file(s), invalid payload (e.g. role other than intern/employee) or DB error (e.g. duplicate email)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/onboard/draft": {
        get: {
          tags: ["Onboard"],
          summary: "Look up a job-portal draft by email",
          description:
            "Public (no auth). Used to pre-fill the onboarding form. Returns `found: false` if the email is missing or has no active draft.",
          parameters: [
            {
              name: "email",
              in: "query",
              required: true,
              schema: { type: "string", format: "email" },
            },
          ],
          responses: {
            200: {
              description: "Lookup result",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OnboardDraftResponse" },
                },
              },
            },
          },
        },
      },

      "/onboard/request-access": {
        post: {
          tags: ["Onboard"],
          summary: "Request admin access",
          description:
            "Public (no auth). Creates a pending onboarding row with role `admin` for review. Only `admin` is accepted as role.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/AdminAccessRequest" },
              },
            },
          },
          responses: {
            201: {
              description: "Request submitted",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      message: {
                        type: "string",
                        example: "Access request submitted.",
                      },
                      id: { type: "integer", example: 15 },
                    },
                  },
                },
              },
            },
            400: {
              description:
                "Missing fields, invalid email, disallowed role, or duplicate email",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/onboard/{id}/approve": {
        patch: {
          tags: ["Onboard"],
          summary: "Approve an onboarding profile",
          description:
            "Lead/admin only, but a profile whose role is `admin` (from POST /onboard/request-access) can only be approved by an admin — a lead gets 403. Emails the applicant an onboarding_updated notification (with their reset-password link) if that preference is enabled (see /api/notifications/preferences) — defaults to enabled since applicants can't change it before being approved.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description:
                "Approved. The `id` field currently holds the whole approved profile object (see note).",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      id: { $ref: "#/components/schemas/OnboardProfile" },
                    },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (not lead/admin, or a lead approving an admin-role profile)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Profile not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/onboard/{id}": {
        delete: {
          tags: ["Onboard"],
          summary: "Reject an onboarding profile",
          description:
            "Lead or admin. Permanently deletes the row and its uploaded files.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Rejected and removed",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      message: {
                        type: "string",
                        example:
                          "Onboarding profile rejected and removed sucessfully.",
                      },
                    },
                  },
                },
              },
            },
            400: {
              description: "Delete failed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Profile not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/onboard/{id}/{type}": {
        get: {
          tags: ["Onboard"],
          summary: "View an uploaded onboarding document",
          description:
            "Admin or lead. Streams the file inline. `citizenship` returns the front image only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
            {
              name: "type",
              in: "path",
              required: true,
              schema: {
                type: "string",
                enum: ["photo", "nda", "citizenship", "pan", "certificate"],
              },
            },
          ],
          responses: {
            200: {
              description: "File content",
              content: {
                "application/octet-stream": {
                  schema: { type: "string", format: "binary" },
                },
              },
            },
            400: {
              description: "Invalid file type",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "File or profile not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding": {
        get: {
          tags: ["Offboarding"],
          summary: "List offboarding records",
          description: "Admin or lead only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "status",
              in: "query",
              required: false,
              schema: {
                type: "string",
                enum: ["in_progress", "completed", "cancelled"],
              },
              description: "Filter by status. Omit to return every record.",
            },
          ],
          responses: {
            200: {
              description: "List of offboarding records, newest first",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/OffboardingRecord" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin/lead only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
        post: {
          tags: ["Offboarding"],
          summary: "Initiate offboarding for an employee",
          description:
            "Admin or lead only. Creates the offboarding record plus a fixed 8-item checklist (hr/it/finance/manager categories), and sets the employee's status to offboarding. Fails if the employee is already terminated or already has an offboarding in progress.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/OffboardingInitiateRequest" },
              },
            },
          },
          responses: {
            201: {
              description: "Offboarding initiated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OffboardingRecord" },
                },
              },
            },
            400: {
              description:
                "Validation error, or the employee is already terminated / already offboarding",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin/lead only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Employee not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding/employee/{employeeId}": {
        get: {
          tags: ["Offboarding"],
          summary: "List offboarding records for a specific employee",
          description:
            "Admin or lead only. An employee can have more than one row over time (e.g. a cancelled attempt followed by a real one).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "employeeId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "List of offboarding records for that employee, newest first",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/OffboardingRecord" },
                  },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin/lead only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding/{id}": {
        get: {
          tags: ["Offboarding"],
          summary: "Get one offboarding record with its checklist tasks",
          description: "Admin or lead only.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Offboarding record with tasks",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OffboardingWithTasks" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin/lead only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Offboarding record not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding/{id}/tasks/{taskId}": {
        patch: {
          tags: ["Offboarding"],
          summary: "Update a checklist task's status/notes",
          description:
            "Admin or lead only. Returns the full updated task list for the offboarding record. completed_by/completed_at are set automatically whenever status is set to anything other than pending, and cleared when set back to pending.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
              description: "Offboarding record id.",
            },
            {
              name: "taskId",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/OffboardingTaskUpdateRequest" },
              },
            },
          },
          responses: {
            200: {
              description: "Updated task list for this offboarding record",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: { $ref: "#/components/schemas/OffboardingTask" },
                  },
                },
              },
            },
            400: {
              description: "Validation error",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin/lead only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Offboarding record or task not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding/{id}/complete": {
        put: {
          tags: ["Offboarding"],
          summary: "Complete an offboarding (admin only)",
          description:
            "Admin only — not lead. Fails if any checklist task is still pending, or if the record isn't in_progress. Sets the employee's status to terminated.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Offboarding marked completed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OffboardingRecord" },
                },
              },
            },
            400: {
              description:
                "Record is not in_progress, or one or more checklist tasks are still pending",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Offboarding record not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/offboarding/{id}/cancel": {
        put: {
          tags: ["Offboarding"],
          summary: "Cancel an in-progress offboarding (admin only)",
          description:
            "Admin only — not lead. Restores the employee's previous status (e.g. back to active) and marks the record cancelled.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "id",
              in: "path",
              required: true,
              schema: { type: "integer" },
            },
          ],
          responses: {
            200: {
              description: "Offboarding marked cancelled",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/OffboardingRecord" },
                },
              },
            },
            400: {
              description: "Record is not in_progress",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            403: {
              description: "Forbidden (admin only)",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "Offboarding record not found",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/in": {
        post: {
          tags: ["Clock"],
          summary: "Clock in for today",
          description:
            "Creates today's clock record for the authenticated user. Only one clock-in per day is allowed. Clock-in is restricted by server-local hour (from 8 AM; see note below).",
          security: [{ bearerAuth: [] }],
          responses: {
            201: {
              description: "Clocked in",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ClockInResponse" },
                },
              },
            },
            400: {
              description: "Outside the allowed clock-in hours",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            409: {
              description: "Already clocked in today",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock": {
        get: {
          tags: ["Clock"],
          summary: "Get my clock status for a date",
          description:
            "Returns the authenticated user's status, clock-in/out times, and pauses for the date. If there is no record, `status` is `idle` and the times are null. Days with no pauses return a single pause entry with all-null fields.",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "date",
              in: "query",
              required: false,
              schema: { type: "string", format: "date" },
              description: "YYYY-MM-DD. Defaults to today (UTC date).",
            },
          ],
          responses: {
            200: {
              description: "Clock summary",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ClockSummaryResponse" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/out": {
        post: {
          tags: ["Clock"],
          summary: "Clock out for today",
          description:
            "Sets today's clock-out time for the authenticated user.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Clocked out",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ClockOutResponse" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            404: {
              description: "No clock-in record for today",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            409: {
              description: "Already clocked out today",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/pause": {
        post: {
          tags: ["Clock"],
          summary: "Pause the clock",
          description:
            "Starts a pause on today's clock record. A reason is required, and only one pause can be open at a time.",
          security: [{ bearerAuth: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  $ref: "#/components/schemas/ClockPauseReasonRequest",
                },
              },
            },
          },
          responses: {
            200: {
              description: "Paused",
              content: {
                "application/json": {
                  schema: {
                    $ref: "#/components/schemas/ClockPauseListResponse",
                  },
                },
              },
            },
            400: {
              description: "Already paused, or reason is blank",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            409: {
              description: "Already clocked out today",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/resume": {
        post: {
          tags: ["Clock"],
          summary: "Resume the clock",
          description:
            "Closes the currently open pause on today's clock record. No request body.",
          security: [{ bearerAuth: [] }],
          responses: {
            200: {
              description: "Resumed",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ClockResumeResponse" },
                },
              },
            },
            400: {
              description:
                "Clock is not paused, or resume time is before pause time",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
            409: {
              description: "Already clocked out today",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/all": {
        get: {
          tags: ["Clock"],
          summary: "Everyone's clock records for a date",
          description:
            "Returns every employee's clock record for the date, with pauses and a derived status. Any authenticated user can call it (no role check).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "date",
              in: "query",
              required: false,
              schema: { type: "string", format: "date" },
              description: "YYYY-MM-DD. Defaults to today (UTC date).",
            },
          ],
          responses: {
            200: {
              description: "Clock records",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/ClockTodayResponse" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/clock/attendance": {
        get: {
          tags: ["Clock"],
          summary: "Paginated attendance history",
          description:
            "Clock records for active employees, newest first by default, with each record's pauses and total pause time. Pagination counts clock records, not pauses. Any authenticated user can call it (no role check).",
          security: [{ bearerAuth: [] }],
          parameters: [
            {
              name: "employeeId",
              in: "query",
              required: false,
              schema: { type: "integer", minimum: 1 },
              description: "Filter to one employee.",
            },
            {
              name: "startDate",
              in: "query",
              required: false,
              schema: { type: "string", format: "date" },
              description: "Inclusive lower bound on clockDate.",
            },
            {
              name: "endDate",
              in: "query",
              required: false,
              schema: { type: "string", format: "date" },
              description: "Inclusive upper bound on clockDate.",
            },
            {
              name: "page",
              in: "query",
              required: false,
              schema: { type: "integer", minimum: 1, default: 1 },
            },
            {
              name: "limit",
              in: "query",
              required: false,
              schema: {
                type: "integer",
                minimum: 1,
                maximum: 100,
                default: 20,
              },
              description: "Values above 100 are capped at 100.",
            },
            {
              name: "sortDir",
              in: "query",
              required: false,
              schema: {
                type: "string",
                enum: ["asc", "desc"],
                default: "desc",
              },
              description: "Sorted by clock-in time.",
            },
          ],
          responses: {
            200: {
              description: "Attendance page",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/AttendanceResponse" },
                },
              },
            },
            401: {
              description: "Unauthenticated",
              content: {
                "application/json": {
                  schema: { $ref: "#/components/schemas/Error" },
                },
              },
            },
          },
        },
      },

      "/api/clock/attendance/daily": {
        get: {
          tags: ["Clock"],
          summary: "Everyone's attendance, one row per day",
          description: `Admin or lead. One row per employee per day, with filters. Admins only appear on days they clocked in. ${DAILY_ATTENDANCE_RULES}`,
          security: [{ bearerAuth: [] }],
          parameters: [
            ...DAILY_ATTENDANCE_PARAMS,
            { name: "employeeId", in: "query", required: false, schema: { type: "integer", minimum: 1 }, description: "Numeric employee id." },
            { name: "departmentId", in: "query", required: false, schema: { type: "integer", minimum: 1 } },
            { name: "search", in: "query", required: false, schema: { type: "string", maxLength: 100 }, description: "Part of a name or company employee ID (GITGI-007)." },
          ],
          responses: { ...DAILY_ATTENDANCE_RESPONSES, 403: ERR("Forbidden (admin or lead only)") },
        },
      },

      "/api/clock/attendance/daily/me": {
        get: {
          tags: ["Clock"],
          summary: "The caller's own attendance, one row per day",
          description: `Any authenticated user. ${DAILY_ATTENDANCE_RULES}`,
          security: [{ bearerAuth: [] }],
          parameters: DAILY_ATTENDANCE_PARAMS,
          responses: DAILY_ATTENDANCE_RESPONSES,
        },
      },

      "/api/clock/stats": {
        get: {
          tags: ["Clock"],
          summary: "Clocked time totals for a date range",
          description:
            "Any logged-in user. Admin/lead get the sum across all employees (terminated excluded); employee/intern get only their own. " +
            "Counts shifts whose clockDate is within [from, to]. active_minutes is clocked time minus pauses (verified tracker time for closed desktop shifts); " +
            "break_minutes is paused time; total_minutes = active_minutes + break_minutes. Open shifts/pauses count up to now.",
          security: [{ bearerAuth: [] }],
          parameters: [...CLOCK_RANGE_PARAMS, CLOCK_SCOPE_PARAM],
          responses: {
            200: {
              description: "Totals in minutes",
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    properties: {
                      total_minutes: { type: "integer", example: 728 },
                      active_minutes: { type: "integer", example: 600 },
                      break_minutes: { type: "integer", example: 128 },
                      overtime_minutes: {
                        type: "integer",
                        example: 60,
                        description: "Approved overtime with a work date in the range (planned overtime counts once reconciled). Already part of active_minutes.",
                      },
                    },
                  },
                },
              },
            },
            400: ERR('"No params passed. Both from and to (YYYY-MM-DD) are required.", invalid date, or from after to'),
            401: ERR401,
          },
        },
      },

      "/api/clock/chart": {
        get: {
          tags: ["Clock"],
          summary: "Per-day active/break minutes for a date range",
          description:
            "Any logged-in user. Same scoping and time rules as GET /api/clock/stats. One entry per clockDate that has shifts, sorted ascending; " +
            "multiple shifts on one day (and, for admin/lead, all employees) are summed into that day's entry. Days without shifts are omitted.",
          security: [{ bearerAuth: [] }],
          parameters: [...CLOCK_RANGE_PARAMS, CLOCK_SCOPE_PARAM],
          responses: {
            200: {
              description: "Per-day totals in minutes",
              content: {
                "application/json": {
                  schema: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        date: { type: "string", format: "date", example: "2026-11-12" },
                        active_minutes: { type: "integer", example: 300 },
                        break_minutes: { type: "integer", example: 64 },
                      },
                    },
                  },
                },
              },
            },
            400: ERR('"No params passed. Both from and to (YYYY-MM-DD) are required.", invalid date, or from after to'),
            401: ERR401,
          },
        },
      },
    },
  },
  // This spec is entirely hand-written above — no jsdoc comments are scanned,
  // but swagger-jsdoc requires `apis` to be present even when unused.
  apis: [],
};

export default swaggerJsdoc(options);

/** Swagger entry for one PATCH /api/profile/docs/* route. */
function profileDocsPath(summary: string, fields: string[], fileTypes: string) {
  return {
    patch: {
      tags: ["Profile"],
      summary,
      description:
        `Multipart upload for the logged-in employee. ${fileTypes}, max 5 MB each. ` +
        "Every field is optional, but send at least one file. Saved in employee_documents " +
        'with the field name minus "_" as the name (educationCertificate_0 → educationCertificate0). ' +
        "If that name already exists for the employee, only the filename is replaced. Old files are kept in /uploads.",
      security: [{ bearerAuth: [] }],
      requestBody: {
        required: true,
        content: {
          "multipart/form-data": {
            schema: {
              type: "object",
              properties: Object.fromEntries(
                fields.map((f) => [f, { type: "string", format: "binary" }]),
              ),
            },
          },
        },
      },
      responses: {
        200: {
          description: "Saved",
          content: {
            "application/json": {
              schema: {
                type: "object",
                properties: {
                  documents: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        name: { type: "string", example: "idFront" },
                        filename: { type: "string", example: "idFront-1794713986605-124611939.jpeg" },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        400: {
          description: "No file uploaded, wrong file type, file too large, or unexpected field",
          content: {
            "application/json": { schema: { $ref: "#/components/schemas/Error" } },
          },
        },
      },
    },
  };
}

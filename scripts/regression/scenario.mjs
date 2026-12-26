// Sample data and write actions replayed identically against both versions of the app.
// Dates are relative to one "today" shared by both sides, so results never go stale.

export const PASSWORD = 'Regress!on123';
export const USERS = {
  admin: 'admin@gitgi.com',
  lead: 'lead@gitgi.com',
  employee: 'employee@gitgi.com',
  other: 'other@gitgi.com',
};

const DAY = 86_400_000;
const nepalToday = new Date(Date.now() + 345 * 60_000).toISOString().slice(0, 10);
export const day = (n) => new Date(Date.parse(nepalToday) + n * DAY).toISOString().slice(0, 10);
const year = Number(nepalToday.slice(0, 4));
const month = Number(nepalToday.slice(5, 7));

/** Rows that need history or a password and so can't come from the API. */
export function seedSql(passwordHash) {
  const people = [
    [1, 'Asha Admin', USERS.admin, 'admin', 1, 1, null, 'female'],
    [2, 'Laxman Lead', USERS.lead, 'lead', 1, 1, 1, 'male'],
    [3, 'Esha Employee', USERS.employee, 'employee', 1, 2, 2, 'female'],
    [4, 'Om Other', USERS.other, 'employee', 2, 3, 2, 'male'],
    [5, 'Ira Intern', 'intern@gitgi.com', 'intern', 1, 2, 2, 'female'],
  ];
  const sql = [
    `INSERT INTO departments (id, name) VALUES (1,'Engineering'),(2,'HR')`,
    `INSERT INTO designations (id, title, department_id) VALUES (1,'Manager',1),(2,'Developer',1),(3,'HR Officer',2)`,
    ...people.map(([id, name, email, role, dept, desig, mgr, gender]) =>
      `INSERT INTO employees (id,name,email,role,department_id,designation_id,manager_id,gender,password_hash,status,salary,start_date,dob,employee_id,panNo)
       VALUES (${id},'${name}','${email}','${role}',${dept},${desig},${mgr},'${gender}','${passwordHash}','active',${id * 10000},'${year - 1}-03-15','1995-0${id}-10','GITGI-00${id}','10000000${id}')`),
  ];
  sql.push(`INSERT INTO employees (id,name,email,role,status) VALUES (6,'Nia New','nia@gitgi.com','employee','onboarding')`);
  for (let d = 1; d <= 10; d++) {
    for (const id of [2, 3, 4]) {
      // 03:15 UTC = 09:00 in Nepal
      sql.push(`INSERT INTO employee_daily_clock (employee_id, clock_in, clock_out, clock_date) VALUES (${id},'${day(-d)} 03:${10 + id}:00','${day(-d)} 1${id - 1}:15:00','${day(-d)}')`);
      sql.push(`INSERT INTO standups (employee_id, workedOn, completed, inProgress, nextUp, blockers, links, standup_date, created_at) VALUES (${id},'w${d}','c${d}','i${d}','n${d}','none','none','${day(-d)}','${day(-d)} 04:${10 + id}:00')`);
    }
  }
  // More than one default page (20), so a list that gets cut off is noticed.
  for (let d = 1; d <= 22; d++) {
    sql.push(`INSERT INTO overtime_requests (employee_id, work_date, hours, reason, created_at) VALUES (4,'${day(-d)}',1,'r${d}','${day(-d)} 05:00:00')`);
  }
  return sql;
}

const file = (field, name, type, text, fields = {}) => ({ __file: { field, name, type, text }, ...fields });
const lat = { latitude: 27.7172, longitude: 85.324, lat: 27.7172, lng: 85.324 };

export const BOT_STANDUP = { discordName: 'Om Other', workedOn: 'a', completed: 'b', inProgress: 'c', nextUp: 'd' };
export const HIRED = { event: 'candidate_hired', applicationId: 'app-1', threadId: 't-1', candidate: { firstName: 'Hira', lastName: 'Hired', email: 'hired@gitgi.com' }, job: { title: 'Dev', type: 'INTERNSHIP' } };

/** [role, method, path, body, { save: {name: fn(response)}, expect: status, wait: ms before it, headers }]. Functions receive saved values. */
export const STEPS = [
  // company settings
  ['admin', 'PUT', '/company', { name: 'Test Co', email: 'info@gitgi.com', website: 'https://gitgi.com', work_start: '09:00', work_end: '17:00', late_grace_minutes: 10 }],
  ['employee', 'PUT', '/company', { name: 'Nope' }, { expect: 403 }],
  ['admin', 'PUT', '/work-policy', { weekly_off_days: [6], overtime_cap_hours: 40, attendance_threshold_pct: 85 }],
  ['admin', 'POST', '/sign-in-domains', { domain: 'example.com' }],
  ['admin', 'DELETE', '/sign-in-domains/example.com'],
  ['admin', 'POST', '/leave-types', { name: 'Study', accrual: 'yearly', days: 5, carry_over: 'none', carry_over_limit: null, paid: true, applies_to: 'all' }],
  ['admin', 'POST', '/holidays', { name: 'Test Day', holiday_date: day(20), message: 'hi' }],
  ['admin', 'POST', '/calendar-events', { title: 'Lunch', start_datetime: `${day(3)}T06:00:00.000Z`, end_datetime: `${day(3)}T07:00:00.000Z`, start: `${day(3)}T06:00:00.000Z`, end: `${day(3)}T07:00:00.000Z`, event_type: 'in-person', location: 'Office', attendees: [] }],
  ['lead', 'POST', '/events', { title: 'Team day', event_type: 'team_event', event_date: day(5) }],

  // people
  ['admin', 'POST', '/employees', { name: 'New Person', email: 'new@gitgi.com', role: 'employee', department: 'Engineering', designation: 'Developer', employee_type: 'full-time', start_date: day(-30) }],
  ['admin', 'POST', '/employees/bulkAdd', { employeesToAdd: [{ name: 'Bulk One', email: 'bulk1@gitgi.com', status: 'active', department: 'Engineering', designation: 'Developer', employee_type: 'full-time', start_date: day(-3) }] }],
  ['admin', 'PUT', '/employees/6/approve', {}],
  ['nobody', 'POST', '/auth/forgot-password', { email: USERS.other }],
  ['admin', 'PUT', '/employees/4', { name: 'Om Other Renamed' }],
  ['employee', 'PUT', '/employees/4', { name: 'Nope' }, { expect: 403 }],
  ['employee', 'PUT', '/profile', { current_address: 'Kathmandu', nationality: 'Nepali', bank_name: 'Test Bank' }],
  ['employee', 'PUT', '/notifications/preferences', (v) => ({ preferences: v.prefs })],

  // attendance
  ['employee', 'POST', '/clock/in', lat],
  ['employee', 'POST', '/clock/in', lat, { expect: 409 }],
  ['employee', 'POST', '/clock/pause', { reason: 'lunch' }],
  ['employee', 'POST', '/clock/resume', {}],
  ['employee', 'POST', '/clock/out', lat],
  ['lead', 'POST', '/clock/in', lat, { wait: 1100 }], // attendance is sorted by the second
  ['employee', 'POST', '/standups', { employee_id: 3, workedOn: 'a', completed: 'b', inProgress: 'c', nextUp: 'd', blockers: 'none', links: 'none' }],

  // outside services (the bot and n8n are fake servers in compare.mjs)
  ['admin', 'GET', '/google/auth-url'],
  ['nobody', 'POST', '/discord/standup-submit', BOT_STANDUP, { expect: 401 }],
  ['nobody', 'POST', '/discord/standup-submit', BOT_STANDUP, { headers: { 'x-internal-token': 'bot-secret' } }],
  ['nobody', 'POST', '/webhooks/job_portal/receive', HIRED, { expect: 401 }],
  ['nobody', 'POST', '/webhooks/job_portal/receive', HIRED, { headers: { 'x-webhook-secret': 'job-secret' } }],
  ['nobody', 'GET', '/onboard/draft?email=hired@gitgi.com', undefined, { wait: 300 }],
  ['nobody', 'GET', '/webhooks/month-end-report', undefined, { headers: { 'x-webhook-secret': 'month-secret' } }],

  // leave
  ['admin', 'POST', '/leave-balances/adjustments', { employee_id: 3, leave_type: 'sick', days: 5, reason: 'opening' }],
  ['employee', 'POST', '/leaves', { employee_id: 3, leave_type: 'sick', start_date: day(7), end_date: day(8), reason: 'rest' }, { save: { leave: (r) => r.id } }],
  ['employee', 'POST', '/leaves', { employee_id: 3, leave_type: 'sick', start_date: day(27), end_date: day(27), reason: 'later' }, { save: { leave2: (r) => r.id } }],
  ['employee', 'PUT', (v) => `/leaves/${v.leave}/approve`, {}, { expect: 403 }],
  ['admin', 'PUT', (v) => `/leaves/${v.leave}/approve`, {}],
  ['admin', 'PUT', (v) => `/leaves/${v.leave2}/reject`, { reason: 'busy' }],

  // overtime
  ['employee', 'POST', '/overtime', { request_type: 'planned', work_date: day(1), hours: 2, reason: 'release' }, { save: { ot: (r) => r.id } }],
  ['admin', 'PUT', (v) => `/overtime/${v.ot}/approve`, {}],

  // payroll
  ['admin', 'PUT', '/payroll/3/salary', { salary: 45000, pay_frequency: 'monthly' }],
  ['admin', 'PUT', '/payroll/3/tax-profile', { month, year, amount: 45000, tax_amount: 450, tax_perc: 1 }],

  // projects and issues
  ['admin', 'POST', '/projects', { name: 'Apollo', description: 'x', code: 'APO', status: 'active' }, { save: { project: (r) => r.id } }],
  ['admin', 'POST', (v) => `/projects/${v.project}/assignments`, { employee_id: 3 }],
  ['admin', 'POST', (v) => `/projects/${v.project}/modules`, { name: 'Core', description: 'x', start_date: day(0), end_date: day(30), target_date: day(30), expected_end_date: day(30) }, { save: { module: (r) => r.id } }],
  ['admin', 'POST', (v) => `/projects/${v.project}/labels`, { name: 'bug', color: '#ff0000' }],
  ['admin', 'POST', (v) => `/projects/${v.project}/todos`, { title: 'Do it', deadline: day(9) }, { save: { todo: (r) => r.id } }],
  ['employee', 'POST', (v) => `/projects/${v.project}/issues`, { title: 'First', type: 'task', assignee_id: 3 }, { save: { issue: (r) => r.id } }],
  ['employee', 'POST', (v) => `/projects/${v.project}/issues`, { title: 'Second', type: 'bug', priority: 'high' }, { save: { issue2: (r) => r.id } }],
  ['employee', 'PUT', (v) => `/projects/${v.project}/issues/${v.issue}`, { status: 'done' }],
  ['employee', 'POST', (v) => `/projects/${v.project}/issues/${v.issue}/comments`, { body: 'nice' }],
  ['employee', 'POST', (v) => `/projects/${v.project}/issues/${v.issue}/links`, (v) => ({ linked_issue_id: v.issue2, link_type: 'relates_to' })],
  ['employee', 'POST', (v) => `/projects/${v.project}/issues/${v.issue}/attachments`, file('file', 'note.txt', 'text/plain', 'attachment body'), { save: { attachment: (r) => r.id } }],
  ['admin', 'POST', '/servers', { name: 'web-1', environment: 'production', ip_address: '10.0.0.1' }],

  // growth
  ['lead', 'POST', '/goals', { employee_id: 3, title: 'Ship', target_value: 10, due_date: day(40) }, { save: { goal: (r) => r.id } }],
  ['employee', 'PUT', (v) => `/goals/${v.goal}/progress`, { current_value: 4, status: 'in_progress' }],
  ['employee', 'POST', '/feedback', { from_employee_id: 3, to_employee_id: 2, feedback_type: 'praise', visibility: 'public', message: 'thanks' }],
  ['lead', 'POST', '/performance', { employee_id: 3, reviewer_id: 2, review_period: `Q1 ${year}`, overall_rating: 4, category_ratings: { quality: 4 }, strengths: 's' }, { save: { review: (r) => r.id } }],
  ['lead', 'PUT', (v) => `/performance/${v.review}/submit`, {}],
  ['lead', 'POST', '/offboarding', { employee_id: 5, exit_type: 'resignation', last_working_day: day(15), last_working_date: day(15), notice_date: day(0) }, { save: { offboarding: (r) => r.id } }],

  // reports
  ['lead', 'PUT', '/preferences/reports.starred', { value: ['headcount'] }],
  ['lead', 'POST', '/report-requests', { title: 'Asset list', description: 'Laptops per person' }, { save: { reportRequest: (r) => r.id } }],
  ['admin', 'PATCH', (v) => `/report-requests/${v.reportRequest}`, { status: 'planned' }],
  ['admin', 'PUT', '/employees/5', { internship_days: 120, internship_status: 'active' }],

  // files on disk
  ['admin', 'POST', '/documents', file('file', 'handbook.pdf', 'application/pdf', '%PDF-1.4 test', { type: 'file', title: 'Handbook', category: 'policy' }), { save: { document: (r) => r.id } }],
  ['employee', 'POST', '/profile/photo', file('photo', 'me.png', 'image/png', 'photo of me'), { save: { photo: (r) => r.filename } }],
  ['nobody', 'GET', (v) => `/uploads/profile/photo/${v.photo}`],
  ['employee', 'PATCH', '/profile/docs/pan', file('panFront', 'pan.png', 'image/png', 'pan card'), { save: { pan: (r) => r.documents?.[0].filename } }],
  ['nobody', 'GET', (v) => `/uploads/profile/PAN/${v.pan}`, undefined, { expect: 401 }],
  ['employee', 'GET', (v) => `/uploads/profile/PAN/${v.pan}`],
  ['employee', 'POST', '/weekly-reports', file('file', 'week.pdf', 'application/pdf', '%PDF-1.4 week', { employee_id: 3, title: 'Week' }), { save: { weekly: (r) => r.id } }],
  ['employee', 'GET', (v) => `/weekly-reports/${v.weekly}/download`],
  ['employee', 'POST', '/reports', file('file', 'month.pdf', 'application/pdf', '%PDF-1.4 month', { employee_id: 3, title: 'Month', month, year }), { save: { monthly: (r) => r.id } }],
  ['employee', 'GET', (v) => `/reports/${v.monthly}/download`],
  ['admin', 'POST', '/form-layout/template?type=employee', file('file', 'contract.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'contract template')],
  ['nobody', 'GET', '/form-layout/template?type=employee'],

  // inbox (MySQL + MongoDB)
  ['admin', 'POST', '/inbox/categories', { name: 'General', position: 1 }, { save: { category: (r) => r.id } }],
  ['admin', 'POST', '/inbox/channels', (v) => ({ name: 'town-hall', type: 'text', category_id: v.category }), { save: { channel: (r) => r.id } }],
  ['admin', 'POST', '/inbox/channels', (v) => ({ name: 'Standup', type: 'voice', category_id: v.category })],
  ['employee', 'POST', (v) => `/inbox/channels/${v.channel}/messages`, { content: 'hello all' }, { save: { message: (r) => r.id ?? r._id } }],
  ['admin', 'POST', (v) => `/inbox/messages/${v.message}/reactions`, { emoji: '👍' }],
  ['employee', 'PATCH', (v) => `/inbox/messages/${v.message}/pin`, {}, { expect: 403 }],
  ['admin', 'PATCH', (v) => `/inbox/messages/${v.message}/pin`, {}],
  ['admin', 'POST', (v) => `/inbox/messages/${v.message}/save`, {}],
  ['employee', 'POST', '/inbox/dms/2/messages', { content: 'private hello' }],
  ['employee', 'PUT', '/inbox/presence', { status: 'online' }],

  // bad logins must keep failing the same way
  ['nobody', 'POST', '/auth/login', { email: USERS.admin, password: 'wrong' }, { expect: 401 }],
  ['nobody', 'POST', '/auth/login', { email: 'ghost@gitgi.com', password: 'wrong' }, { expect: 401 }],
];

/** Value for each :param in a GET route. Keys are "<route prefix> <param>" or just "<param>". */
export const params = (v) => ({
  '/projects id': v.project, '/projects mid': v.module, '/projects iid': v.issue, '/projects aid': v.attachment,
  '/offboarding id': v.offboarding, '/documents id': v.document, '/inbox partnerId': 2,
  '/calendar-events id': 1, '/employees id': 3, '/onboard type': 'contract', '/webhooks service': 'job_portal',
  id: 1, employeeId: 3, empId: 3, channelId: v.channel, key: 'missing-key', partnerId: 2,
});

/** GETs whose query string changes what they return. */
export const EXTRA_GETS = [
  '/employees?status=all', '/employees?status=inactive',
  '/leaves?page=1&pageSize=5', '/leaves?status=approved', '/overtime?page=1&pageSize=5',
  '/standups?page=1&pageSize=5', `/standups?date=${day(-1)}`, `/standups?start_date=${day(-5)}&end_date=${day(-1)}`,
  `/clock/attendance?startDate=${day(-10)}&endDate=${day(0)}`,
  `/clock/attendance/daily?startDate=${day(-7)}&endDate=${day(0)}`,
  `/clock/attendance/daily/me?startDate=${day(-7)}&endDate=${day(0)}`,
  `/clock/stats?startDate=${day(-7)}&endDate=${day(0)}`, `/clock/chart?startDate=${day(-7)}&endDate=${day(0)}`,
  `/payroll?month=${month}&year=${year}`, `/payroll/taxes?month=${month}&year=${year}`,
  `/holidays?year=${day(20).slice(0, 4)}`, `/analytics/leave-balance?year=${year}`,
  ...['headcount', 'attendance-summary', 'department-breakdown', 'tenure', 'hires-exits', 'appraisal-results', 'goal-status',
    'overtime', 'timesheet', 'intern-duration', 'salary-distribution', 'salary-sheet', 'tax-summary'].map((r) => `/analytics/${r}`),
  '/preferences/reports.starred', '/report-requests',
  '/leave-balances/adjustments?employee_id=3', '/feedback?scope=received', '/feedback?scope=given',
  `/calendar-events?from=${day(0)}&to=${day(30)}`, `/calendar-events?start=${day(0)}&end=${day(30)}`,
];

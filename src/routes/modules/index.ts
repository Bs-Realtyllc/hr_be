import { Router } from 'express';
import authRoutes from './auth.routes';
import employeeRoutes from './employee.routes';
import leaveRoutes from './leave.routes';
import standupRoutes from './standup.routes';
import projectRoutes from './project.routes';
import issueRoutes from './issue.routes';
import cultureEventRoutes from './cultureEvent.routes';
import holidayRoutes from './holiday.routes';
import calendarEventRoutes from './calendarEvent.routes';
import serverRoutes from './server.routes';
import payrollRoutes from './payroll.routes';
import overtimeRoutes from './overtime.routes';
import discordRoutes from './discord.routes';
import webhookRoutes from './webhook.routes';
import emailSettingsRoutes from './emailSettings.routes';
import monthlyReportRoutes from './monthlyReport.routes';
import weeklyReportRoutes from './weeklyReport.routes';
import serviceCredentialRoutes from './serviceCredential.routes';
import googleRoutes from './google.routes';
import dashboardRoutes from './dashboard.routes';
import profileRoutes from './profile.routes';
import goalRoutes from './goal.routes';
import performanceRoutes from './performance.routes';
import feedbackRoutes from './feedback.routes';
import documentRoutes from './document.routes';
import formLayoutRoutes from './formLayout.routes'
import onboardRoutes from './onboard.routes'
import roadmapRoutes from './roadmap.routes'
import clockRoutes from './clock.routes'
import notificationPreferenceRoutes from './notificationPreference.routes'
import inboxRoutes from './inbox.routes'
import offboardingRoutes from './offboarding.routes'
import companySettingsRoutes from './companySettings.routes'
import leaveTypeRoutes from './leaveType.routes';
import leaveBalanceRoutes from './leaveBalance.routes';
import signInDomainRoutes from './signInDomain.routes';
import workPolicyRoutes from './workPolicy.routes';
import departmentRoutes from './department.routes'
import designationRoutes from './designation.routes'
import orgChartRoutes from './orgChart.routes'
import trackerRoutes from './tracker.routes'
import meetingGuestRoutes from './meetingGuest.routes'
import analyticsRoutes from './analytics.routes'
import userPreferenceRoutes from './userPreference.routes'
import reportRequestRoutes from './reportRequest.routes'
import performance360Routes from './performance360.routes'

const modules: Array<{ path: string; router: Router }> = [
  { path: '/auth', router: authRoutes },
  { path: '/employees', router: employeeRoutes },
  { path: '/leaves', router: leaveRoutes },
  { path: '/standups', router: standupRoutes },
  { path: '/projects', router: projectRoutes },
  { path: '/issues', router: issueRoutes },
  { path: '/events', router: cultureEventRoutes },
  { path: '/holidays', router: holidayRoutes },
  { path: '/calendar-events', router: calendarEventRoutes },
  { path: '/servers', router: serverRoutes },
  { path: '/payroll', router: payrollRoutes },
  { path: '/overtime', router: overtimeRoutes },
  { path: '/discord', router: discordRoutes },
  { path: '/webhooks', router: webhookRoutes },
  { path: '/email-settings', router: emailSettingsRoutes },
  { path: '/reports', router: monthlyReportRoutes },
  { path: '/weekly-reports', router: weeklyReportRoutes },
  { path: '/analytics', router: analyticsRoutes },
  { path: '/preferences', router: userPreferenceRoutes },
  { path: '/report-requests', router: reportRequestRoutes },
  { path: '/service-credentials/:employeeId', router: serviceCredentialRoutes },
  { path: '/google', router: googleRoutes },
  { path: '/dashboard', router: dashboardRoutes },
  { path: '/profile', router: profileRoutes },
  { path: '/goals', router: goalRoutes },
  { path: '/performance', router: performanceRoutes },
  { path: '/performance-360', router: performance360Routes },
  { path: '/feedback', router: feedbackRoutes },
  { path: '/documents', router: documentRoutes },
  { path: '/form-layout', router: formLayoutRoutes},
  { path: '/onboard', router: onboardRoutes},
  { path: '/roadmap', router: roadmapRoutes },
  { path: '/clock', router: clockRoutes },
  { path: '/notifications', router: notificationPreferenceRoutes },
  { path: '/inbox',         router: inboxRoutes },
  { path: '/offboarding',   router: offboardingRoutes },
  { path: '/company',      router: companySettingsRoutes },
  { path: '/leave-types',  router: leaveTypeRoutes },
  { path: '/leave-balances', router: leaveBalanceRoutes },
  { path: '/sign-in-domains', router: signInDomainRoutes },
  { path: '/work-policy',  router: workPolicyRoutes },
  { path: '/departments',  router: departmentRoutes },
  { path: '/designations', router: designationRoutes },
  { path: '/org-chart',    router: orgChartRoutes },
  { path: '/tracker',      router: trackerRoutes },
  { path: '/meeting-guest', router: meetingGuestRoutes },
];

const router = Router();
modules.forEach(({ path, router: moduleRouter }) => router.use(path, moduleRouter));

export default router;

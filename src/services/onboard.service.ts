import * as onboardRepo from "../repositories/onboard.repository";
import AppError from "../pkg/AppError";
import { welcomeSite } from "../config/urls";
import { uploadPath } from "../pkg/uploads";
import path from "path";
import fs from "fs";
import * as employeeRepo from "../repositories/employee.repository";
import * as leaveBalanceRepo from "../repositories/leaveBalance.repository";
import { useCompanyOfDomain } from "./companySignIn.service";
import { assertCanAddWithRole } from "./employee.service";
import * as notificationPreferenceService from "./notificationPreference.service";
import nodemailer from "nodemailer";
import { OnboardFilenames } from "../repositories/onboard.repository";

//send email after successful approve
export async function sendApproveMail(name: string, to: string, role: string) {
  const { loginUrl } = welcomeSite();
  const transporter = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT) || 587,
    secure: process.env.MAIL_SECURE === "true",
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
  });

  await transporter.sendMail({
    from: process.env.MAIL_FROM || process.env.MAIL_USER,
    to,
    subject: "HR Platform — Onboarding successful",
    html: `
      <p>Hi ${name},</p>
      <p>Your onboarding profile for role ${role} has been accepted!</p>
      <p>Please log in via <a href="${loginUrl}" style="color:#4f46e5;font-weight:bold">${loginUrl}</a> and click <strong>"Forgot password"</strong> to get the reset link sent to your registered email address.</p>
      <p>If you have any questions, feel free to contact the HR department.</p>
      <p style="color:#888;font-size:12px">HR Platform</p>
    `,
  });
}

export async function get(type: "intern" | "employee" | "all") {
  return onboardRepo.getOnboardProfile(type);
}

export async function getDraft(email: string) {
  return onboardRepo.getDraftByEmail(email);
}

const CANDIDATE_ROLES = ["intern", "employee"];

export async function create(
  data: string | Record<string, any>,
  filenames: OnboardFilenames,
) {
  const raw = typeof data === "string" ? data : data.payload;
  let parsedData: any;
  try {
    parsedData = typeof raw === "string" ? JSON.parse(raw) : raw;
  } catch {
    throw new AppError("payload must be valid JSON.", 400);
  }
  if (!parsedData || typeof parsedData !== "object") {
    throw new AppError("payload is required.", 400);
  }
  // This form is public, so the role is whatever the browser sent. Candidates
  // can only onboard as intern or employee; admin access goes through
  // request-access and needs an admin to approve it.
  if (!CANDIDATE_ROLES.includes(parsedData.role)) {
    throw new AppError(`role must be one of: ${CANDIDATE_ROLES.join(", ")}.`, 400);
  }
  return onboardRepo.saveOnboardProfile(parsedData, filenames);
}

export async function approve(onboardId: number, actorRole: string | null = null) {
  // Approving creates the employee with the profile's role, so a lead approving
  // an admin access request would create an admin. Same rule as adding one directly.
  const profile = await onboardRepo.getOnboardProfileById(onboardId);
  if (!profile) throw new AppError("Onboarding profile not found.", 404);
  assertCanAddWithRole(profile.role, actorRole);

  const employee = await onboardRepo.approveOnboardProfile(onboardId);
  // console.log(employee);
  if (!process.env.MAIL_HOST) {
    console.info(
      `[auth] MAIL_HOST not set — Failed to send notification mail to ${employee.email}`,
    );
  } else if (await notificationPreferenceService.isEnabled(employee.id, 'onboarding_updated')) {
    try {
      await sendApproveMail(employee.name, employee.email, employee.role);
    } catch (mailErr: any) {
      console.error("[auth] Failed to send reset email:", mailErr.message);
    }
  }

  const year = new Date().getFullYear();
  await leaveBalanceRepo.seed(employee.id, year);
  return employee;
}

export async function deactivateOnboardProfile(id: number) {
  return onboardRepo.deactivateOnboardProfile(id);
}


/**
 * Resolves an uploaded file for the viewer. `type` is the upload field name,
 * e.g. "idFront", "educationCertificate_0", "experienceLetter_1" or "otherDocument_2".
 */
export async function getContractFilePath(id: number, type: string) {
  const files = await onboardRepo.getOnboardFiles(id);
  if (!files) throw new AppError("File not found.", 404);

  const map = [
    { name: "passportPhoto", filename: files.photoPath, directory: uploadPath("profile/photo") },
    { name: "idFront", filename: files.idFrontPath, directory: uploadPath("profile/id") },
    { name: "idBack", filename: files.idBackPath, directory: uploadPath("profile/id") },
    { name: "panFront", filename: files.panFrontPath, directory: uploadPath("profile/PAN") },
    { name: "panBack", filename: files.panBackPath, directory: uploadPath("profile/PAN") },
    { name: "additionalDocument", filename: files.additionalDocumentPath, directory: uploadPath("profile/additional") },
    { name: "contract", filename: files.contractPath, directory: uploadPath("nda") },
    ...(files.otherDocumentPaths ?? []).map((filename, i) => ({
      name: `otherDocument_${i}`,
      filename,
      directory: uploadPath("profile/other"),
    })),
    ...(files.educationInfo ?? []).map((entry, i) => ({
      name: `educationCertificate_${i}`,
      filename: entry?.certificate,
      directory: uploadPath("profile/certificate"),
    })),
    ...(files.previousExperienceInfo ?? []).map((entry, i) => ({
      name: `experienceLetter_${i}`,
      filename: entry?.experience_letter,
      directory: uploadPath("profile/experience"),
    })),
  ];
  const fileType = map.find((m) => m.name === type);

  if (!fileType?.filename) {
    throw new AppError("File not found.", 404);
  }

  const filePath = path.join(fileType.directory, fileType.filename);

  if (!fs.existsSync(filePath)) {
    throw new AppError("File is missing.", 404);
  }

  return { filePath, filename: fileType.filename };
}

export async function onboardAdmin(name: string, email:string, role: string, g:string) {
  await useCompanyOfDomain(email);
  const id = await onboardRepo.addAdmin(name, email, role,g);
  return { id };
}

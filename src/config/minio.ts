import { Client } from 'minio';

export const minioClient = new Client({
  endPoint:  process.env.MINIO_ENDPOINT || 'localhost',
  port:      parseInt(process.env.MINIO_PORT || '9100'),
  useSSL:    process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'hr-platform',
  secretKey: process.env.MINIO_SECRET_KEY || 'hr-platform-secret-2024',
});

export const AUDIO_BUCKET = process.env.MINIO_AUDIO_BUCKET || 'inbox-audio';

export async function ensureAudioBucket() {
  const exists = await minioClient.bucketExists(AUDIO_BUCKET);
  if (!exists) await minioClient.makeBucket(AUDIO_BUCKET, 'us-east-1');
}

export const TRACKER_BUCKET = process.env.MINIO_TRACKER_BUCKET || 'tracker-screenshots';

export async function ensureTrackerBucket() {
  const exists = await minioClient.bucketExists(TRACKER_BUCKET);
  if (!exists) await minioClient.makeBucket(TRACKER_BUCKET, 'us-east-1');
}

export const ISSUE_ATTACHMENTS_BUCKET = process.env.MINIO_ISSUE_ATTACHMENTS_BUCKET || 'issue-attachments';

export async function ensureIssueAttachmentsBucket() {
  const exists = await minioClient.bucketExists(ISSUE_ATTACHMENTS_BUCKET);
  if (!exists) await minioClient.makeBucket(ISSUE_ATTACHMENTS_BUCKET, 'us-east-1');
}

export const INBOX_ATTACHMENTS_BUCKET = process.env.MINIO_INBOX_ATTACHMENTS_BUCKET || 'inbox-attachments';

export async function ensureInboxAttachmentsBucket() {
  const exists = await minioClient.bucketExists(INBOX_ATTACHMENTS_BUCKET);
  if (!exists) await minioClient.makeBucket(INBOX_ATTACHMENTS_BUCKET, 'us-east-1');
}

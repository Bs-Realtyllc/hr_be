import { Schema, model, Document } from 'mongoose';

/** Same shape as ChannelMessage's attachment sub-document — see channelMessage.ts. */
interface IAttachment {
  objectKey: string;
  fileName:  string;
  mimeType:  string;
  fileSize:  number;
}

export interface IDmMessage extends Document {
  fromEmployeeId: number;
  toEmployeeId:   number;
  content:        string;
  authorName:     string;
  attachments:    IAttachment[];
  isEdited:       boolean;
  isDeleted:      boolean;
  deletedAt:      Date | null;
  isRead:         boolean;
  readAt:         Date | null;
  createdAt:      Date;
  updatedAt:      Date;
}

const attachmentSchema = new Schema<IAttachment>(
  {
    objectKey: { type: String, required: true },
    fileName:  { type: String, required: true },
    mimeType:  { type: String, required: true },
    fileSize:  { type: Number, required: true },
  },
  { _id: false },
);

const dmMessageSchema = new Schema<IDmMessage>(
  {
    fromEmployeeId: { type: Number, required: true, index: true },
    toEmployeeId:   { type: Number, required: true, index: true },
    // Not required at the schema level — an attachment-only message has no
    // caption. Plain text sends are already guarded against empty content
    // in inbox.service.ts before they ever reach here.
    content:        { type: String, default: '' },
    authorName:     { type: String, required: true },
    attachments:    { type: [attachmentSchema], default: [] },
    isEdited:       { type: Boolean, default: false },
    isDeleted:      { type: Boolean, default: false },
    deletedAt:      { type: Date,    default: null },
    isRead:         { type: Boolean, default: false },
    readAt:         { type: Date,    default: null },
  },
  { timestamps: true },
);

dmMessageSchema.index({ fromEmployeeId: 1, toEmployeeId: 1, createdAt: 1 });

export const DmMessage = model<IDmMessage>('DmMessage', dmMessageSchema);

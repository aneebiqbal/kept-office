export type ClientTechnicalLevel = "non-technical" | "moderate" | "technical";
export type ClientCommunicationTone =
  | "professional"
  | "friendly"
  | "formal"
  | "conversational"
  | "direct";
export type ClientPreferredDetail = "concise" | "balanced" | "detailed";

export interface Client {
  id: string;
  orgId: string;
  name: string;
  contactName: string;
  email: string | null;
  technicalLevel: ClientTechnicalLevel;
  communicationTone: ClientCommunicationTone;
  preferredDetail: ClientPreferredDetail;
  preferredLanguage: string;
  terminologyNotes: string | null;
  communicationNotes: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewClient {
  orgId: string;
  name: string;
  contactName: string;
  email?: string | null;
  technicalLevel?: ClientTechnicalLevel;
  communicationTone?: ClientCommunicationTone;
  preferredDetail?: ClientPreferredDetail;
  preferredLanguage?: string;
  terminologyNotes?: string | null;
  communicationNotes?: string | null;
  notes?: string | null;
}

/** Subset an employee can edit from the communication preferences UI. */
export type ClientCommunicationProfilePatch = Partial<
  Pick<
    Client,
    | "technicalLevel"
    | "communicationTone"
    | "preferredDetail"
    | "preferredLanguage"
    | "terminologyNotes"
    | "communicationNotes"
  >
>;

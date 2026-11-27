/** The API contract, as returned by the backend's views. */

export type RequestStatus = 'OPEN' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'COMPLETED';
export type ReturnReason = 'DAMAGED' | 'WRONG_ITEM' | 'SIZE_ISSUE' | 'NOT_AS_DESCRIBED' | 'CHANGED_MIND';
export type Resolution = 'REFUND' | 'REPLACEMENT' | 'STORE_CREDIT';

export interface ReturnRequestSummary {
  reference: string;
  status: RequestStatus;
  reason: ReturnReason;
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  orderNumber: string;
  itemSku: string;
  itemName: string;
  quantity: number;
  resolution: Resolution | null;
  refundAmount: string | null;
  decisionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AllowedActions {
  transitions: RequestStatus[];
  canEdit: boolean;
  canRemove: boolean;
  canAddNote: boolean;
  canAddPhotos: boolean;
}

export interface RequestNote {
  id: number;
  body: string;
  author: string | null;
  createdAt: string;
}

export interface HistoryEntry {
  id: number;
  type: 'CREATED' | 'DETAILS_CORRECTED' | 'STATUS_CHANGED' | 'REMOVED';
  fromStatus: RequestStatus | null;
  toStatus: RequestStatus | null;
  changes: Record<string, { from: unknown; to: unknown }> | null;
  actor: { kind: 'HUMAN' | 'AI'; name: string | null };
  createdAt: string;
}

export interface RequestPhoto {
  id: number;
  url: string;
  contentType: string;
  sizeBytes: number;
  originalName: string | null;
  source: 'AGENT' | 'CUSTOMER';
  uploadedBy: string | null;
  camera: {
    hasCameraData: boolean;
    make: string | null;
    model: string | null;
    takenAt: string | null;
    software: string | null;
    signals: string[];
  };
  createdAt: string;
}

export interface ReturnRequestDetail extends ReturnRequestSummary {
  allowedActions: AllowedActions;
  notes: RequestNote[];
  photos: RequestPhoto[];
  history: HistoryEntry[];
  trackingToken: string;
  latestAiReview: AiReview | null;
  feedback: { rating: number; comment: string | null; createdAt: string } | null;
}

export interface AiReview {
  id: number;
  model: string;
  requestedBy: string | null;
  createdAt: string;
  recommendation: 'APPROVE' | 'REJECT' | 'NEED_MORE_INFO';
  confidence: 'low' | 'medium' | 'high';
  summary: string;
  suggestedResolution: Resolution | null;
  suggestedRefundAmount: string | null;
  customerMessage: string;
  photoAssessments: Array<{
    photoId: number;
    showsClaimedProblem: 'yes' | 'no' | 'unclear';
    description: string;
    manipulationRisk: 'low' | 'medium' | 'high';
    manipulationSignals: string[];
  }>;
  missingInformation: string[];
  /** False when the model could not look at the photos (e.g. a text-only model). */
  photosAnalysed?: boolean;
}

export interface ListMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

/** Editable details: the body of POST /return-requests and PATCH /return-requests/:reference. */
export interface RequestDetailsInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string | null;
  orderNumber: string;
  itemSku: string;
  itemName: string;
  quantity: number;
  reason: ReturnReason;
}

export interface TransitionInput {
  to: RequestStatus;
  resolution?: Resolution;
  refundAmount?: string;
  decisionReason?: string;
}

export interface ListFilters {
  q: string;
  status: RequestStatus[];
  reason: ReturnReason | '';
  sort: 'createdAt' | 'updatedAt' | 'reference' | 'customerName' | 'status';
  order: 'asc' | 'desc';
  page: number;
  pageSize: number;
}

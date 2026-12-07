export interface PendingClient {
  name: string;
  acres: number;
  expectedAmount: number;
}

export interface YearSummary {
  year: number;
  totalAcres: number;
  receivedAmount: number;
  expectedAmount: number;
  // pendingAmount: number;
  pendingClients: PendingClient[];
  totalClients: number;
}

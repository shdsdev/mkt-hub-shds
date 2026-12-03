export type GenerationProgress = {
  jobId: string;
  total: number;
  completed: number;
  failed: number;
  settled: number;
  done: boolean;
  items: Array<{
    id: string;
    name: string;
    product: string;
    status: string;
    error: string | null;
    downloadUrl: string | null;
  }>;
};

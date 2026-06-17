export interface AutomationTask {
  id: string;
  type: 'search' | 'scrape' | 'custom';

  target: {
    url: string;
    loginUrl?: string;
    dashboardUrl?: string;
    searchUrl?: string;
    timeout?: number;
  };

  credentials: {
    username: string;
    password: string;
  };

  params: {
    patientId?: string;
    dob?: string;
    treatmentCode?: string;
    formFields?: Record<string, string>;
    navigationPath?: string[];
    extractionRules?: {
      fields: Array<{
        name: string;
        selector: string;
        transform?: 'text' | 'html' | 'attribute' | 'json';
        attribute?: string;
      }>;
    };
  };

  execution: {
    priority?: number;
    maxRetries?: number;
    timeout?: number;
    headless?: boolean;
    useProxy?: boolean;
    proxyUrl?: string;
  };

  metadata: {
    submittedAt: string;
    submittedBy?: string;
    tags?: string[];
  };
}

export interface TaskResult {
  taskId: string;
  status: 'success' | 'failed' | 'partial';
  data?: any;
  error?: string;
  metadata: {
    startedAt: string;
    completedAt: string;
    duration: number;
    attempts: number;
    target: string;
  };
}

export interface TelemetryData {
  taskId: string;
  error: string;
  timestamp: string;
  screenshot?: string; // base64
  html?: string;
  stackTrace?: string;
  browserInfo?: {
    userAgent: string;
    viewport: string;
  };
}

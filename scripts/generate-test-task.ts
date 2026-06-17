import { AutomationTask } from '../src/types/index.js';

export function generateTestTask(overrides?: Partial<AutomationTask>): AutomationTask {
  const now = Date.now();

  return {
    id: `task_${now}_${Math.random().toString(36).slice(2, 7)}`,
    type: 'search',

    target: {
      url: 'https://example-portal.com',
      loginUrl: 'https://example-portal.com/login',
      dashboardUrl: 'https://example-portal.com/dashboard',
      searchUrl: 'https://example-portal.com/patients/search',
      timeout: 60000,
    },

    credentials: {
      username: 'testuser@example.com',
      password: 'TestPass123!',
    },

    params: {
      patientId: `P-${String(Math.floor(10000 + Math.random() * 90000))}`,
      dob: `${1980 + Math.floor(Math.random() * 20)}-${String(1 + Math.floor(Math.random() * 12)).padStart(2, '0')}-${String(1 + Math.floor(Math.random() * 28)).padStart(2, '0')}`,
      treatmentCode: `TC-${String(100 + Math.floor(Math.random() * 900))}`,
      formFields: {
        'Patient Type': ['Outpatient', 'Inpatient', 'Emergency'][Math.floor(Math.random() * 3)],
        Department: ['Cardiology', 'Neurology', 'Oncology', 'Pediatrics'][
          Math.floor(Math.random() * 4)
        ],
        Priority: ['Low', 'Medium', 'High'][Math.floor(Math.random() * 3)],
      },
      navigationPath: ['Patients', 'Advanced Search', 'Medical Records'],
      extractionRules: {
        fields: [
          { name: 'patientName', selector: '.patient-name', transform: 'text' },
          { name: 'patientId', selector: '.patient-id', transform: 'text' },
          { name: 'dob', selector: '.patient-dob', transform: 'text' },
          {
            name: 'treatmentHistory',
            selector: '.treatment-history',
            transform: 'html',
          },
          { name: 'records', selector: '.record-item', transform: 'text' },
        ],
      },
    },

    execution: {
      priority: Math.floor(1 + Math.random() * 5),
      maxRetries: 3,
      timeout: 60000,
      headless: true,
      useProxy: false,
      proxyUrl: undefined,
    },

    metadata: {
      submittedAt: new Date().toISOString(),
      submittedBy: 'test-generator',
      tags: ['test', 'automation', 'generated'],
    },

    ...overrides,
  };
}

export function generateMultipleTestTasks(count: number = 5): AutomationTask[] {
  const tasks: AutomationTask[] = [];
  for (let i = 0; i < count; i++) {
    tasks.push(
      generateTestTask({
        id: `task_${Date.now()}_${String(i + 1).padStart(3, '0')}`,
        metadata: {
          submittedAt: new Date().toISOString(),
          submittedBy: 'test-generator',
          tags: ['test', `batch-${Date.now()}`, `index-${i + 1}`],
        },
      })
    );
  }
  return tasks;
}

// Specific test scenarios
export const testScenarios = {
  // Scenario 1: Healthcare portal with patient search
  healthcareSearch: (): AutomationTask =>
    generateTestTask({
      type: 'search',
      target: {
        url: 'https://www.babatelehealth.com',
        loginUrl: 'https://www.babatelehealth.com/login',
        searchUrl: 'https://www.babatelehealth.com/search',
      },
      params: {
        patientId: 'P-12345',
        dob: '1985-03-15',
        treatmentCode: 'TC-789',
        formFields: {
          'Patient Type': 'Outpatient',
          Department: 'Cardiology',
          Priority: 'High',
        },
        navigationPath: ['Patients', 'Advanced Search'],
      },
      metadata: {
        submittedAt: new Date().toISOString(),
        submittedBy: 'test-scenario',
        tags: ['scenario', 'healthcare', 'patient-search'],
      },
    }),

  // Scenario 2: E-commerce product search
  ecommerceSearch: (): AutomationTask =>
    generateTestTask({
      type: 'search',
      target: {
        url: 'https://shop.example.com',
        loginUrl: 'https://shop.example.com/account/login',
        dashboardUrl: 'https://shop.example.com/account',
        searchUrl: 'https://shop.example.com/catalog/search',
      },
      params: {
        patientId: undefined,
        dob: undefined,
        treatmentCode: undefined,
        formFields: {
          Category: 'Electronics',
          Brand: 'Samsung',
          'Price Range': '500-1000',
          Condition: 'New',
        },
        navigationPath: ['Products', 'Advanced Search'],
        extractionRules: {
          fields: [
            {
              name: 'productName',
              selector: '.product-title',
              transform: 'text',
            },
            {
              name: 'productPrice',
              selector: '.product-price',
              transform: 'text',
            },
            {
              name: 'productDescription',
              selector: '.product-description',
              transform: 'text',
            },
          ],
        },
      },
      metadata: {
        submittedAt: new Date().toISOString(),
        submittedBy: 'test-scenario',
        tags: ['scenario', 'ecommerce', 'product-search'],
      },
    }),

  // Scenario 3: Government portal with case search
  governmentSearch: (): AutomationTask =>
    generateTestTask({
      type: 'search',
      target: {
        url: 'https://gov-portal.example.gov',
        loginUrl: 'https://gov-portal.example.gov/auth',
        dashboardUrl: 'https://gov-portal.example.gov/dashboard',
        searchUrl: 'https://gov-portal.example.gov/services/search',
      },
      params: {
        patientId: undefined,
        dob: undefined,
        treatmentCode: undefined,
        formFields: {
          'Case Number': `CASE-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          'Date Range': '01/01/2024 - 12/31/2024',
          Status: 'Active',
          Department: 'Justice',
        },
        navigationPath: ['Services', 'Online Services', 'Case Search'],
        extractionRules: {
          fields: [
            { name: 'caseStatus', selector: '.case-status', transform: 'text' },
            {
              name: 'caseDetails',
              selector: '.case-details',
              transform: 'html',
            },
            {
              name: 'caseDocuments',
              selector: '.document-list',
              transform: 'text',
            },
          ],
        },
      },
      metadata: {
        submittedAt: new Date().toISOString(),
        submittedBy: 'test-scenario',
        tags: ['scenario', 'government', 'case-search'],
      },
    }),

  // Scenario 4: Custom portal with full configuration
  customPortal: (): AutomationTask =>
    generateTestTask({
      type: 'custom',
      target: {
        url: 'https://custom-system.example.com',
        timeout: 120000,
      },
      params: {
        navigationPath: ['Data', 'Import', 'Advanced'],
        formFields: {
          'File Name': `data_import_${Date.now()}.csv`,
          Format: 'CSV',
          Delimiter: ',',
          Encoding: 'UTF-8',
        },
        extractionRules: {
          fields: [
            {
              name: 'importStatus',
              selector: '#import-status',
              transform: 'text',
            },
            {
              name: 'recordsProcessed',
              selector: '#records-count',
              transform: 'text',
            },
            { name: 'errors', selector: '.error-list', transform: 'html' },
          ],
        },
      },
      execution: {
        priority: 8,
        maxRetries: 5,
        timeout: 120000,
        headless: false,
        useProxy: true,
        proxyUrl: 'http://proxy.example.com:8080',
      },
      metadata: {
        submittedAt: new Date().toISOString(),
        submittedBy: 'test-scenario',
        tags: ['scenario', 'custom', 'data-import'],
      },
    }),

  // Scenario 5: Error handling test (missing fields)
  errorHandling: (): AutomationTask =>
    generateTestTask({
      id: `task_error_${Date.now()}`,
      target: {
        url: 'https://nonexistent-portal.example.com',
      },
      params: {
        patientId: undefined,
        dob: undefined,
        treatmentCode: undefined,
        formFields: {
          'Invalid Field': 'Some Value',
        },
      },
      execution: {
        maxRetries: 1,
        timeout: 5000,
        headless: true,
      },
      metadata: {
        submittedAt: new Date().toISOString(),
        submittedBy: 'test-scenario',
        tags: ['test', 'error-handling'],
      },
    }),
};

// Export all test data
export default {
  generateTestTask,
  generateMultipleTestTasks,
  testScenarios,
};

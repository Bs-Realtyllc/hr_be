import { OpenApiGeneratorV3 } from '@asteasolutions/zod-to-openapi';
import { registry } from './registry';

type OpenApiDocument = ReturnType<OpenApiGeneratorV3['generateDocument']>;

export function generateOpenApiDocument(): OpenApiDocument {
  const generator = new OpenApiGeneratorV3(registry.definitions);

  return generator.generateDocument({
    openapi: '3.0.0',
    info: {
      title: 'HR Platform API',
      version: '1.0.0',
      description:
        'Internal HR management platform — auth, employees, leaves, standups, projects, servers, payroll, profile, reports, and integrations (Google Calendar, Discord, generic webhooks).',
    },
    servers: [{ url: 'http://localhost:6002', description: 'Local development' }],
  });
}

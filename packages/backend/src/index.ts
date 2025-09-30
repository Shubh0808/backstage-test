/*
 * Backstage backend entry (new backend system)
 */
import { createBackend } from '@backstage/backend-defaults';
import { createBackendModule, coreServices } from '@backstage/backend-plugin-api';
import { scaffolderActionsExtensionPoint } from '@backstage/plugin-scaffolder-node/alpha';
import { createTemplateAction } from '@backstage/plugin-scaffolder-node';

import fs from 'fs';
import path from 'path';
import fse from 'fs-extra';

const backend = createBackend();

// Core plugins
backend.add(import('@backstage/plugin-app-backend'));
backend.add(import('@backstage/plugin-proxy-backend'));

// Scaffolder plugin (keep built-ins like fetch:template and publish:github)
backend.add(import('@backstage/plugin-scaffolder-backend'));

// Scaffolder action modules
backend.add(import('@backstage/plugin-scaffolder-backend-module-github'));
backend.add(import('@backstage/plugin-scaffolder-backend-module-notifications'));

// TechDocs
backend.add(import('@backstage/plugin-techdocs-backend'));

// Auth (guest provider)
backend.add(import('@backstage/plugin-auth-backend'));
backend.add(import('@backstage/plugin-auth-backend-module-guest-provider'));

// Catalog and modules
backend.add(import('@backstage/plugin-catalog-backend'));
backend.add(import('@backstage/plugin-catalog-backend-module-scaffolder-entity-model'));
backend.add(import('@backstage/plugin-catalog-backend-module-logs'));

// Permission
backend.add(import('@backstage/plugin-permission-backend'));
backend.add(import('@backstage/plugin-permission-backend-module-allow-all-policy'));

// Search and modules
backend.add(import('@backstage/plugin-search-backend'));
backend.add(import('@backstage/plugin-search-backend-module-pg'));
backend.add(import('@backstage/plugin-search-backend-module-catalog'));
backend.add(import('@backstage/plugin-search-backend-module-techdocs'));

// Kubernetes
backend.add(import('@backstage/plugin-kubernetes-backend'));

// Notifications and Signals
backend.add(import('@backstage/plugin-notifications-backend'));
backend.add(import('@backstage/plugin-signals-backend'));

// Jenkins backend (UI/data plugin)
backend.add(import('@backstage/plugin-jenkins-backend'));

// Azure DevOps backend (new addition)
backend.add(import('@backstage/plugin-azure-devops-backend'));

/**
 * Scaffolder custom extensions module:
 * - util:uuid (generate UUID)
 * - jenkins:job:create (create a Jenkins job via REST using crumb + basic auth)
 */
const scaffolderCustomExtensions = createBackendModule({
  pluginId: 'scaffolder',
  moduleId: 'custom-extensions',
  register(env) {
    env.registerInit({
      deps: {
        scaffolder: scaffolderActionsExtensionPoint,
        logger: coreServices.logger,
        config: coreServices.rootConfig,
      },
      async init({ scaffolder, logger, config }) {
        // util:uuid action
        const utilUuid = createTemplateAction({
          id: 'util:uuid',
          description: 'Generate a UUID and expose it as output.uuid',
          schema: {
            input: { type: 'object', properties: {} },
            output: { type: 'object', properties: { uuid: { type: 'string' } } },
          },
          async handler(ctx) {
            const uuid = (await import('node:crypto')).randomUUID();
            ctx.output('uuid', uuid);
            logger.info(`Generated UUID: ${uuid}`);
          },
        });

        // Jenkins config from app-config.yaml (top-level jenkins keys)
        const baseUrl = config.getString('jenkins.baseUrl');
        const username = config.getString('jenkins.username');
        const apiKey = config.getString('jenkins.apiKey');

        // jenkins:job:create action
        const jenkinsJobCreate = createTemplateAction({
          id: 'jenkins:job:create',
          description: 'Create a Jenkins job by POSTing config.xml to Jenkins',
          schema: {
            input: {
              type: 'object',
              required: ['jobName', 'configXml'],
              properties: {
                jobName: { type: 'string', title: 'Job Name' },
                configXml: { type: 'string', title: 'Jenkins job config.xml' },
                folder: { type: 'string', title: 'Optional parent folder' },
              },
            },
          },
          async handler(ctx) {
            const axios = (await import('axios')).default;
            const authHeader =
              'Basic ' + Buffer.from(`${username}:${apiKey}`).toString('base64');

            // Get CSRF crumb
            const crumbRes = await axios.get(`${baseUrl}/crumbIssuer/api/json`, {
              headers: { Authorization: authHeader },
              validateStatus: () => true,
            });
            if (crumbRes.status >= 400) {
              throw new Error(
                `Failed to get Jenkins crumb: ${crumbRes.status} ${crumbRes.statusText}`,
              );
            }
            const crumbField = crumbRes.data.crumbRequestField;
            const crumb = crumbRes.data.crumb;

            // Compute createItem URL (optionally under a folder)
            const createUrl = ctx.input.folder
              ? `${baseUrl}/job/${encodeURIComponent(
                  ctx.input.folder,
                )}/createItem?name=${encodeURIComponent(ctx.input.jobName)}`
              : `${baseUrl}/createItem?name=${encodeURIComponent(
                  ctx.input.jobName,
                )}`;

            // Create job via REST
            const res = await axios.post(createUrl, ctx.input.configXml, {
              headers: {
                Authorization: authHeader,
                [crumbField]: crumb,
                'Content-Type': 'application/xml',
              },
              validateStatus: () => true,
            });

            if (res.status >= 400) {
              throw new Error(
                `Failed to create Jenkins job: ${res.status} ${res.statusText}`,
              );
            }

            logger.info(
              `Created Jenkins job ${ctx.input.folder ? ctx.input.folder + '/' : ''}${ctx.input.jobName}`,
            );
          },
        });

        scaffolder.addActions(utilUuid, jenkinsJobCreate);
      },
    });
  },
});

backend.add(scaffolderCustomExtensions);

backend.start();

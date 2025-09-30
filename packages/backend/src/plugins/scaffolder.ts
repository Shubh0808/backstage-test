import {
  createRouter,
  createTemplateAction,
  createBuiltinActions,
} from '@backstage/plugin-scaffolder-backend';
import { PluginEnvironment } from '../types';
import fs from 'fs';
import path from 'path';
import fse from 'fs-extra';
import { createJenkinsActions } from '@backstage/plugin-jenkins-backend';

export default async function createPlugin(env: PluginEnvironment) {
  // Collect all actions (builtin + custom)
  const actions = [
    ...createBuiltinActions({
      integrations: env.integrations,
      config: env.config,
    }),

    // Add Jenkins backend actions
    ...createJenkinsActions({
      config: env.config,
      logger: env.logger,
    }),

    // Custom DevOps template action
    createTemplateAction({
      id: 'devops-auto-template-action',
      description: 'Custom action for DevOps automation templates',
      schema: {
        input: {
          type: 'object',
          required: ['projectName', 'dockerImage', 'monitoring'],
          properties: {
            projectName: {
              type: 'string',
              title: 'Project Name',
              description: 'The name of the new project',
            },
            dockerImage: {
              type: 'string',
              title: 'Docker Image Name',
              description: 'The Docker image name for the project',
            },
            monitoring: {
              type: 'boolean',
              title: 'Enable Prometheus',
              description: 'Whether to enable Prometheus monitoring',
            },
          },
        },
      },
      async handler(ctx) {
        const outputPath = path.join(ctx.workspacePath, ctx.input.projectName);
        const templateFolder = path.join(
          __dirname,
          '..',
          '..',
          'templates',
          'devops-auto-template',
        );

        if (!fs.existsSync(outputPath)) {
          fs.mkdirSync(outputPath, { recursive: true });
        }

        fse.copySync(templateFolder, outputPath, { overwrite: true });

        if (!ctx.input.monitoring) {
          const prometheusPath = path.join(outputPath, 'prometheus');
          if (fs.existsSync(prometheusPath)) {
            fs.rmSync(prometheusPath, { recursive: true, force: true });
            ctx.logger.info(
              'Prometheus folder skipped as monitoring is disabled.',
            );
          }
        }

        ctx.logger.info(
          `DevOps template copied successfully to: ${outputPath}`,
        );
      },
    }),
  ];

  const router = await createRouter({
    logger: env.logger,
    config: env.config,
    database: env.database,
    reader: env.reader,
    actions,
  });

  return router;
}

import { catalogPlugin } from '@backstage/plugin-catalog';
import { scaffolderPlugin } from '@backstage/plugin-scaffolder';
import { techdocsPlugin } from '@backstage/plugin-techdocs';
import { jenkinsPlugin } from '@backstage/plugin-jenkins';

// Export all plugins
export const plugins = [
  catalogPlugin,
  scaffolderPlugin,
  techdocsPlugin,
  jenkinsPlugin,
];

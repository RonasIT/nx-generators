import * as path from 'node:path';
import { generateFiles, GeneratorCallback, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';

export async function runI18nNextGenerator(
  tree: Tree,
  options: { name: string; directory: string },
): Promise<GeneratorCallback> {
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  const install = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'utils',
    name: 'i18n',
    withComponent: false,
  });

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, {});

  return install;
}

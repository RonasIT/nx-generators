import * as path from 'node:path';
import { generateFiles, GeneratorCallback, runTasksInSerial, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies } from '../../dependencies';
import { BaseGeneratorType } from '../../enums';
import { addRootAndAppDependencies, createInstallPackagesTask, getImportPathPrefix } from '../../utils';

export async function runApiClientGenerator(
  tree: Tree,
  options: { name: string; directory: string; type: BaseGeneratorType },
): Promise<GeneratorCallback> {
  const appRoot = `apps/${options.directory}`;
  const libRoot = `libs/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;

  // Generate shared libs
  const install = await reactLibGenerator(tree, {
    skipFormat: true,
    app: options.directory,
    scope: 'shared',
    type: 'data-access',
    name: 'api-client',
  });

  generateFiles(tree, path.join(__dirname, 'lib-files'), libRoot, {
    ...options,
    libPath,
  });

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies['api-client']);

  console.info(`\nPlease set api endpoint in ${libPath}/shared/data-access/api-client/src/configuration.ts`);

  return runTasksInSerial(install, createInstallPackagesTask(tree));
}

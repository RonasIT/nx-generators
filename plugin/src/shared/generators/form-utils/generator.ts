import { execSync } from 'node:child_process';
import * as path from 'node:path';
import { addDependenciesToPackageJson, formatFiles, generateFiles, installPackagesTask, Tree } from '@nx/devkit';
import { dependencies } from '../../dependencies';

export async function runFormUtilsGenerator(tree: Tree, options: { directory: string }): Promise<() => void> {
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  execSync(`npx nx g react-lib --app=${options.directory} --scope=shared --type=utils --name=form`, {
    stdio: 'inherit',
  });

  // Remove unnecessary files and files that will be replaced
  tree.delete(`${libRoot}/shared/utils/form/src/index.ts`);

  // Add lib files
  generateFiles(tree, path.join(__dirname, '/lib-files'), libRoot, {});

  await formatFiles(tree);

  // Install dependencies
  addDependenciesToPackageJson(tree, dependencies.form, {});

  return (): void => {
    installPackagesTask(tree);
  };
}

export default runFormUtilsGenerator;

import * as path from 'node:path';
import { generateFiles, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';

export async function runStorageGenerator(tree: Tree, options: { name: string; directory: string }): Promise<void> {
  const libRoot = `libs/${options.directory}`;

  // Generate shared libs
  await reactLibGenerator(tree, { app: options.directory, scope: 'shared', type: 'data-access', name: 'storage' });

  generateFiles(tree, path.join(__dirname, '/lib-files'), libRoot, options);
}

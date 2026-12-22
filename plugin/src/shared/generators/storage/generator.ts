import * as path from 'node:path';
import { formatFiles, generateFiles, Tree } from '@nx/devkit';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { formatName, formatAppIdentifier, getImportPathPrefix } from '../../utils';

export async function runStorageGenerator(tree: Tree, options: { name: string; directory: string }): Promise<void> {
  const libRoot = `libs/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;

  // Generate shared libs
  await reactLibGenerator(tree, { app: options.directory, scope: 'shared', type: 'data-access', name: 'storage' });

  // Remove unnecessary files and files that will be replaced
  tree.delete(`${libRoot}/shared/data-access/storage/src/index.ts`);

  // Add lib files
  generateFiles(tree, path.join(__dirname, '/lib-files'), libRoot, {
    ...options,
    formatName,
    formatAppIdentifier,
    libPath,
  });

  await formatFiles(tree);
}

export default runStorageGenerator;

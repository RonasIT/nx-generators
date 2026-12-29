import { execSync } from 'node:child_process';
import { Tree } from '@nx/devkit';
import {
  askQuestion,
  getImportPathPrefix,
  getLibraryDetailsByName,
  isInteractive,
  normalizeLibPath,
} from '../../shared/utils';
import { LibRenameGeneratorSchema } from './schema';

export async function libRenameGenerator(tree: Tree, options: LibRenameGeneratorSchema): Promise<void> {
  const { name: currentLibraryName, path: currentLibraryPath } = await getLibraryDetailsByName(
    tree,
    options.currentLibName,
    'currentLibName',
  );

  const libPathSegments = currentLibraryPath.split('/');
  const defaultDestLibraryName = libPathSegments.pop();

  let destLibraryName = options.newLibName;

  if (!destLibraryName) {
    if (!isInteractive()) {
      throw new Error('Missing required option --newLibName in non-interactive mode.');
    }

    destLibraryName = await askQuestion('Enter a new library name: ', defaultDestLibraryName);
  }

  if (destLibraryName === defaultDestLibraryName || destLibraryName === currentLibraryName) {
    return;
  }

  libPathSegments.shift();
  libPathSegments.push(destLibraryName);

  const destLibraryPath = `libs/${libPathSegments.join('/')}`;
  const newLibImportPath = normalizeLibPath(libPathSegments.join('/'));
  const fullLibraryPath = `${getImportPathPrefix(tree)}/${newLibImportPath}`;
  const fullLibraryName = newLibImportPath.split('/').join('-');

  execSync(
    `npx nx g mv --projectName=${currentLibraryName} --newProjectName=${fullLibraryName} --destination=${destLibraryPath} --importPath=${fullLibraryPath}`,
    { stdio: 'inherit' },
  );
}

export default libRenameGenerator;

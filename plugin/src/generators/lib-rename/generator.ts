import { GeneratorCallback, Tree } from '@nx/devkit';
import { moveGenerator } from '@nx/workspace';
import { askQuestion, getImportPathPrefix, getLibraryDetailsByName, normalizeLibPath } from '../../shared/utils';
import { LibRenameGeneratorSchema } from './schema';

export async function libRenameGenerator(
  tree: Tree,
  options: LibRenameGeneratorSchema,
): Promise<GeneratorCallback | void> {
  const { name: currentLibraryName, path: currentLibraryPath } = await getLibraryDetailsByName(
    tree,
    options.currentLibName,
  );

  const libPathSegments = currentLibraryPath.split('/');
  const defaultDestLibraryName = libPathSegments.pop();
  const destLibraryName =
    options.newLibName || (await askQuestion('Enter a new library name: ', defaultDestLibraryName));

  // Remove `libs` path fragment
  libPathSegments.shift();
  libPathSegments.push(destLibraryName);

  const destLibraryPath = `libs/${libPathSegments.join('/')}`;
  const newLibImportPath = normalizeLibPath(libPathSegments.join('/'));
  const fullLibraryPath = `${getImportPathPrefix(tree)}/${newLibImportPath}`;
  const fullLibraryName = newLibImportPath.split('/').join('-');

  return moveGenerator(tree, {
    projectName: currentLibraryName,
    newProjectName: fullLibraryName,
    destination: destLibraryPath,
    importPath: fullLibraryPath,
    updateImportPath: true,
  });
}

export default libRenameGenerator;

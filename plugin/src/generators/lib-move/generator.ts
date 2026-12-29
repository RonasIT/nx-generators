import { GeneratorCallback, Tree } from '@nx/devkit';
import { moveGenerator } from '@nx/workspace';
import {
  askQuestion,
  getImportPathPrefix,
  getLibraryDetailsByName,
  isInteractive,
  normalizeLibPath,
  resolveLibraryOptions,
} from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { LibMoveGeneratorSchema } from './schema';

export async function libMoveGenerator(tree: Tree, options: LibMoveGeneratorSchema): Promise<GeneratorCallback | void> {
  const { name: srcLibraryName, path: srcLibraryPath } = await getLibraryDetailsByName(
    tree,
    options.srcLibName,
    'srcLibName',
  );

  const libPathSegments = srcLibraryPath.split('/');
  const defaultLibraryName = libPathSegments.pop();

  await resolveLibraryOptions(tree, options);

  const libraryName =
    options.name ||
    (isInteractive()
      ? await askQuestion(
          'If you want to rename the library, enter its new name. Otherwise just press Enter: ',
          defaultLibraryName,
        )
      : defaultLibraryName);

  const newLibImportPath = normalizeLibPath(`${options.app}/${options.scope}/${options.type}/${libraryName}`);
  const newLibPath = `libs/${newLibImportPath}`;
  const fullLibraryPath = `${getImportPathPrefix(tree)}/${newLibImportPath}`;
  const fullLibraryName = newLibImportPath.split('/').join('-');

  const installPackages = await moveGenerator(tree, {
    projectName: srcLibraryName,
    newProjectName: fullLibraryName,
    destination: newLibPath,
    importPath: fullLibraryPath,
    updateImportPath: true,
  });

  await libTagsGenerator(tree, { skipRepoCheck: true });

  return installPackages;
}

export default libMoveGenerator;

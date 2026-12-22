import { GeneratorCallback, Tree } from '@nx/devkit';
import { moveGenerator } from '@nx/workspace';
import {
  askQuestion,
  constants,
  getImportPathPrefix,
  getLibraryDetailsByName,
  LibraryType,
  normalizeLibPath,
  selectProject,
  validateLibraryType,
} from '../../shared/utils';
import { libTagsGenerator } from '../lib-tags/generator';
import { LibMoveGeneratorSchema } from './schema';

export async function libMoveGenerator(tree: Tree, options: LibMoveGeneratorSchema): Promise<GeneratorCallback | void> {
  const { AutoComplete } = require('enquirer');

  const { name: srcLibraryName, path: srcLibraryPath } = await getLibraryDetailsByName(tree, options.srcLibName);

  const libPathSegments = srcLibraryPath.split('/');
  const defaultLibraryName = libPathSegments.pop();

  options.app ||= (await selectProject(tree, 'application', 'Select the application: ')).name;

  const isSharedLib = options.app === constants.sharedValue;

  options.scope ||= isSharedLib
    ? ''
    : await askQuestion(`Enter the scope (e.g: profile) or '${constants.sharedValue}': `);
  options.type = options.type
    ? validateLibraryType(options.type)
    : await new AutoComplete({
        name: 'library type',
        message: 'Select the library type:',
        limit: Object.values(LibraryType).length,
        choices: Object.values(LibraryType),
      }).run();

  const libraryName =
    options.name ||
    (await askQuestion(
      'If you want to rename the library, enter its new name. Otherwise just press Enter: ',
      defaultLibraryName,
    ));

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

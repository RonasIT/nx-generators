import { Tree } from '@nx/devkit';
import { runFormUtilsGenerator } from '../../../shared/generators';
import {
  constants,
  getNxLibsPaths,
  isInteractive,
  LibraryType,
  resolveChoice,
  searchAliasPath,
  searchNxLibsPaths,
  selectProject,
} from '../../../shared/utils';
import { getAppName } from './get-app-name';

export interface GetFormUtilsDirectoryOptions {
  formUtilsLibPath?: string;
  formUtilsApp?: string;
}

function getFormUtilsPaths(tree: Tree): Array<string> {
  const utilsLibsPaths = getNxLibsPaths(tree, [LibraryType.UTILS]);

  return searchNxLibsPaths(utilsLibsPaths, 'utils/form/src', 'endsWith');
}

function getAvailableFormUtilsPaths(formUtilsLibsPaths: Array<string>, appName: string): Array<string> {
  if (appName === constants.sharedValue) {
    return formUtilsLibsPaths.filter((path) => getAppName(path) === constants.sharedValue);
  }

  return formUtilsLibsPaths.filter((path) => [appName, constants.sharedValue].includes(getAppName(path)));
}

export async function getFormUtilsDirectory(
  tree: Tree,
  appName: string,
  options: GetFormUtilsDirectoryOptions = {},
): Promise<string> {
  const formUtilsLibsPaths = getFormUtilsPaths(tree);

  if (!formUtilsLibsPaths.length && options.formUtilsLibPath === undefined) {
    const formUtilsAppDirectory =
      options.formUtilsApp ??
      (isInteractive()
        ? (
            await selectProject(
              tree,
              'application',
              "It's necessary to generate form utilities. What application should they be in?",
              'formUtilsApp',
            )
          ).name
        : appName);

    if (!formUtilsAppDirectory) {
      throw new Error('Invalid value "" for --formUtilsApp.');
    }

    await runFormUtilsGenerator(tree, { directory: formUtilsAppDirectory });

    return searchAliasPath(tree, getFormUtilsPaths(tree)[0]) as string;
  }

  const choices =
    options.formUtilsLibPath !== undefined || formUtilsLibsPaths.length === 1
      ? formUtilsLibsPaths
      : getAvailableFormUtilsPaths(formUtilsLibsPaths, appName);
  const libPath = await resolveChoice(options.formUtilsLibPath, {
    name: 'library path',
    message: 'Select the path of the library with the form utilities:',
    choices,
    optionName: 'formUtilsLibPath',
  });

  return searchAliasPath(tree, libPath) as string;
}

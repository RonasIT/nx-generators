import { GeneratorCallback, Tree } from '@nx/devkit';
import { runFormUtilsGenerator } from '../../../shared/generators';
import {
  constants,
  getNxLibsPaths,
  LibraryType,
  searchAliasPath,
  searchNxLibsPaths,
  selectProject,
} from '../../../shared/utils';
import { getAppName } from './get-app-name';

function getFormUtilsPaths(tree: Tree): Array<string> {
  const utilsLibsPaths = getNxLibsPaths(tree, [LibraryType.UTILS]);

  return searchNxLibsPaths(utilsLibsPaths, 'utils/form/src', 'endsWith');
}

export async function ensureFormUtils(
  tree: Tree,
  appName: string,
): Promise<{ directory: string; install?: GeneratorCallback }> {
  const { AutoComplete } = require('enquirer');
  const formUtilsLibsPaths = getFormUtilsPaths(tree);

  if (!formUtilsLibsPaths.length) {
    const formUtilsAppDirectory = (
      await selectProject(
        tree,
        'application',
        "It's necessary to generate form utilities. What application should they be in?",
      )
    ).name;
    const install = await runFormUtilsGenerator(tree, { directory: formUtilsAppDirectory });

    return { directory: searchAliasPath(tree, getFormUtilsPaths(tree)[0]) as string, install };
  }

  if (formUtilsLibsPaths.length > 1) {
    if (appName === constants.sharedValue) {
      const path = formUtilsLibsPaths.find((path) => getAppName(path) === constants.sharedValue) as string;

      return { directory: searchAliasPath(tree, path) as string };
    }

    const availableLibsPaths = formUtilsLibsPaths.filter((path) =>
      [appName, constants.sharedValue].includes(getAppName(path)),
    );

    formUtilsLibsPaths[0] = await new AutoComplete({
      name: 'library path',
      message: 'Select the path of the library with the form utilities:',
      limit: 10,
      choices: availableLibsPaths,
    }).run();
  }

  return { directory: searchAliasPath(tree, formUtilsLibsPaths[0]) as string };
}

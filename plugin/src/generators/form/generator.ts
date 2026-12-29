import * as path from 'node:path';
import { formatFiles, generateFiles, GeneratorCallback, installPackagesTask, Tree } from '@nx/devkit';
import { kebabCase } from 'lodash';
import {
  formatName,
  getNxLibsPaths,
  LibraryType,
  resolveChoice,
  runWithMinReleaseAgeDisabled,
} from '../../shared/utils';
import { FormGeneratorSchema } from './schema';
import { addFormUsage, getAppName, getFormUtilsDirectory, updateIndex } from './utils';

export async function formGenerator(tree: Tree, options: FormGeneratorSchema): Promise<GeneratorCallback> {
  const formName = options.name;
  const placeOfUse = options.placeOfUse;

  if (!formName) {
    throw new Error('Form name is required');
  }

  const availableLibsPaths = getNxLibsPaths(tree, [LibraryType.FEATURES, LibraryType.UI]);
  const libPath = await resolveChoice(options.libPath, {
    name: 'library path',
    message: 'Enter the library path:',
    choices: availableLibsPaths,
    optionName: 'libPath',
  });

  // Generate form class
  const fileName = kebabCase(formName);
  const formsPath = `${libPath}/lib/forms`;
  const formFilePath = `${formsPath}/${fileName}.ts`;

  if (tree.exists(formFilePath)) {
    throw new Error('The form already exists');
  }

  const formUtilsDirectory = await getFormUtilsDirectory(tree, getAppName(libPath), {
    formUtilsLibPath: options.formUtilsLibPath,
    formUtilsApp: options.formUtilsApp,
  });
  const formClassName = `${formatName(formName, true)}FormSchema`;
  generateFiles(tree, path.join(__dirname, `files`), formsPath, {
    className: formClassName,
    fileName,
    formUtilsDirectory,
  });
  updateIndex(formsPath, fileName, tree);

  // Add form usage
  if (placeOfUse) {
    await addFormUsage(libPath, formsPath, placeOfUse, formClassName);
  }

  await formatFiles(tree);

  return () => runWithMinReleaseAgeDisabled(() => installPackagesTask(tree));
}

export default formGenerator;

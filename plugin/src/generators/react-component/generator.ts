import * as path from 'node:path';
import { formatFiles, generateFiles, Tree } from '@nx/devkit';
import { kebabCase } from 'lodash';
import { appendFileContent, formatName, getNxLibsPaths, LibraryType, resolveChoice } from '../../shared/utils';
import { ReactComponentGeneratorSchema } from './schema';

export async function reactComponentGenerator(tree: Tree, options: ReactComponentGeneratorSchema): Promise<void> {
  const nxLibsPaths = getNxLibsPaths(tree, [LibraryType.FEATURES, LibraryType.UI]);

  const libPath = await resolveChoice(options.libPath, {
    name: 'library path',
    message: 'Enter the library path:',
    choices: nxLibsPaths,
    optionName: 'libPath',
  });

  const libRootPath = `${libPath}/lib`;
  const componentsPath = `${libRootPath}/components`;
  const componentPath = options.subcomponent ? `${libRootPath}/components/${kebabCase(options.name)}` : libRootPath;
  const componentFilePath = `${componentPath}/component.tsx`;

  if (tree.exists(componentFilePath)) {
    throw new Error(`Component already exists at ${componentFilePath}`);
  }

  if (options.subcomponent && tree.exists(componentPath)) {
    throw new Error(`Component already exists at ${componentPath}`);
  }

  const shouldUpdateSrcIndex = !tree.exists(libRootPath);
  const shouldUpdateLibIndex = !tree.exists(componentsPath) && options.subcomponent;

  generateFiles(tree, path.join(__dirname, `files`), componentPath, {
    ...options,
    name: formatName(options.name, true),
  });

  const updateIndexes = (): void => {
    const componentsIndexFilePath = `${libRootPath}/components/index.ts`;

    if (shouldUpdateSrcIndex) {
      appendFileContent(`${libPath}/index.ts`, `export * from './lib';\n`, tree);
    }

    if (shouldUpdateLibIndex) {
      appendFileContent(`${libRootPath}/index.ts`, `export * from './components';\n`, tree);
    }

    appendFileContent(componentsIndexFilePath, `export * from './${kebabCase(options.name)}';\n`, tree);
  };

  if (options.subcomponent) {
    updateIndexes();
  }

  await formatFiles(tree);
}

export default reactComponentGenerator;

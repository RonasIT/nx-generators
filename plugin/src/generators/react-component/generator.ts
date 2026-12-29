import * as path from 'node:path';
import { formatFiles, generateFiles, Tree } from '@nx/devkit';
import { kebabCase } from 'lodash';
import { formatName, getNxLibsPaths, LibraryType, resolveChoice } from '../../shared/utils';
import { ReactComponentGeneratorSchema } from './schema';

const addIndexExport = (filePath: string, modulePath: string, tree: Tree): void => {
  const fileContent = tree.read(filePath, 'utf-8') ?? '';
  const exportLine = `export * from './${modulePath}'`;
  const normalizeLine = (line: string): string =>
    line
      .replace(/\/\/.*$/, '')
      .trim()
      .replace(/["']/g, "'")
      .replace(/;$/, '');
  const hasExport = fileContent.split(/\r?\n/).some((line) => normalizeLine(line) === exportLine);

  if (hasExport) {
    return;
  }

  const separator = fileContent && !fileContent.endsWith('\n') ? '\n' : '';

  tree.write(filePath, `${fileContent}${separator}${exportLine};\n`);
};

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
  const componentName = kebabCase(options.name);
  const componentPath = options.subcomponent ? `${componentsPath}/${componentName}` : libRootPath;
  const componentFilePath = `${componentPath}/component.tsx`;

  if (tree.exists(componentFilePath)) {
    throw new Error(`Component already exists at ${componentFilePath}`);
  }

  if (options.subcomponent && tree.exists(componentPath)) {
    throw new Error(`Component already exists at ${componentPath}`);
  }

  generateFiles(tree, path.join(__dirname, `files`), componentPath, {
    ...options,
    name: formatName(options.name, true),
  });

  addIndexExport(`${libPath}/index.ts`, 'lib', tree);

  if (options.subcomponent) {
    addIndexExport(`${libRootPath}/index.ts`, 'components', tree);
    addIndexExport(`${componentsPath}/index.ts`, componentName, tree);
    addIndexExport(`${componentPath}/index.ts`, 'component', tree);
  } else {
    addIndexExport(`${libRootPath}/index.ts`, 'component', tree);
  }

  await formatFiles(tree);
}

export default reactComponentGenerator;

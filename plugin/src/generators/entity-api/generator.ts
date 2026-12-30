import * as path from 'node:path';
import { formatFiles, generateFiles, Tree } from '@nx/devkit';
import { camelCase, kebabCase, startCase } from 'lodash';
import { IndentationText, Project, QuoteKind, SyntaxKind } from 'ts-morph';
import {
  addNamedImport,
  appendFileContent,
  getNxLibsPaths,
  LibraryType,
  resolveChoice,
  searchAliasPath,
  searchNxLibsPaths,
} from '../../shared/utils';
import { EntityApiGeneratorSchema } from './schema';

export async function entityApiGenerator(tree: Tree, options: EntityApiGeneratorSchema): Promise<void> {
  const nxLibsPaths = getNxLibsPaths(tree, [LibraryType.DATA_ACCESS]);
  const apiLibsPaths = searchNxLibsPaths(nxLibsPaths, 'data-access/api/src', 'endsWith');
  const apiClientLibsPaths = searchNxLibsPaths(nxLibsPaths, 'data-access/api-client/src', 'endsWith');

  if (!apiClientLibsPaths.length) {
    throw new Error('Could not find API Client path.');
  }

  if (!apiLibsPaths.length) {
    throw new Error('Could not find API path.');
  }

  const apiClientLibPath = await resolveChoice(options.apiClientLibPath, {
    name: 'library path',
    message: 'Select the api client library path:',
    choices: apiClientLibsPaths,
    optionName: 'apiClientLibPath',
  });

  const apiLibPath = await resolveChoice(options.apiLibPath, {
    name: 'api library path',
    message: 'Select the api library path:',
    choices: apiLibsPaths,
    optionName: 'apiLibPath',
  });

  const storeLibsPaths = searchNxLibsPaths(nxLibsPaths, 'data-access/store/src', 'endsWith');

  if (!storeLibsPaths.length) {
    throw new Error('Could not find redux store path.');
  }

  const storeLibPath = await resolveChoice(options.storeLibPath, {
    name: 'store library path',
    message: 'Select the store library path:',
    choices: storeLibsPaths,
    optionName: 'storeLibPath',
  });

  const apiDirectory = searchAliasPath(tree, apiLibPath) as string;
  const apiClientDirectory = searchAliasPath(tree, apiClientLibPath);

  const libRootPath = `${apiLibPath}/lib`;

  const apiName = kebabCase(options.name);
  const apiPath = `${libRootPath}/${apiName}`;
  const entityName = startCase(camelCase(apiName)).replace(/\s+/g, '');

  generateFiles(tree, path.join(__dirname, `files`), apiPath, {
    ...options,
    apiName: camelCase(options.name),
    entityName,
    entityFileName: apiName,
    apiClientDirectory,
    baseEndpoint: options.baseEndpoint.startsWith('/') ? options.baseEndpoint : `/${options.baseEndpoint}`,
  });

  tree.rename(`${apiPath}/models/entity.ts`, `${apiPath}/models/${apiName}.ts`);

  appendFileContent(`${libRootPath}/index.ts`, `export * from './${apiName}';\n`, tree);

  // Update redux store
  const apiNameDeclaration = camelCase(options.name + 'Api');
  const project = new Project({
    manipulationSettings: {
      indentationText: IndentationText.TwoSpaces,
      quoteKind: QuoteKind.Single,
    },
  });
  const store = project.addSourceFileAtPath(`${storeLibPath}/store.ts`);

  addNamedImport(apiNameDeclaration, apiDirectory, store);

  const rootReducer = store.getVariableDeclarationOrThrow('rootReducer');

  rootReducer.getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression).addPropertyAssignment({
    name: `[${apiNameDeclaration}.reducerPath]`,
    initializer: `${apiNameDeclaration}.reducer`,
  });

  const middlewares = store.getVariableDeclarationOrThrow('middlewares');

  middlewares
    .getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression)
    .addElement(`${apiNameDeclaration}.middleware`);

  project.saveSync();

  await formatFiles(tree);
}

export default entityApiGenerator;

import * as path from 'node:path';
import { formatFiles, generateFiles, GeneratorCallback, runTasksInSerial, Tree } from '@nx/devkit';
import { IndentationText, Project, QuoteKind, SyntaxKind } from 'ts-morph';
import { reactLibGenerator } from '../../../generators/react-lib/generator';
import { dependencies, devDependencies } from '../../dependencies';
import { BaseGeneratorType } from '../../enums';
import {
  addRootAndAppDependencies,
  createInstallPackagesTask,
  getImportPathPrefix,
  searchAliasPath,
} from '../../utils';
import { AuthGeneratorSchema } from './schema';

const updateStore = (tree: Tree, libRoot: string): void => {
  const project = new Project({
    useInMemoryFileSystem: true,
    manipulationSettings: {
      indentationText: IndentationText.TwoSpaces,
      quoteKind: QuoteKind.Single,
    },
  });

  const storePath = `${libRoot}/shared/data-access/store/src/store.ts`;
  const storeContent = tree.read(storePath, 'utf-8');

  if (!storeContent) {
    throw new Error('Could not find Store library.');
  }

  const store = project.createSourceFile('store.ts', storeContent);
  const apiAlias = searchAliasPath(tree, `${libRoot}/shared/data-access/api/src`);
  const authAlias = searchAliasPath(tree, `${libRoot}/shared/data-access/auth/src`);

  if (!apiAlias) {
    throw new Error('Could not find API library.');
  }

  if (!authAlias) {
    throw new Error('Could not find Auth library.');
  }

  store.addImportDeclarations([
    { moduleSpecifier: apiAlias, namedImports: ['authApi', 'profileApi'] },
    { moduleSpecifier: authAlias, namedImports: ['authListenerMiddleware', 'authReducer', 'authReducerPath'] },
  ]);

  const rootReducer = store.getVariableDeclarationOrThrow('rootReducer');

  rootReducer.getInitializerIfKindOrThrow(SyntaxKind.ObjectLiteralExpression).addPropertyAssignments([
    { name: '[authApi.reducerPath]', initializer: 'authApi.reducer' },
    { name: '[authReducerPath]', initializer: 'authReducer' },
    { name: '[profileApi.reducerPath]', initializer: 'profileApi.reducer' },
  ]);

  const middlewares = store.getVariableDeclarationOrThrow('middlewares');

  middlewares
    .getInitializerIfKindOrThrow(SyntaxKind.ArrayLiteralExpression)
    .addElements(['authApi.middleware', 'authListenerMiddleware.middleware', 'profileApi.middleware'], {
      useNewLines: true,
    });

  tree.write(storePath, store.getFullText());
};

export async function runAuthGenerator(tree: Tree, options: AuthGeneratorSchema): Promise<GeneratorCallback> {
  const appRoot = `apps/${options.directory}`;
  const libRoot = `libs/${options.directory}`;
  const libPath = `${getImportPathPrefix(tree)}/${options.directory}`;

  const libraries = options.type === BaseGeneratorType.NEXT_APP ? ['api', 'auth', 'cookie'] : ['api', 'auth'];
  const installTasks: Array<GeneratorCallback> = [];

  for (const name of libraries) {
    installTasks.push(
      await reactLibGenerator(tree, {
        app: options.directory,
        scope: 'shared',
        type: 'data-access',
        name,
        skipFormat: true,
      }),
    );
  }

  generateFiles(tree, path.join(__dirname, 'common-files'), libRoot, {
    ...options,
    libPath,
  });

  if (options.type === BaseGeneratorType.NEXT_APP) {
    generateFiles(tree, path.join(__dirname, 'next-libs-files'), libRoot, {});
    generateFiles(tree, path.join(__dirname, 'next-app-files'), appRoot, { libPath });
  }

  updateStore(tree, libRoot);

  // Add dependencies
  addRootAndAppDependencies(tree, appRoot, dependencies.auth, devDependencies.auth);

  if (options.type === BaseGeneratorType.NEXT_APP) {
    addRootAndAppDependencies(tree, appRoot, dependencies['next-auth'], devDependencies['next-auth']);
  }

  if (!options.skipFormat) {
    await formatFiles(tree);
  }

  return runTasksInSerial(...installTasks, createInstallPackagesTask(tree));
}

export default runAuthGenerator;

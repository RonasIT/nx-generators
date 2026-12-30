import * as fs from 'node:fs';
import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { entityApiGenerator } from './generator';

// getNxLibsPaths and searchAliasPath read tsconfig.base.json from disk, where the in-memory tree
// used in tests has no files, so they're mocked with realistic values.
jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  getNxLibsPaths: jest.fn(() => [
    'libs/mobile/shared/data-access/api/src',
    'libs/mobile/shared/data-access/api-client/src',
    'libs/mobile/shared/data-access/store/src',
  ]),
  searchAliasPath: jest.fn((_tree, input) => input.replace(/^libs/, '@proj').replace(/\/src$/, '')),
}));

jest.mock('ts-morph', () => {
  const addPropertyAssignment = jest.fn();
  const addElement = jest.fn();
  const getNamedImports = jest.fn(() => []);
  const addNamedImport = jest.fn();

  const storeMock = {
    getVariableDeclarationOrThrow: jest.fn(() => ({
      getInitializerIfKindOrThrow: jest.fn(() => ({
        addPropertyAssignment,
        addElement,
      })),
    })),
    getImportDeclaration: jest.fn(() => ({
      getNamedImports,
      addNamedImport,
    })),
    addImportDeclaration: jest.fn(),
  };

  return {
    Project: jest.fn().mockReturnValue({
      addSourceFileAtPath: jest.fn(() => storeMock),
      saveSync: jest.fn(),
    }),
    SyntaxKind: {
      ObjectLiteralExpression: 'ObjectLiteralExpression',
      ArrayLiteralExpression: 'ArrayLiteralExpression',
    },
    IndentationText: { TwoSpaces: 'TwoSpaces' },
    QuoteKind: { Single: 'Single' },
  };
});

describe('entityApiGenerator', () => {
  let tree: Tree;
  const templateDir = path.join(__dirname, 'files');

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('generates the entity files and exports them from the API library', async () => {
    await entityApiGenerator(tree, {
      name: 'user',
      baseEndpoint: '/users',
    });

    const entityPath = 'libs/mobile/shared/data-access/api/src/lib/user';
    const modelFilePath = `${entityPath}/models/user.ts`;
    const apiFilePath = `${entityPath}/api.ts`;

    // Get first lines of generated files
    const modelFirstLine = tree.read(modelFilePath, 'utf-8')?.split('\n')[0];
    const apiFirstLine = tree.read(apiFilePath, 'utf-8')?.split('\n')[0];

    // Get first lines from template files
    const templateModelFirstLine = fs
      .readFileSync(path.join(templateDir, 'models', '__entityFileName__.ts.template'), 'utf-8')
      .split('\n')[0];
    const templateApiFirstLine = fs.readFileSync(path.join(templateDir, 'api.ts.template'), 'utf-8').split('\n')[0];

    expect(modelFirstLine).toBe(templateModelFirstLine);
    expect(apiFirstLine).toBe(templateApiFirstLine);

    // check that index.ts now contains export for the entity
    const indexContent = tree.read('libs/mobile/shared/data-access/api/src/lib/index.ts', 'utf-8');
    expect(indexContent).toContain(`export * from './user';`);
  });

  const multipleNxLibsPaths = [
    'libs/mobile/shared/data-access/api/src',
    'libs/mobile/shared/data-access/api-client/src',
    'libs/mobile/shared/data-access/store/src',
    'libs/web/shared/data-access/api/src',
    'libs/web/shared/data-access/api-client/src',
    'libs/web/shared/data-access/store/src',
  ];

  it('uses explicit library paths when several matching libraries exist', async () => {
    const { getNxLibsPaths } = jest.requireMock('../../shared/utils');

    jest.mocked(getNxLibsPaths).mockReturnValueOnce(multipleNxLibsPaths);

    await entityApiGenerator(tree, {
      name: 'user',
      baseEndpoint: '/users',
      apiLibPath: 'libs/web/shared/data-access/api/src',
      apiClientLibPath: 'libs/web/shared/data-access/api-client/src',
      storeLibPath: 'libs/web/shared/data-access/store/src',
    });

    expect(tree.exists('libs/web/shared/data-access/api/src/lib/user/api.ts')).toBe(true);
    expect(tree.exists('libs/web/shared/data-access/api/src/lib/user/models/user.ts')).toBe(true);
  });

  it('rejects an explicit library path that is not available', async () => {
    const { getNxLibsPaths } = jest.requireMock('../../shared/utils');

    jest.mocked(getNxLibsPaths).mockReturnValueOnce(multipleNxLibsPaths);

    await expect(
      entityApiGenerator(tree, {
        name: 'user',
        baseEndpoint: '/users',
        apiLibPath: 'libs/web/shared/data-access/missing/src',
        apiClientLibPath: 'libs/web/shared/data-access/api-client/src',
        storeLibPath: 'libs/web/shared/data-access/store/src',
      }),
    ).rejects.toThrow('Invalid value "libs/web/shared/data-access/missing/src" for --apiLibPath.');
  });

  it.each(['apiLibPath', 'apiClientLibPath', 'storeLibPath'] as const)(
    'rejects an explicit empty %s instead of auto-selecting a library',
    async (optionName) => {
      const { getNxLibsPaths } = jest.requireMock('../../shared/utils');
      const validOptions = {
        apiLibPath: 'libs/web/shared/data-access/api/src',
        apiClientLibPath: 'libs/web/shared/data-access/api-client/src',
        storeLibPath: 'libs/web/shared/data-access/store/src',
      };

      jest.mocked(getNxLibsPaths).mockReturnValueOnce(multipleNxLibsPaths);

      await expect(
        entityApiGenerator(tree, {
          name: 'user',
          baseEndpoint: '/users',
          ...validOptions,
          [optionName]: '',
        }),
      ).rejects.toThrow(`Invalid value "" for --${optionName}.`);

      expect(tree.exists('libs/web/shared/data-access/api/src/lib/user/api.ts')).toBe(false);
      expect(tree.exists('libs/mobile/shared/data-access/api/src/lib/user/api.ts')).toBe(false);
    },
  );
});

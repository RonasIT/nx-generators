import * as path from 'node:path';
import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import {
  generateFilesMock,
  formatFilesMock,
  assertFirstLine,
  existsSyncMock,
  installPackagesTaskMock,
} from '../../shared/tests-utils';
import formGenerator from './generator';
import * as formUtils from './utils';

jest.mock('../../shared/utils', () => ({
  ...jest.requireActual('../../shared/utils'),
  getNxLibsPaths: jest.fn(() => ['libs/shared/form-utils']),
}));

jest.mock('./utils', () => ({
  ...jest.requireActual('./utils'),
  addFormUsage: jest.fn(),
  ensureFormUtils: jest.fn(),
}));

const utilsLibFormsRoot = 'libs/shared/form-utils';
const targetPath = `${utilsLibFormsRoot}/lib/forms`;

describe('formGenerator', () => {
  let tree: Tree;
  let autoCompleteRunMock: jest.Mock;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
    const { AutoComplete } = require('enquirer');

    // Add dummy library project to the tree
    tree.write(
      'workspace.json',
      JSON.stringify(
        {
          version: 2,
          projects: {
            'shared-form-utils': {
              root: utilsLibFormsRoot,
              projectType: 'library',
              targets: {},
            },
          },
        },
        null,
        2,
      ),
    );

    existsSyncMock.mockReturnValue(true);
    autoCompleteRunMock = jest.fn().mockResolvedValue(utilsLibFormsRoot);
    jest.mocked(AutoComplete).mockReturnValue({ run: autoCompleteRunMock });

    jest.mocked(formUtils.addFormUsage).mockResolvedValue(undefined);
    jest.mocked(formUtils.ensureFormUtils).mockResolvedValue({ directory: utilsLibFormsRoot });
  });

  it('generates files whose first lines match the templates', async () => {
    const options = { name: 'user', placeOfUse: 'MyComponent' };
    const callback = await formGenerator(tree, options);
    existsSyncMock.mockReturnValue(false);
    callback();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);

    const templatesPath = path.join(__dirname, 'files');

    assertFirstLine(templatesPath, targetPath, tree, {
      placeholders: {
        fileName: 'user',
        placeOfUse: 'MyComponent',
      },
    });

    expect(generateFilesMock).toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalled();
  });

  it('writes the resolved form utils path into the generated import', async () => {
    const formUtilsImportPath = '@ronas-it/shared/utils/form';

    const install = jest.fn();
    jest.mocked(formUtils.ensureFormUtils).mockResolvedValue({ directory: formUtilsImportPath, install });
    const post = await formGenerator(tree, { name: 'user', placeOfUse: '' });

    expect(post).toBe(install);
    const generatedForm = tree.read(`${targetPath}/user.ts`, 'utf-8');

    expect(generatedForm).toContain(`import { BaseFormSchema, FormValues } from '${formUtilsImportPath}';`);
  });

  it('uses kebab-case for the filename and barrel export while preserving the schema class name', async () => {
    tree.write(`${targetPath}/index.ts`, `export * from './existing-form';\n`);

    await formGenerator(tree, { name: 'XMLSettings', placeOfUse: 'MyComponent' });

    const generatedForm = tree.read(`${targetPath}/xml-settings.ts`, 'utf-8');
    const index = tree.read(`${targetPath}/index.ts`, 'utf-8');

    expect(generatedForm).toContain('export class XMLSettingsFormSchema');
    expect(index).toContain(`export * from './xml-settings';`);
    expect(index).toContain(`export * from './existing-form';`);
    expect(formUtils.addFormUsage).toHaveBeenCalledWith(
      utilsLibFormsRoot,
      targetPath,
      'MyComponent',
      'XMLSettingsFormSchema',
    );
  });

  it('keeps the exports of forms generated earlier in the same tree', async () => {
    existsSyncMock.mockImplementation((filePath) => String(filePath).endsWith('tsconfig.base.json'));

    await formGenerator(tree, { name: 'login', placeOfUse: '' });
    await formGenerator(tree, { name: 'signup', placeOfUse: '' });

    expect(tree.read(`${targetPath}/index.ts`, 'utf-8')).toBe(`export * from './login';\nexport * from './signup';\n`);
  });

  it('throws if form name is missing', async () => {
    await expect(formGenerator(tree, { name: '', placeOfUse: '' })).rejects.toThrow('Form name is required');
  });

  it('rejects an equivalent spelling of an existing canonical form without overwriting it', async () => {
    tree.write(`${targetPath}/profile-settings.ts`, 'dummy content');

    await expect(formGenerator(tree, { name: 'ProfileSettings', placeOfUse: '' })).rejects.toThrow(
      'The form already exists',
    );

    expect(tree.read(`${targetPath}/profile-settings.ts`, 'utf-8')).toBe('dummy content');
    expect(tree.read(`${targetPath}/index.ts`)).toBeNull();
  });
});

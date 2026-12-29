import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { runFormUtilsGenerator } from '../../../shared/generators';
import { setEnvironment } from '../../../shared/tests-utils/environment';
import * as sharedUtils from '../../../shared/utils';
import { getFormUtilsDirectory } from './get-form-utils-directory';

jest.mock('../../../shared/generators', () => ({
  runFormUtilsGenerator: jest.fn(),
}));

jest.mock('enquirer', () => ({
  AutoComplete: jest.fn(),
}));

jest.mock('../../../shared/utils', () => {
  const actual = jest.requireActual('../../../shared/utils');

  return {
    ...actual,
    getNxLibsPaths: jest.fn(),
    searchAliasPath: jest.fn((_tree, input) => input.replace(/^libs/, '@proj').replace(/\/src$/, '')),
    selectProject: jest.fn(),
  };
});

describe('getFormUtilsDirectory', () => {
  let tree: Tree;

  beforeEach(() => {
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();
  });

  it('uses an explicit form utils library path when several are available', async () => {
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue(['libs/shared/utils/form/src', 'libs/web/shared/utils/form/src']);

    expect(
      await getFormUtilsDirectory(tree, 'web', {
        formUtilsLibPath: 'libs/web/shared/utils/form/src',
      }),
    ).toBe('@proj/web/shared/utils/form');
  });

  it.each([
    ['no available libraries', []],
    ['one available library', ['libs/shared/utils/form/src']],
    ['several available libraries', ['libs/shared/utils/form/src', 'libs/web/shared/utils/form/src']],
  ])('rejects an explicit nonexistent path with %s', async (_, paths) => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(paths);

    await expect(
      getFormUtilsDirectory(tree, 'web', {
        formUtilsLibPath: 'libs/web/shared/utils/missing/src',
      }),
    ).rejects.toThrow('Invalid value "libs/web/shared/utils/missing/src" for --formUtilsLibPath.');

    expect(runFormUtilsGenerator).not.toHaveBeenCalled();
  });

  it.each([
    ['no available libraries', []],
    ['one available library', ['libs/shared/utils/form/src']],
    ['several available libraries', ['libs/shared/utils/form/src', 'libs/web/shared/utils/form/src']],
  ])('rejects an explicit empty formUtilsLibPath with %s', async (_, paths) => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(paths);

    await expect(getFormUtilsDirectory(tree, 'web', { formUtilsLibPath: '' })).rejects.toThrow(
      'Invalid value "" for --formUtilsLibPath.',
    );

    expect(runFormUtilsGenerator).not.toHaveBeenCalled();
    expect(sharedUtils.selectProject).not.toHaveBeenCalled();
  });

  it('rejects an explicit empty formUtilsApp when form utilities do not exist', async () => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue([]);

    await expect(getFormUtilsDirectory(tree, 'web', { formUtilsApp: '' })).rejects.toThrow(
      'Invalid value "" for --formUtilsApp.',
    );

    expect(runFormUtilsGenerator).not.toHaveBeenCalled();
    expect(sharedUtils.selectProject).not.toHaveBeenCalled();
  });

  it.each([
    [undefined, 'web'],
    [{ formUtilsApp: 'shared' }, 'shared'],
  ])('generates form utilities in non-interactive mode when none exist (app: %s)', async (options, expectedApp) => {
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValueOnce([])
      .mockReturnValueOnce([`libs/${expectedApp}/shared/utils/form/src`]);
    setEnvironment({ interactive: false });

    expect(await getFormUtilsDirectory(tree, 'web', options ?? {})).toBe(`@proj/${expectedApp}/shared/utils/form`);

    expect(runFormUtilsGenerator).toHaveBeenCalledWith(tree, { directory: expectedApp });
    expect(sharedUtils.selectProject).not.toHaveBeenCalled();
  });

  it('prompts for the application interactively when form utilities do not exist', async () => {
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValueOnce([])
      .mockReturnValueOnce(['libs/web/shared/utils/form/src']);
    jest.mocked(sharedUtils.selectProject).mockResolvedValue({ name: 'web', path: 'apps/web' });

    expect(await getFormUtilsDirectory(tree, 'shared')).toBe('@proj/web/shared/utils/form');
    expect(sharedUtils.selectProject).toHaveBeenCalledWith(
      tree,
      'application',
      "It's necessary to generate form utilities. What application should they be in?",
      'formUtilsApp',
    );
    expect(runFormUtilsGenerator).toHaveBeenCalledWith(tree, { directory: 'web' });
  });

  it('uses formUtilsApp interactively without prompting for the application', async () => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValueOnce([]).mockReturnValueOnce(['libs/shared/utils/form/src']);

    expect(await getFormUtilsDirectory(tree, 'web', { formUtilsApp: 'shared' })).toBe('@proj/shared/utils/form');
    expect(sharedUtils.selectProject).not.toHaveBeenCalled();
    expect(runFormUtilsGenerator).toHaveBeenCalledWith(tree, { directory: 'shared' });
  });

  it('auto-selects a single form utils library regardless of the application', async () => {
    jest.mocked(sharedUtils.getNxLibsPaths).mockReturnValue(['libs/mobile/shared/utils/form/src']);

    expect(await getFormUtilsDirectory(tree, 'web')).toBe('@proj/mobile/shared/utils/form');
  });

  it('auto-selects the shared form utils library for a shared library', async () => {
    const { AutoComplete } = require('enquirer');

    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue(['libs/mobile/shared/utils/form/src', 'libs/shared/utils/form/src']);

    expect(await getFormUtilsDirectory(tree, 'shared')).toBe('@proj/shared/utils/form');
    expect(AutoComplete).not.toHaveBeenCalled();
  });

  it('auto-selects a single library matching the application or shared', async () => {
    const { AutoComplete } = require('enquirer');

    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue(['libs/mobile/shared/utils/form/src', 'libs/shared/utils/form/src']);

    expect(await getFormUtilsDirectory(tree, 'web')).toBe('@proj/shared/utils/form');
    expect(AutoComplete).not.toHaveBeenCalled();
  });

  it('prompts between matching application and shared form utils libraries', async () => {
    const { AutoComplete } = require('enquirer');
    const run = jest.fn().mockResolvedValue('libs/web/shared/utils/form/src');

    jest.mocked(AutoComplete).mockReturnValueOnce({ run });
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue([
        'libs/shared/utils/form/src',
        'libs/web/shared/utils/form/src',
        'libs/mobile/shared/utils/form/src',
      ]);

    expect(await getFormUtilsDirectory(tree, 'web')).toBe('@proj/web/shared/utils/form');
    expect(AutoComplete).toHaveBeenCalledWith({
      name: 'library path',
      message: 'Select the path of the library with the form utilities:',
      limit: 10,
      choices: ['libs/shared/utils/form/src', 'libs/web/shared/utils/form/src'],
    });
  });

  it('fails when no form utils library matches the application or shared', async () => {
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue(['libs/mobile/shared/utils/form/src', 'libs/tablet/shared/utils/form/src']);

    await expect(getFormUtilsDirectory(tree, 'web')).rejects.toThrow('No options available for --formUtilsLibPath.');
  });

  it('requires an explicit path in non-interactive mode when several libraries match', async () => {
    setEnvironment({ interactive: false });
    jest
      .mocked(sharedUtils.getNxLibsPaths)
      .mockReturnValue(['libs/shared/utils/form/src', 'libs/web/shared/utils/form/src']);

    await expect(getFormUtilsDirectory(tree, 'web')).rejects.toThrow(
      'Missing required option --formUtilsLibPath in non-interactive mode. Available options: libs/shared/utils/form/src, libs/web/shared/utils/form/src',
    );
  });
});

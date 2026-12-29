import { execSyncMock, formatFilesMock, getProjectsMock } from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { confirm, verifyConstraintsConfig } from '../../shared/utils';
import { libTagsGenerator } from './generator';
import * as utils from './utils';

jest.mock('../../shared/utils', () => {
  const actual = jest.requireActual('../../shared/utils');

  return {
    ...actual,
    confirm: jest.fn(),
    verifyConstraintsConfig: jest.fn(),
  };
});

jest.mock('./utils', () => {
  const actual = jest.requireActual('./utils');

  return {
    ...actual,
    checkApplicationTags: jest.fn(),
    checkLibraryTags: jest.fn(),
  };
});

describe('libTagsGenerator', () => {
  let tree: any;
  const appName = 'app1';
  const libName = 'lib1';

  beforeEach(() => {
    setEnvironment();
    tree = { exists: jest.fn().mockReturnValue(false) };
  });

  it('stops if there are unstaged changes and user declines confirmation', async () => {
    execSyncMock.mockReturnValue(' M somefile.ts');
    jest.mocked(confirm).mockResolvedValue(false);

    await libTagsGenerator(tree, { skipRepoCheck: false });

    expect(confirm).toHaveBeenCalledWith('You have unstaged changes. Are you sure you want to continue?');
    expect(verifyConstraintsConfig).not.toHaveBeenCalled();
  });

  it('proceeds if there are no unstaged changes', async () => {
    execSyncMock.mockReturnValue('');
    getProjectsMock.mockReturnValue(
      new Map([
        [appName, { name: appName, projectType: 'application', root: `apps/${appName}` }],
        [libName, { name: libName, projectType: 'library', root: `libs/${libName}` }],
      ]),
    );

    await libTagsGenerator(tree, { skipRepoCheck: false, silent: false });

    expect(verifyConstraintsConfig).toHaveBeenCalledWith(tree);
    expect(utils.checkApplicationTags).toHaveBeenCalledTimes(1);
    expect(utils.checkLibraryTags).toHaveBeenCalledTimes(1);
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('checks the constraints and formats files if silent option is true', async () => {
    execSyncMock.mockReturnValue(' M somefile.ts');
    getProjectsMock.mockReturnValue(new Map());

    await libTagsGenerator(tree, { skipRepoCheck: true, silent: true });

    expect(confirm).not.toHaveBeenCalled();
    expect(verifyConstraintsConfig).toHaveBeenCalled();
    expect(formatFilesMock).toHaveBeenCalled();
  });

  it('fails with a descriptive error when there are unstaged changes in non-interactive mode', async () => {
    setEnvironment({ interactive: false });
    execSyncMock.mockReturnValue(' M somefile.ts');

    await expect(libTagsGenerator(tree, { skipRepoCheck: false })).rejects.toThrow(
      'You have unstaged changes. Commit or stash them, or pass --skipRepoCheck to continue in non-interactive mode.',
    );

    expect(confirm).not.toHaveBeenCalled();
    expect(verifyConstraintsConfig).not.toHaveBeenCalled();
  });
});

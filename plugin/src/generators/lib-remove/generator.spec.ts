import { Tree } from '@nx/devkit';
import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { execSyncMock } from '../../shared/tests-utils';
import { setEnvironment } from '../../shared/tests-utils/environment';
import { askQuestion, getLibraryDetailsByName } from '../../shared/utils';
import { libRemoveGenerator } from './generator';

jest.mock('../../shared/utils', () => {
  const actual = jest.requireActual('../../shared/utils');

  return {
    ...actual,
    askQuestion: jest.fn(),
    getLibraryDetailsByName: jest.fn(),
  };
});

const libName = 'my-lib';
const libPath = `libs/${libName}`;
const libraryDetails = { name: libName, path: libPath };

describe('libRemoveGenerator', () => {
  let tree: Tree;

  beforeEach(() => {
    setEnvironment();
    tree = createTreeWithEmptyWorkspace();
    jest.mocked(getLibraryDetailsByName).mockResolvedValue(libraryDetails);
  });

  it('removes the provided library if user confirms', async () => {
    jest.mocked(askQuestion).mockResolvedValue('y');

    await libRemoveGenerator(tree, { libName });

    expect(getLibraryDetailsByName).toHaveBeenCalledWith(tree, libName, 'libName');
    expect(askQuestion).toHaveBeenCalledWith(`Are you sure you want to remove ${libName}? (y/n)`);
    expect(execSyncMock).toHaveBeenCalledWith(`npx nx g rm --project=${libName}`, { stdio: 'inherit' });
  });

  it('selects the library via getLibraryDetailsByName when libName is not provided', async () => {
    jest.mocked(askQuestion).mockResolvedValue('yes');

    await libRemoveGenerator(tree, {});

    expect(getLibraryDetailsByName).toHaveBeenCalledWith(tree, undefined, 'libName');
    expect(execSyncMock).toHaveBeenCalledWith(`npx nx g rm --project=${libName}`, { stdio: 'inherit' });
  });

  it('keeps the library if user declines', async () => {
    jest.mocked(askQuestion).mockResolvedValue('n');

    await libRemoveGenerator(tree, {});

    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('does not remove applications or non-existent libraries', async () => {
    jest.mocked(getLibraryDetailsByName).mockRejectedValue(new Error('Library mobile not found'));

    await expect(libRemoveGenerator(tree, { libName: 'mobile' })).rejects.toThrow('Library mobile not found');
    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it.each([
    ['--confirm is missing', { libName }],
    ['--libName is missing', { confirm: true }],
    ['both options are missing', {}],
  ])('requires --libName and --confirm in non-interactive mode when %s', async (_, options) => {
    setEnvironment({ interactive: false });

    await expect(libRemoveGenerator(tree, options)).rejects.toThrow(
      'Removing a library in non-interactive mode requires both --libName and --confirm.',
    );

    expect(getLibraryDetailsByName).not.toHaveBeenCalled();
    expect(askQuestion).not.toHaveBeenCalled();
    expect(execSyncMock).not.toHaveBeenCalled();
  });

  it('removes the library when both --libName and --confirm are provided in non-interactive mode', async () => {
    setEnvironment({ interactive: false });

    await libRemoveGenerator(tree, { libName, confirm: true });

    expect(getLibraryDetailsByName).toHaveBeenCalledWith(tree, libName, 'libName');
    expect(askQuestion).not.toHaveBeenCalled();
    expect(execSyncMock).toHaveBeenCalledWith(`npx nx g rm --project=${libName}`, { stdio: 'inherit' });
  });
});

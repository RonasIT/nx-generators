import { createTreeWithEmptyWorkspace } from '@nx/devkit/testing';
import { addDependenciesMock, formatFilesMock, installPackagesTaskMock, outputLogMock } from '../../shared/tests-utils';
import { getAppFrameworkName } from '../../shared/utils';
import { runNuqsGenerator } from './generator';

describe('runNuqsGenerator', () => {
  let tree: ReturnType<typeof createTreeWithEmptyWorkspace>;
  const directory = 'web';
  const appRoot = `apps/${directory}`;
  const providersPath = `${appRoot}/app/[locale]/providers.tsx`;
  const layoutPath = `${appRoot}/app/[locale]/layout.tsx`;

  const providersWithStore = `'use client';

import { PropsWithChildren, ReactElement } from 'react';
import { Provider } from 'react-redux';
import { store } from '@proj/web/shared/data-access/store';

export function Providers({ children }: PropsWithChildren): ReactElement {
  return (
    <Provider store={store}>
      {children}
    </Provider>
  );
}
`;

  const layoutWithoutProviders = `import { ReactElement, ReactNode } from 'react';

export default function RootLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="en">
      <body>
        {children}
      </body>
    </html>
  );
}
`;

  const layoutWithNuqsAdapter = `import { ReactElement, ReactNode } from 'react';
import { NuqsAdapter } from 'nuqs/adapters/next/app';

export default function RootLayout({ children }: { children: ReactNode }): ReactElement {
  return (
    <html lang="en">
      <body>
        <NuqsAdapter>
          {children}
        </NuqsAdapter>
      </body>
    </html>
  );
}
`;

  beforeEach(() => {
    tree = createTreeWithEmptyWorkspace();
  });

  it('throws if the target application is not a Next.js app', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('expo');

    await expect(runNuqsGenerator(tree, { directory })).rejects.toThrow(
      `The nuqs generator can only be used in a Next.js application, but "${directory}" is not one.`,
    );
  });

  it('adds the nuqs dependency to package.json', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(providersPath, providersWithStore);

    await runNuqsGenerator(tree, { directory });

    expect(addDependenciesMock).toHaveBeenCalledWith(tree, { nuqs: expect.any(String) }, {});
  });

  it('wraps the existing redux Provider with NuqsAdapter when providers.tsx already exists', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(providersPath, providersWithStore);

    await runNuqsGenerator(tree, { directory });

    const content = tree.read(providersPath, 'utf-8');

    expect(content).toContain(`import { NuqsAdapter } from 'nuqs/adapters/next/app';`);
    expect(content).toMatch(
      /<Provider store={store}>[\s\S]*<NuqsAdapter>[\s\S]*\{children\}[\s\S]*<\/NuqsAdapter>[\s\S]*<\/Provider>/,
    );
    expect(formatFilesMock).toHaveBeenCalledWith(tree);
  });

  it('skips wrapping and logs a message when NuqsAdapter is already set up', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');

    const alreadySetUp = providersWithStore.replace(
      "import { Provider } from 'react-redux';",
      "import { Provider } from 'react-redux';\nimport { NuqsAdapter } from 'nuqs/adapters/next/app';",
    );

    tree.write(providersPath, alreadySetUp);

    await runNuqsGenerator(tree, { directory });

    expect(tree.read(providersPath, 'utf-8')).toBe(alreadySetUp);
    expect(outputLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('already set up') }),
    );
  });

  it('wraps the body content of layout.tsx with NuqsAdapter when providers.tsx does not exist', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(layoutPath, layoutWithoutProviders);

    await runNuqsGenerator(tree, { directory });

    expect(tree.exists(providersPath)).toBe(false);

    const layoutContent = tree.read(layoutPath, 'utf-8');

    expect(layoutContent).toContain(`import { NuqsAdapter } from 'nuqs/adapters/next/app';`);
    expect(layoutContent).toMatch(/<body>[\s\S]*<NuqsAdapter>[\s\S]*\{children\}[\s\S]*<\/NuqsAdapter>[\s\S]*<\/body>/);
  });

  it('skips wrapping and logs a message when layout.tsx already has the NuqsAdapter', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(layoutPath, layoutWithNuqsAdapter);

    await runNuqsGenerator(tree, { directory });

    expect(tree.read(layoutPath, 'utf-8')).toBe(layoutWithNuqsAdapter);
    expect(outputLogMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: expect.stringContaining('already set up') }),
    );
  });

  it('throws a helpful error if layout.tsx is missing and providers.tsx does not exist', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');

    await expect(runNuqsGenerator(tree, { directory })).rejects.toThrow(`Could not find ${layoutPath}`);
  });

  it('returns a callback that installs packages', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(providersPath, providersWithStore);

    const callback = await runNuqsGenerator(tree, { directory });
    callback();

    expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
  });

  it('keeps min-release-age enabled while installing dependencies', async () => {
    jest.mocked(getAppFrameworkName).mockReturnValue('next');
    tree.write(providersPath, providersWithStore);
    const previous = process.env.npm_config_min_release_age;
    process.env.npm_config_min_release_age = '3';

    try {
      const callback = await runNuqsGenerator(tree, { directory });

      installPackagesTaskMock.mockImplementationOnce(() => {
        expect(process.env.npm_config_min_release_age).toBe('3');
      });
      callback();

      expect(installPackagesTaskMock).toHaveBeenCalledWith(tree);
    } finally {
      if (previous === undefined) {
        delete process.env.npm_config_min_release_age;
      } else {
        process.env.npm_config_min_release_age = previous;
      }
    }
  });
});

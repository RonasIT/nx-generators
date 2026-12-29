import { formatFiles, installPackagesTask, Tree } from '@nx/devkit';
import { askQuestion, getAppFrameworkName, isInteractive, selectProject } from '../../shared/utils';
import { SentryGeneratorSchema } from './schema';
import { generateSentryNext, generateSentryExpo } from './utils';

const sentryDsnPlaceholder = 'INSERT_DSN_HERE';

export async function sentryGenerator(tree: Tree, options: SentryGeneratorSchema): Promise<() => void> {
  options.directory ||= (await selectProject(tree, 'application', 'Select the application: ', 'directory', true)).path;

  if (!options.dsn) {
    options.dsn = isInteractive() ? await askQuestion('What is your Sentry DSN?') : sentryDsnPlaceholder;
  }

  const appFrameworkName = getAppFrameworkName(tree, options.directory);

  if (appFrameworkName === 'next') {
    generateSentryNext(tree, options, options.directory);
  } else if (appFrameworkName === 'expo') {
    generateSentryExpo(tree, options, options.directory);
  }

  await formatFiles(tree);

  return () => {
    installPackagesTask(tree);
  };
}

export default sentryGenerator;

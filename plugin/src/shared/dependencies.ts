export const dependencies = {
  'expo-app': {
    '@expo/metro': '~58.1.1',
    '@expo/metro-runtime': '~58.0.19',
    '@ronas-it/react-native-common-modules': '~2.1.0',
    'react-native-mmkv': '^4.3.2',
    'expo-constants': '~58.0.16',
    'expo-dev-client': '~58.0.23',
    'expo-router': '~58.1.1',
    'react-native-safe-area-context': '~5.11.1',
    'react-native-screens': '4.31.0',
    expo: '~58.1.4',
    'expo-linking': '~58.0.17',
    'expo-splash-screen': '~58.0.15',
    'expo-status-bar': '~58.0.6',
    'expo-system-ui': '~58.0.7',
    'expo-updates': '~58.0.24',
    'expo-insights': '~58.0.11',
    'expo-localization': '~58.0.5',
    'i18n-js': '~4.5.4',
    'lodash-es': '^4.18.1',
    react: '19.3.0',
    'react-dom': '19.3.0',
    'react-native': '~0.88.2',
    'react-native-svg': '~15.16.0',
    'react-native-svg-transformer': '~1.5.3',
  },
  'next-app': {
    'next-intl': '~4.17.4',
    'lodash-es': '^4.18.1',
    'class-transformer': '~0.5.1',
    next: '~16.5.3',
    react: '19.3.0',
    'react-dom': '19.3.0',
  },
  'api-client': {
    '@ronas-it/axios-api-client': '^0.4.0',
  },
  auth: {
    luxon: '^3.7.2',
  },
  'next-auth': {
    'js-cookie': '^3.0.8',
  },
  'rn-styles': {
    'react-native-unistyles': '^3.9.1',
    'react-native-edge-to-edge': '^1.8.2',
    'react-native-nitro-modules': '0.37.2',
  },
  'ui-kit': {
    'expo-constants': '~58.0.16',
    'react-native-reanimated': '4.7.1',
    'react-native-worklets': '0.13.3',
    'expo-image': '~58.0.19',
    'expo-router': '~58.1.1',
    'react-native-toast-message': '^2.5.2',
    'react-native-keyboard-controller': '1.22.7',
  },
  store: {
    '@ronas-it/rtkq-entity-api': '^1.2.0',
    'react-redux': '^9.3.1',
  },
  form: {
    '@hookform/resolvers': '^7.0.22',
    'react-hook-form': '^7.94.0',
    yup: '^1.7.1',
  },
  sentry: {
    expo: {
      '@sentry/react-native': '~8.40.1',
    },
    next: {
      '@sentry/nextjs': '^11.28.0',
    },
  },
  nuqs: {
    nuqs: '^2.10.3',
  },
  mantine: {
    '@mantine/core': '^9.9.1',
    '@mantine/hooks': '^9.9.1',
    clsx: '^2.1.1',
  },
};

export const eslintDependencies = {
  'code-checks': {
    '@eslint/js': '^9.39.0',
    eslint: '^9.39.0',
    globals: '^17.15.0',
    'eslint-config-prettier': '^10.2.0',
    'eslint-import-resolver-typescript': '^4.4.6',
    'eslint-plugin-import-x': '^4.20.3',
    'eslint-plugin-jsx-a11y': '^6.10.2',
    'eslint-plugin-react': '^7.37.5',
    'eslint-plugin-react-hooks': '^7.1.1',
    'eslint-plugin-react-native': '^5.0.0',
    'eslint-plugin-react-native-unistyles': '^3.0.7',
    'eslint-plugin-unused-imports': '^4.4.1',
    '@stylistic/eslint-plugin': '^6.1.0',
    '@typescript-eslint/eslint-plugin': '^8.76.0',
    '@typescript-eslint/parser': '^8.76.0',
    'typescript-eslint': '^8.76.0',
  },
  'next-app': {
    'eslint-config-next': '~16.5.3',
  },
};

export const devDependencies = {
  oxlint: {
    oxlint: '1.97.0',
    oxfmt: '0.82.0',
  },
  'code-checks': {
    ...eslintDependencies['code-checks'],
    prettier: '^3.10.3',
    husky: '^9.1.7',
    'lint-staged': '^17.7.0',
    'tsc-files': '^1.1.4',
    stylelint: '^18.2.0',
    'stylelint-config-standard-scss': '^18.0.0',
  },
  'expo-app': {
    '@types/lodash-es': '^4.17.12',
    '@types/react': '~19.3.4',
    '@types/react-dom': '~19.3.0',
    '@expo/cli': '^58.1.26',
    '@react-native/jest-preset': '0.88.2',
    'babel-preset-expo': '~58.0.31',
    'reactotron-react-native': '^5.3.1',
    'reactotron-redux': '^3.2.1',
  },
  'next-app': {
    ...eslintDependencies['next-app'],
    '@types/lodash-es': '^4.17.12',
    '@types/react': '~19.3.4',
    '@types/react-dom': '~19.3.0',
    'babel-plugin-react-compiler': '^1.0.0',
  },
  'next-tests': {
    vite: '8.4.2',
    vitest: '5.1.2',
    '@vitejs/plugin-react': '6.3.1',
    jsdom: '31.2.0',
    '@testing-library/react': '16.3.3',
    '@testing-library/dom': '10.4.2',
    playwright: '1.66.0',
    'vitest-browser-react': '2.3.0',
    sass: '1.109.0',
  },
  'repo-config': {
    syncpack: '^15.6.0',
    'cross-env': '^10.1.0',
    typescript: '~6.0.3',
  },
  auth: {
    '@types/luxon': '3.7.6',
  },
  'next-auth': {
    '@types/js-cookie': '^3.0.6',
  },
  mantine: {
    postcss: '^8.5.35',
    'postcss-preset-mantine': '^1.18.0',
    'postcss-simple-vars': '^7.0.1',
  },
};
